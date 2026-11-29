// Additive local-test counterpart of the MySQL migration.
export const KNOWLEDGE_MIRROR_SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS knowledge_concepts (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 course_id TEXT NOT NULL,
 normalized_key TEXT NOT NULL,
 name TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 UNIQUE(user_id,course_id,normalized_key)
);
CREATE INDEX IF NOT EXISTS knowledge_concepts_owner_course_idx ON knowledge_concepts(user_id,course_id);
CREATE TABLE IF NOT EXISTS knowledge_aliases (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 course_id TEXT NOT NULL,
 alias_key TEXT NOT NULL,
 name TEXT NOT NULL,
 concept_id TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(concept_id) REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
 UNIQUE(user_id,course_id,alias_key)
);
CREATE INDEX IF NOT EXISTS knowledge_aliases_owner_course_idx ON knowledge_aliases(user_id,course_id);
CREATE TABLE IF NOT EXISTS knowledge_relations (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 course_id TEXT NOT NULL,
 from_id TEXT NOT NULL,
 to_id TEXT NOT NULL,
 type TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(from_id) REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
 FOREIGN KEY(to_id) REFERENCES knowledge_concepts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_relations_owner_course_idx ON knowledge_relations(user_id,course_id);
CREATE TABLE IF NOT EXISTS knowledge_extraction_runs (
 window_index INTEGER,
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 course_id TEXT NOT NULL,
 document_id TEXT NOT NULL,
 pipeline TEXT NOT NULL,
 source_hash TEXT NOT NULL,
 input_hash TEXT NOT NULL,
 provider TEXT NOT NULL,
 model TEXT NOT NULL,
 status TEXT NOT NULL,
 automatic_revision INTEGER,
 automatic_domain TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 result_count INTEGER,
 lease_token TEXT,
 lease_until TEXT,
 error_code TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 finished_at TEXT,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_extraction_runs_owner_course_idx ON knowledge_extraction_runs(user_id,course_id);CREATE INDEX IF NOT EXISTS knowledge_extraction_runs_pending_idx ON knowledge_extraction_runs(status,lease_until);
CREATE TABLE IF NOT EXISTS knowledge_evidence (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 course_id TEXT NOT NULL,
 run_id TEXT NOT NULL,
 concept_id TEXT,
 relation_id TEXT,
 chunk_id TEXT NOT NULL,
 page INTEGER NOT NULL,
 quote TEXT NOT NULL,
 confidence TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(run_id) REFERENCES knowledge_extraction_runs(id) ON DELETE CASCADE,
 FOREIGN KEY(concept_id) REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
 FOREIGN KEY(relation_id) REFERENCES knowledge_relations(id) ON DELETE CASCADE,
 FOREIGN KEY(chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_evidence_owner_course_idx ON knowledge_evidence(user_id,course_id);
CREATE TABLE IF NOT EXISTS knowledge_learning_events (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 course_id TEXT NOT NULL,
 run_id TEXT NOT NULL,
 concept_id TEXT NOT NULL,
 evidence_id TEXT NOT NULL,
 kind TEXT NOT NULL,
 occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 verified INTEGER NOT NULL DEFAULT 0,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(run_id) REFERENCES knowledge_extraction_runs(id) ON DELETE CASCADE,
 FOREIGN KEY(concept_id) REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
 FOREIGN KEY(evidence_id) REFERENCES knowledge_evidence(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_learning_events_owner_course_idx ON knowledge_learning_events(user_id,course_id);
CREATE TABLE IF NOT EXISTS knowledge_automation (
 course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 domain TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 1,
 scan_cursor TEXT NOT NULL DEFAULT '', scanned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS knowledge_automation_enabled_scanned_at_idx ON knowledge_automation(enabled,scanned_at);
CREATE TABLE IF NOT EXISTS knowledge_relation_feedback (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 relation_id TEXT NOT NULL REFERENCES knowledge_relations(id) ON DELETE CASCADE,
 evidence_id TEXT NOT NULL REFERENCES knowledge_evidence(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS knowledge_relation_feedback_owner_course_idx ON knowledge_relation_feedback(user_id,course_id);
CREATE INDEX IF NOT EXISTS knowledge_relation_feedback_relation_time_idx ON knowledge_relation_feedback(relation_id,occurred_at);
CREATE TABLE IF NOT EXISTS knowledge_practice_rubrics (
id TEXT PRIMARY KEY,
user_id TEXT NOT NULL,
course_id TEXT NOT NULL,
assignment_id TEXT NOT NULL,
evidence_id TEXT NOT NULL,
item_id TEXT NOT NULL,
item_version TEXT NOT NULL,
rubric_version TEXT NOT NULL,
review_state TEXT NOT NULL,
definition TEXT NOT NULL,
created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
FOREIGN KEY(evidence_id) REFERENCES knowledge_evidence(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_practice_rubrics_owner_assignment_idx ON knowledge_practice_rubrics(user_id,assignment_id);
CREATE TABLE IF NOT EXISTS knowledge_practice_attempts (
id TEXT PRIMARY KEY,
user_id TEXT NOT NULL,
course_id TEXT NOT NULL,
assignment_id TEXT NOT NULL,
rubric_id TEXT NOT NULL,
input_fingerprint TEXT NOT NULL,
response TEXT NOT NULL,
result TEXT NOT NULL,
created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
FOREIGN KEY(rubric_id) REFERENCES knowledge_practice_rubrics(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_practice_attempts_owner_assignment_idx ON knowledge_practice_attempts(user_id,assignment_id);
CREATE TABLE IF NOT EXISTS knowledge_practice_work_revisions (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 attempt_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 input_fingerprint TEXT NOT NULL,
 payload_json TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(attempt_id) REFERENCES knowledge_practice_attempts(id) ON DELETE CASCADE,
 UNIQUE(attempt_id,revision)
);
CREATE INDEX IF NOT EXISTS practice_work_owner_attempt_idx ON knowledge_practice_work_revisions(user_id,attempt_id);
`;
