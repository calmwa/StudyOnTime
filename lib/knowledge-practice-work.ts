import { createHash } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { knowledgeQuery } from "./knowledge-mirror-store";
import { currentKnowledgePracticeAttempt, currentKnowledgePracticeAttemptSqlite, type PracticeReader } from "./knowledge-mirror-practice";
import { parsePracticeWork, parsePracticeWorkMutation, PRACTICE_WORK_LIMITS, type PracticeWorkView, type PracticeWorkMutation } from "./knowledge-practice-work-contract";

type Row = { id: string; attempt_id: string; revision: number; input_fingerprint: string; payload_json: string | null; created_at: string | Date; course_id: string; attempt_created_at: string | Date };
const hash = (...values: unknown[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
const rowsFor = (userId: string, attemptId: string, read: PracticeReader = knowledgeQuery) =>
  read<Row>("SELECT w.*,t.course_id,t.created_at AS attempt_created_at FROM knowledge_practice_work_revisions w JOIN knowledge_practice_attempts t ON t.id=w.attempt_id AND t.user_id=w.user_id WHERE w.user_id=? AND w.attempt_id=? ORDER BY w.revision DESC LIMIT 21", [userId, attemptId]);
const timestamp = (v: string | Date) => new Date(v).toISOString();
async function view(userId: string, rows: Row[], read: PracticeReader = knowledgeQuery): Promise<PracticeWorkView> {
  const latest = rows[0];
  if (!latest) return { revision: 0, current: null, revisions: [] };
  const revisions = rows.map(row => ({ revision: row.revision, recordedAt: timestamp(row.created_at) }));
  let parsed; try { parsed = latest.payload_json ? parsePracticeWork(JSON.parse(latest.payload_json)) : null; } catch { parsed = null; }
  if (!parsed) return { revision: latest.revision, current: null, revisions };
  const prior = parsed.previousAttemptId ? await currentKnowledgePracticeAttempt(userId, parsed.previousAttemptId, read) : null;
  const validPrior = prior && prior.courseId === latest.course_id && Date.parse(prior.attempt.createdAt) < new Date(latest.attempt_created_at).getTime();
  return { revision: latest.revision, revisions, current: { ...parsed, previousAttemptId: validPrior ? parsed.previousAttemptId : null,
    previousAttemptUnavailable: !!parsed.previousAttemptId && !validPrior, authorship: "student_report_after_submission", recordedAt: timestamp(latest.created_at) } };
}
export async function readPracticeWork(userId: string, attemptId: string) {
  if (!await currentKnowledgePracticeAttempt(userId, attemptId)) return null;
  return view(userId, await rowsFor(userId, attemptId));
}
/** Only call with IDs from the current authorized practice history. Does not
 * change that history or the scorer/profile. The private tutor projection may
 * consume these current reports after its own exact source/relevance filters. */
export async function practiceWorkForHistory(userId: string, attemptIds: string[]) {
  const ids = [...new Set(attemptIds)].slice(0, 100);
  const result = new Map<string, PracticeWorkView>();
  if (!ids.length) return result;
  const rows = await knowledgeQuery<Row>(`SELECT w.*,t.course_id,t.created_at AS attempt_created_at FROM knowledge_practice_work_revisions w JOIN knowledge_practice_attempts t ON t.id=w.attempt_id AND t.user_id=w.user_id WHERE w.user_id=? AND w.attempt_id IN (${ids.map(() => "?").join(",")}) ORDER BY w.attempt_id,w.revision DESC LIMIT 2000`, [userId, ...ids]);
  for (const id of ids) result.set(id, await view(userId, rows.filter(row => row.attempt_id === id)));
  return result;
}
/** Correct by appending a revision; delete by purging all content and retaining
 * one content-free revision/retry marker. Scored attempts are never rewritten. */
type CurrentAttempt = Awaited<ReturnType<typeof currentKnowledgePracticeAttempt>>;
function validateWork(input: PracticeWorkMutation, current: CurrentAttempt, prior: CurrentAttempt) {
  if (!current) return { status: "unavailable" as const };
  if (input.action !== "save") return null;
  if (input.work.steps.some(step => !current.attempt.result.criteria.some(criterion => criterion.criterionId === step.criterionId))) return { status: "invalid" as const };
  if (input.work.previousAttemptId && (input.work.previousAttemptId === input.attemptId || !prior || prior.courseId !== current.courseId || Date.parse(prior.attempt.createdAt) >= Date.parse(current.attempt.createdAt))) return { status: "invalid_link" as const };
  return null;
}
function revisionDecision(input: PracticeWorkMutation, id: string, fingerprint: string, rows: Row[]) {
  const latest = rows[0], replay = rows.find(row => row.id === id);
  if (replay) return replay.input_fingerprint === fingerprint ? { status: "replayed" as const, revision: latest.revision } : { status: "conflict" as const };
  if ((latest?.revision || 0) !== input.revision) return { status: "conflict" as const };
  if (input.action === "save" && rows.length >= PRACTICE_WORK_LIMITS.revisions) return { status: "revision_limit" as const };
  return { status: "recorded" as const, revision: input.revision + 1 };
}
export async function mutatePracticeWork(userId: string, raw: unknown) {
  const input = parsePracticeWorkMutation(raw);
  if (!input) return { status: "invalid" as const };
  const id = hash("practice-work-v1", userId, input.attemptId, input.requestId), fingerprint = hash(userId, input);
  const ownedSql = "SELECT t.course_id FROM knowledge_practice_attempts t JOIN courses c ON c.id=t.course_id AND c.user_id=t.user_id JOIN assignments a ON a.id=t.assignment_id AND a.user_id=t.user_id AND a.course_id=t.course_id WHERE t.id=? AND t.user_id=?";
  const insertSql = "INSERT INTO knowledge_practice_work_revisions(id,user_id,attempt_id,revision,input_fingerprint,payload_json) VALUES (?,?,?,?,?,?)";
  const values = (revision: number) => [id, userId, input.attemptId, revision, fingerprint, input.action === "save" ? JSON.stringify(input.work) : null];
  const deleteSql = "DELETE FROM knowledge_practice_work_revisions WHERE attempt_id=? AND user_id=?";
  if (isMysqlConfigured()) {
    // Resolve the lock key outside the transaction: an earlier consistent read
    // would freeze MySQL's snapshot before a competing course writer commits.
    const [parent] = await knowledgeQuery<{course_id:string}>(ownedSql,[input.attemptId,userId]);
    if (!parent) return { status: "unavailable" as const };
    return prisma.$transaction(async tx => {
    const read: PracticeReader = (sql, parameters) => tx.$queryRawUnsafe(sql, ...parameters);
    const parents = await read("SELECT id FROM courses WHERE id=? AND user_id=? FOR UPDATE",[parent.course_id,userId]);
    if (!parents.length) return { status: "unavailable" as const };
    const owned = await read(ownedSql + " FOR UPDATE", [input.attemptId, userId]);
    if (!owned.length) return { status: "unavailable" as const };
    if (input.action === "save") {
      const current = await currentKnowledgePracticeAttempt(userId, input.attemptId, read, true);
      const prior = input.work.previousAttemptId ? await currentKnowledgePracticeAttempt(userId, input.work.previousAttemptId, read, true) : null;
      const invalid = validateWork(input, current, prior); if (invalid) return invalid;
    }
    const result = revisionDecision(input, id, fingerprint, await rowsFor(userId, input.attemptId, read));
    if (result.status !== "recorded") return result;
    if (input.action === "delete") await tx.$executeRawUnsafe(deleteSql, input.attemptId, userId);
    await tx.$executeRawUnsafe(insertSql, ...values(result.revision));
    return result;
    }, { maxWait: 5000, timeout: 10000 });
  }
  // All reads, current-source validation and writes stay synchronous under the
  // same immediate transaction; no await can release/interleave the SQLite lock.
  const db = getDb();
  return db.transaction(() => {
    if (!db.prepare(ownedSql).get(input.attemptId, userId)) return { status: "unavailable" as const };
    if (input.action === "save") {
      const current = currentKnowledgePracticeAttemptSqlite(userId, input.attemptId);
      const prior = input.work.previousAttemptId ? currentKnowledgePracticeAttemptSqlite(userId, input.work.previousAttemptId) : null;
      const invalid = validateWork(input, current, prior); if (invalid) return invalid;
    }
    const rows = db.prepare("SELECT w.*,t.course_id,t.created_at AS attempt_created_at FROM knowledge_practice_work_revisions w JOIN knowledge_practice_attempts t ON t.id=w.attempt_id AND t.user_id=w.user_id WHERE w.user_id=? AND w.attempt_id=? ORDER BY w.revision DESC LIMIT 21").all(userId, input.attemptId) as Row[];
    const result = revisionDecision(input, id, fingerprint, rows);
    if (result.status !== "recorded") return result;
    if (input.action === "delete") db.prepare(deleteSql).run(input.attemptId, userId);
    db.prepare(insertSql).run(...values(result.revision));
    return result;
  }).immediate();
}

/** Bounded export of current eligible attempts plus their superseded authored
 * payloads; removal leaves only a content-free marker. Linked IDs are redacted
 * unless that linked attempt is still authorized/current. */
export async function exportPracticeWork(userId: string, attemptIds: string[]) {
  const ids = [...new Set(attemptIds)].slice(0, 100), exported = [];
  for (const attemptId of ids) {
    const rows = await rowsFor(userId, attemptId);
    for (const row of rows) {
      const projected = await view(userId, [row]);
      exported.push({ attemptId, revision: row.revision, recordedAt: timestamp(row.created_at), current: projected.current });
    }
  }
  return { revisions: exported, scope: "Up to 100 currently eligible attempts and 20 retained revisions each; deleted content omitted" };
}
