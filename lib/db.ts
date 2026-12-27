import { LEARNING_EVIDENCE_SQLITE_SCHEMA } from "./learning-evidence-schema";
import Database from "better-sqlite3";
import { KNOWLEDGE_MIRROR_SQLITE_SCHEMA } from "./knowledge-mirror-schema";
import { mkdirSync } from "node:fs";
import path from "path";

// Production never uses SQLite; exclude development paths from bundle tracing.
const dbPath = process.env.NODE_ENV === "production" ? "" : path.resolve(process.cwd(), process.env.SQLITE_PATH || "academic_copilot.db");

let dbInstance: Database.Database | null = null;

/** Legacy identifier retained only for demo seed/schema migration compatibility. */
export const DEFAULT_USER_ID = "user-default-001";

/** Ensure an authenticated identity has a local tenant anchor before inserts. */
export function ensureTenantUser(userId: string, email?: string, name?: string): void {
  if (!userId || userId === DEFAULT_USER_ID) throw new Error("Invalid authenticated tenant");
  getDb().prepare(`
    INSERT INTO users (id, email, name) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET email = COALESCE(excluded.email, users.email), name = COALESCE(excluded.name, users.name)
  `).run(userId, email || null, name || null);
}

export function getDb(): Database.Database {
  if (process.env.DATABASE_URL?.startsWith("mysql://")) throw new Error("SQLite must not be opened when MySQL is configured");
  if (process.env.NODE_ENV === "production") {
    throw new Error("Production requires a MySQL DATABASE_URL; SQLite is local-development only");
  }
  if (!dbInstance) {
    mkdirSync(path.dirname(dbPath), { recursive: true });
    dbInstance = new Database(dbPath);
    dbInstance.pragma("journal_mode = WAL");
    dbInstance.pragma("foreign_keys = ON");
    initSchema(dbInstance);
  }
  return dbInstance;
}

