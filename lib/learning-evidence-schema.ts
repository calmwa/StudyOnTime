export const LEARNING_EVIDENCE_SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS assignment_academic_evidence (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL, assignment_id TEXT NOT NULL UNIQUE,
 revision INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, scope_fingerprint TEXT, source_hash TEXT, payload_json TEXT,
 request_id TEXT NOT NULL, action_fingerprint TEXT NOT NULL, observed_at TEXT,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS academic_evidence_owner_course_idx ON assignment_academic_evidence(user_id,course_id);
CREATE TABLE IF NOT EXISTS knowledge_practice_attempt_controls (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL, assignment_id TEXT NOT NULL,
 revision INTEGER NOT NULL, state TEXT NOT NULL, replacement_id TEXT UNIQUE, input_fingerprint TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
 FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS practice_controls_owner_course_idx ON knowledge_practice_attempt_controls(user_id,course_id);
`;
