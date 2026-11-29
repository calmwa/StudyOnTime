import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { knowledgeQuery } from "./knowledge-mirror-store";
import { parseStudyPreferences, type StudyPreferences, type StudyPreferencesView } from "./study-preferences-contract";
type Row = { study_preferences_json: string | null; study_preferences_revision: number | null };
const select = "SELECT s.study_preferences_json,s.study_preferences_revision FROM users u LEFT JOIN user_settings s ON s.user_id=u.id WHERE u.id=?";
function projection(row: Row | undefined): StudyPreferencesView | null {
  if (!row) return null;
  let preferences: StudyPreferences | null = null;
  if (row.study_preferences_json) { try { preferences = parseStudyPreferences(JSON.parse(row.study_preferences_json)); } catch { /* malformed data is not a preference */ } }
  return { revision: Number(row.study_preferences_revision || 0), preferences, provenance: preferences ? "student_selected" : "not_set" };
}
export async function readStudyPreferences(userId: string) { return projection((await knowledgeQuery<Row>(select,[userId]))[0]); }
/** Strict optimistic revision: old writes cannot restore defaults after reset. */
export async function saveStudyPreferences(userId: string, revision: number, preferences: StudyPreferences | null) {
  if (!Number.isSafeInteger(revision) || revision < 0 || revision > 1_000_000_000 || preferences !== null && !parseStudyPreferences(preferences)) return { status: "invalid" as const };
  const json = preferences ? JSON.stringify(parseStudyPreferences(preferences)) : null;
  const decide = (current: StudyPreferencesView | null) => !current ? "unavailable" : current.revision !== revision ? "conflict" : "ready";
  const update = "INSERT INTO user_settings(user_id,app_mode,study_preferences_json,study_preferences_revision,updated_at) VALUES (?,'live',?,?,CURRENT_TIMESTAMP)";
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    const owners = await tx.$queryRawUnsafe<unknown[]>("SELECT id FROM users WHERE id=? FOR UPDATE",userId);
    if (!owners.length) return { status:"unavailable" as const };
    const current = projection((await tx.$queryRawUnsafe<Row[]>(select,userId))[0]), status = decide(current);
    if (status !== "ready") return { status };
    await tx.$executeRawUnsafe(update+" ON DUPLICATE KEY UPDATE study_preferences_json=VALUES(study_preferences_json),study_preferences_revision=VALUES(study_preferences_revision),updated_at=CURRENT_TIMESTAMP",userId,json,revision+1);
    return { status:"saved" as const, view:{revision:revision+1,preferences:json?JSON.parse(json) as StudyPreferences:null,provenance:preferences?"student_selected" as const:"not_set" as const} };
  },{maxWait:5000,timeout:10000});
  return getDb().transaction(()=>{
    const current = projection(getDb().prepare(select).get(userId) as Row|undefined), status = decide(current);
    if (status !== "ready") return { status };
    getDb().prepare(update+" ON CONFLICT(user_id) DO UPDATE SET study_preferences_json=excluded.study_preferences_json,study_preferences_revision=excluded.study_preferences_revision,updated_at=CURRENT_TIMESTAMP").run(userId,json,revision+1);
    return { status:"saved" as const,view:{revision:revision+1,preferences:json?JSON.parse(json) as StudyPreferences:null,provenance:preferences?"student_selected" as const:"not_set" as const} };
  }).immediate();
}