function initSchema(db: Database.Database) {
  // 1. Users table (Multi-tenancy anchor)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      name TEXT,
      tier TEXT DEFAULT 'free',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  db.exec(`CREATE TABLE IF NOT EXISTS study_usage (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, feature TEXT NOT NULL,
    provider TEXT NOT NULL, model TEXT, status TEXT NOT NULL DEFAULT 'pending',
    input_tokens INTEGER, output_tokens INTEGER,
    started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, finished_at DATETIME,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_study_usage_user_started ON study_usage(user_id,started_at);
  CREATE INDEX IF NOT EXISTS idx_study_usage_status_started ON study_usage(status,started_at);`);

  const usageColumns = db.prepare("PRAGMA table_info(study_usage)").all() as {name:string}[];
  for (const [column,type] of [["cost_reservation_micros","INTEGER"],["estimated_cost_micros","INTEGER"],["cost_rates_json","TEXT"]]) {
    if (!usageColumns.some(item=>item.name===column)) db.exec(`ALTER TABLE study_usage ADD COLUMN ${column} ${type}`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS study_cost_budgets (
    id TEXT PRIMARY KEY, user_id TEXT, day DATETIME NOT NULL, reserved_micros INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );`);

  // 2. User Settings (Encrypted tokens & JIT tracking)
  db.exec(`
    CREATE TABLE IF NOT EXISTS request_budgets (
      user_id TEXT NOT NULL,
      scope TEXT NOT NULL,
      window_start INTEGER NOT NULL,
      request_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, scope),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY,
      app_mode TEXT DEFAULT 'demo',
      canvas_domain TEXT DEFAULT 'https://uncc.instructure.com',
      encrypted_canvas_token TEXT,
      ai_credits_used INTEGER DEFAULT 0,
      scheduler_prefs_json TEXT,
      study_preferences_json TEXT,
      study_preferences_revision INTEGER NOT NULL DEFAULT 0,
      last_synced_at DATETIME,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_summaries (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL,
      payload TEXT, lease_until INTEGER NOT NULL, lease_token TEXT NOT NULL,
      provider TEXT, model TEXT, input_tokens INTEGER, output_tokens INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_ai_summaries_user ON ai_summaries(user_id, created_at);
  `);

  // Forward-compatible local migration for scheduler preferences.
  try { db.exec("ALTER TABLE user_settings ADD COLUMN scheduler_prefs_json TEXT"); } catch { /* already present */ }
  try { db.exec("ALTER TABLE user_settings ADD COLUMN canvas_course_selection_json TEXT"); } catch { /* already present */ }

  try { db.exec("ALTER TABLE user_settings ADD COLUMN study_preferences_json TEXT"); } catch { /* already present */ }
  try { db.exec("ALTER TABLE user_settings ADD COLUMN study_preferences_revision INTEGER NOT NULL DEFAULT 0"); } catch { /* already present */ }

  // Legacy settings table support during transition
  db.exec(`
    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      assignments_enabled INTEGER NOT NULL DEFAULT 0,
      lead_minutes INTEGER NOT NULL DEFAULT 120,
      repeat_minutes INTEGER NOT NULL DEFAULT 0,
      announcements_enabled INTEGER NOT NULL DEFAULT 0,
      announcements_since TEXT,
      next_announcement_check_at TEXT,
      next_check_at TEXT NOT NULL,
      lease_token TEXT,
      locked_until TEXT,
      last_checked_at TEXT,
      processing_error TEXT
    );
    CREATE INDEX IF NOT EXISTS notification_preferences_due_idx ON notification_preferences(next_check_at, locked_until);
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      source_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      href TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      read_at TEXT
    );
    CREATE INDEX IF NOT EXISTS notifications_inbox_idx ON notifications(user_id, expires_at, created_at);
    CREATE INDEX IF NOT EXISTS notifications_source_idx ON notifications(user_id, kind, source_id);
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 3. Courses table (Tenant-scoped)
  db.exec(`
    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '${DEFAULT_USER_ID}',
      canvas_id INTEGER,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      instructor TEXT,
      term TEXT,
      color TEXT DEFAULT '#10B981',
      target_grade REAL DEFAULT 90.0,
      current_grade REAL,
      is_hidden INTEGER DEFAULT 0,
      grading_scale_json TEXT,
      study_memory_json TEXT,
      study_memory_revision INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_user_canvas ON courses(user_id, canvas_id);
  `);

  // 4. Assignment Categories table (Tenant-scoped)
  for (const column of ["canvas_participation TEXT", "canvas_current_grade TEXT", "canvas_grade_status TEXT", "apply_assignment_group_weights INTEGER", "study_memory_json TEXT", "study_memory_revision INTEGER NOT NULL DEFAULT 0", "canvas_snapshot_domain TEXT", "canvas_snapshot_connection TEXT", "canvas_snapshot_at TEXT"]) {
    const name = column.split(" ")[0];
    const columns = db.prepare("PRAGMA table_info(courses)").all() as { name: string }[];
    if (!columns.some(existing => existing.name === name)) db.exec(`ALTER TABLE courses ADD COLUMN ${column}`);
  }

  // 4. Assignment Categories table (Tenant-scoped)
  db.exec(`
    CREATE TABLE IF NOT EXISTS assignment_categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '${DEFAULT_USER_ID}',
      course_id TEXT NOT NULL,
      canvas_id INTEGER,
      name TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 0.0,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);

  // 5. Assignments table (Tenant-scoped)
  db.exec(`
    CREATE TABLE IF NOT EXISTS assignments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '${DEFAULT_USER_ID}',
      course_id TEXT NOT NULL,
      category_id TEXT,
      canvas_id INTEGER,
      name TEXT NOT NULL,
      description TEXT,
      due_at DATETIME,
      points_possible REAL DEFAULT 100.0,
      score_received REAL,
      is_submitted INTEGER DEFAULT 0,
      is_graded INTEGER DEFAULT 0,
      difficulty_rating INTEGER DEFAULT 3,
      simulated_score REAL,
      assignment_type TEXT DEFAULT 'assignment',
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY(category_id) REFERENCES assignment_categories(id) ON DELETE SET NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_assignments_user_canvas ON assignments(user_id, canvas_id);
  `);

  // 6. Study Tasks table (Tenant-scoped)
  for (const column of ["points_possible_known INTEGER NOT NULL DEFAULT 1", "is_excused INTEGER NOT NULL DEFAULT 0", "omit_from_final_grade INTEGER NOT NULL DEFAULT 0", "is_completed_locally INTEGER NOT NULL DEFAULT 0"]) {
    const name = column.split(" ")[0];
    const columns = db.prepare("PRAGMA table_info(assignments)").all() as { name: string }[];
    if (!columns.some(existing => existing.name === name)) db.exec(`ALTER TABLE assignments ADD COLUMN ${column}`);
  }

  // 6. Study Tasks table (Tenant-scoped)
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '${DEFAULT_USER_ID}',
      course_id TEXT NOT NULL,
      assignment_id TEXT,
      title TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      planned_minutes INTEGER DEFAULT 45,
      actual_minutes INTEGER DEFAULT 0,
      is_completed INTEGER DEFAULT 0,
      task_type TEXT DEFAULT 'study',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE SET NULL
    );
  `);

  // 7. Announcements table (Tenant-scoped)
  db.exec(`
    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '${DEFAULT_USER_ID}',
      course_id TEXT NOT NULL,
      canvas_id INTEGER,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      posted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      author_name TEXT,
      is_read INTEGER DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_announcements_user_canvas ON announcements(user_id, canvas_id);
  `);

  // 8. Documents table (Canvas Files Ingestion & Vector Deduplication)
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '${DEFAULT_USER_ID}',
      course_id TEXT NOT NULL,
      canvas_file_id INTEGER,
      file_name TEXT NOT NULL,
      file_hash TEXT NOT NULL,
      canvas_url TEXT,
      content_type TEXT,
      size_bytes INTEGER,
      stored_path TEXT,
      vector_indexed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_user_canvas ON documents(user_id, canvas_file_id);
    CREATE INDEX IF NOT EXISTS idx_documents_hash ON documents(file_hash);
  `);

  // Forward-compatible local migration for databases created before stored_path existed.
  try { db.exec("ALTER TABLE documents ADD COLUMN stored_path TEXT"); } catch { /* already present */ }

  db.exec(`
    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      token_count INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_document_chunks_document_index ON document_chunks(document_id, chunk_index);
    CREATE INDEX IF NOT EXISTS idx_document_chunks_user_course ON document_chunks(user_id, course_id);
  `);

  if (!(db.prepare("PRAGMA table_info(document_chunks)").all() as { name: string }[]).some(column => column.name === "page_number")) db.exec("ALTER TABLE document_chunks ADD COLUMN page_number INTEGER");
  db.exec(`CREATE TABLE IF NOT EXISTS study_conversations (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL, assignment_id TEXT NOT NULL,
    messages_json TEXT NOT NULL, sources_json TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
    UNIQUE(user_id, assignment_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE CASCADE
  )`);

  db.exec(`CREATE TABLE IF NOT EXISTS study_checklists (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 0, state_json TEXT NOT NULL,
    UNIQUE(user_id,assignment_id)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS course_study_sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 0, messages_json TEXT NOT NULL, sources_json TEXT NOT NULL,
    UNIQUE(user_id,course_id)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS study_imports (
    course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    domain TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, run_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued', requested_at REAL NOT NULL, synced_at REAL,
    last_error TEXT, revision INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_study_imports_due ON study_imports(enabled,status,requested_at);
  CREATE TABLE IF NOT EXISTS study_materials (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    canvas_file_id INTEGER NOT NULL, fingerprint TEXT NOT NULL, name TEXT NOT NULL,
    status TEXT NOT NULL, message TEXT, document_id TEXT, page_count INTEGER NOT NULL DEFAULT 0,
    text_pages INTEGER NOT NULL DEFAULT 0, UNIQUE(course_id,canvas_file_id)
  );
  CREATE INDEX IF NOT EXISTS idx_study_materials_user_course ON study_materials(user_id,course_id);`);
  const documentColumns = db.prepare("PRAGMA table_info(documents)").all() as { name: string }[];
  if (!documentColumns.some(column => column.name === "vector_index")) db.exec("ALTER TABLE documents ADD COLUMN vector_index TEXT");
  if (!documentColumns.some(column => column.name === "study_available")) db.exec("ALTER TABLE documents ADD COLUMN study_available INTEGER NOT NULL DEFAULT 1");
  if (!documentColumns.some(column => column.name === "material_id")) db.exec("ALTER TABLE documents ADD COLUMN material_id TEXT REFERENCES study_materials(id) ON DELETE SET NULL");

  // Ensure default tenant user exists
  db.exec(KNOWLEDGE_MIRROR_SQLITE_SCHEMA);
  db.exec(LEARNING_EVIDENCE_SQLITE_SCHEMA);
  const conversationColumns = db.prepare("PRAGMA table_info(study_conversations)").all() as { name: string }[];
  if (!conversationColumns.some(column => column.name === "knowledge_tracked_revision")) db.exec("ALTER TABLE study_conversations ADD COLUMN knowledge_tracked_revision INTEGER NOT NULL DEFAULT 0");
  const eventColumns = db.prepare("PRAGMA table_info(knowledge_learning_events)").all() as { name: string }[];
  for (const column of ["conversation_id TEXT REFERENCES study_conversations(id) ON DELETE CASCADE", "message_id TEXT", "origin_kind TEXT"]) {
    if (!eventColumns.some(existing => existing.name === column.split(" ")[0])) db.exec(`ALTER TABLE knowledge_learning_events ADD COLUMN ${column}`);
  }
  db.exec("CREATE INDEX IF NOT EXISTS knowledge_learning_events_conversation_idx ON knowledge_learning_events(conversation_id)");
  const knowledgeColumns = db.prepare("PRAGMA table_info(knowledge_extraction_runs)").all() as { name: string }[];
  for (const column of ["automatic_revision INTEGER", "automatic_domain TEXT", "window_index INTEGER"]) {
    if (!knowledgeColumns.some(existing => existing.name === column.split(" ")[0])) db.exec(`ALTER TABLE knowledge_extraction_runs ADD COLUMN ${column}`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS assignment_file_links (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    canvas_file_id INTEGER NOT NULL, domain TEXT NOT NULL, origin TEXT NOT NULL DEFAULT 'assignment_link',
    upstream_reference TEXT NOT NULL, instructions_hash TEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(assignment_id,canvas_file_id)
  ); CREATE INDEX IF NOT EXISTS idx_assignment_file_links_user_course ON assignment_file_links(user_id,course_id);`);

  db.prepare(`
    INSERT OR IGNORE INTO users (id, email, name, tier)
    VALUES (?, 'student@example.edu', 'Demo Student', 'pro')
  `).run(DEFAULT_USER_ID);

  db.prepare(`
    INSERT OR IGNORE INTO user_settings (user_id, app_mode, canvas_domain)
    VALUES (?, 'demo', 'https://uncc.instructure.com')
  `).run(DEFAULT_USER_ID);

  // Sync legacy settings table if needed
  const legacyMode = db.prepare("SELECT value FROM settings WHERE key = 'app_mode'").get() as { value: string } | undefined;
  if (!legacyMode) {
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('app_mode', 'demo')").run();
  }
  const legacyDomain = db.prepare("SELECT value FROM settings WHERE key = 'canvas_domain'").get() as { value: string } | undefined;
  if (!legacyDomain) {
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('canvas_domain', 'https://uncc.instructure.com')").run();
  }
}
