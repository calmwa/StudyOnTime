import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { knowledgeQuery } from "./knowledge-mirror-store";
import { memoryIdentifier, memoryRevision, parseStudyMemoryChange, parseStudyMemoryChoices, STUDY_MEMORY_MAX_EXCLUSIONS, type StudyMemoryChoices, type StudyMemoryControls, type StudyMemoryChange } from "./study-memory-contract";

type Row = { study_memory_json: string | null; study_memory_revision: number; is_hidden: number | boolean };
const select = "SELECT study_memory_json,study_memory_revision,is_hidden FROM courses WHERE user_id=? AND id=?";
function projection(row: Row): StudyMemoryControls {
  let choices: StudyMemoryChoices | null = row.study_memory_json === null ? { goal: null, excludedConceptIds: [], usePracticeWork: false, useAcademicEvidence: false } : null;
  if (row.study_memory_json !== null) { try { choices = parseStudyMemoryChoices(JSON.parse(row.study_memory_json)); } catch { /* Fail closed for private teaching. */ } }
  return { ...(choices || { goal: null, excludedConceptIds: [], usePracticeWork: false, useAcademicEvidence: false }), revision: Number(row.study_memory_revision), integrity: choices ? "ready" : "reset_required" };
}
export async function readStudyMemoryControls(userId: string, courseId: string) {
  const row = (await knowledgeQuery<Row>(select, [userId, courseId]))[0];
  return row && !row.is_hidden && memoryRevision(Number(row.study_memory_revision)) ? projection(row) : null;
}
export async function exportStudyMemory(userId: string) {
  const rows = await knowledgeQuery<Row & { id: string }>("SELECT id,study_memory_json,study_memory_revision,is_hidden FROM courses WHERE user_id=? ORDER BY id", [userId]);
  return rows.map(row => ({ courseId: row.id, controls: projection(row) }));
}

/** Only explicit student choices are stored. No source text, profile or score. */
export async function changeStudyMemory(userId: string, courseId: string, revision: number, rawChange: StudyMemoryChange) {
  const change = parseStudyMemoryChange(rawChange);
  if (!memoryIdentifier(courseId) || !memoryRevision(revision) || !change) return { status: "invalid" as const };
  const decide = (row: Row | undefined, conceptOwned: boolean) => {
    if (!row || row.is_hidden && change.action !== "reset") return { status: "unavailable" as const };
    const current = projection(row);
    if (current.revision !== revision) return { status: "conflict" as const };
    if (current.integrity !== "ready" && change.action !== "reset") return { status: "reset_required" as const };
    if (change.action === "exclude" && !conceptOwned) return { status: "unavailable" as const };
    const ids = new Set(current.excludedConceptIds);
    if (change.action === "exclude") ids.add(change.conceptId);
    if (change.action === "include") ids.delete(change.conceptId);
    if (ids.size > STUDY_MEMORY_MAX_EXCLUSIONS) return { status: "limit" as const };
    const choices = change.action === "reset" ? { goal: null, excludedConceptIds: [], usePracticeWork: false, useAcademicEvidence: false }
      : { goal: change.action === "goal" ? change.goal : current.goal, excludedConceptIds: [...ids].sort(),
        usePracticeWork: change.action === "practice_work" ? change.enabled : current.usePracticeWork,
        useAcademicEvidence: change.action === "academic_evidence" ? change.enabled : current.useAcademicEvidence };
    return { status: "saved" as const, view: { ...choices, revision: revision + 1, integrity: "ready" as const }, json: change.action === "reset" ? null : JSON.stringify(choices) };
  };
  const ownedConcept = "SELECT id FROM knowledge_concepts WHERE id=? AND user_id=? AND course_id=?";
  const update = "UPDATE courses SET study_memory_json=?,study_memory_revision=? WHERE user_id=? AND id=?";
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    const row = (await tx.$queryRawUnsafe<Row[]>(select + " FOR UPDATE", userId, courseId))[0];
    const owned = change.action !== "exclude" || (await tx.$queryRawUnsafe<unknown[]>(ownedConcept, change.conceptId, userId, courseId)).length > 0;
    const result = decide(row, owned);
    if (result.status !== "saved") return result;
    await tx.$executeRawUnsafe(update, result.json, result.view.revision, userId, courseId);
    return { status: "saved" as const, view: result.view };
  }, { maxWait: 5000, timeout: 10000 });
  return getDb().transaction(() => {
    const db = getDb(), row = db.prepare(select).get(userId, courseId) as Row | undefined;
    const owned = change.action !== "exclude" || !!db.prepare(ownedConcept).get(change.conceptId, userId, courseId);
    const result = decide(row, owned);
    if (result.status !== "saved") return result;
    db.prepare(update).run(result.json, result.view.revision, userId, courseId);
    return { status: "saved" as const, view: result.view };
  }).immediate();
}
