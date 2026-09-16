import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";

/** null means this account has never selected or imported courses. */
export async function getCanvasCourseSelection(userId: string, domain: string): Promise<number[] | null> {
  let saved: string | null | undefined;
  if (isMysqlConfigured()) {
    saved = (await prisma.userSettings.findUnique({ where: { userId }, select: { canvasCourseSelectionJson: true } }))?.canvasCourseSelectionJson;
  } else {
    saved = (getDb().prepare("SELECT canvas_course_selection_json FROM user_settings WHERE user_id = ?").get(userId) as { canvas_course_selection_json: string | null } | undefined)?.canvas_course_selection_json;
  }
  if (saved != null) {
    const selection = JSON.parse(saved);
    if (!selection || typeof selection.domain !== "string" || !Array.isArray(selection.ids) || selection.ids.some((id: unknown) => !Number.isSafeInteger(id) || Number(id) <= 0)) {
      throw new Error("Invalid saved Canvas course selection");
    }
    // A selection from another school must never cause an import of all courses.
    return selection.domain === domain ? selection.ids : [];
  }
  // Older accounts did not retain selection preferences. Keep their existing
  // visible courses instead of expanding the import to all Canvas enrollments.
  const ids = isMysqlConfigured()
    ? (await prisma.course.findMany({ where: { userId, isHidden: false, canvasId: { not: null } }, select: { canvasId: true } })).map(course => course.canvasId!)
    : (getDb().prepare("SELECT canvas_id FROM courses WHERE user_id = ? AND is_hidden = 0 AND canvas_id IS NOT NULL").all(userId) as { canvas_id: number }[]).map(course => course.canvas_id);
  return ids.length ? ids : null;
}

export async function saveCanvasCourseSelection(userId: string, domain: string, ids: number[], invalidateCache = false) {
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  const json = JSON.stringify({ domain, ids: unique });
  if (isMysqlConfigured()) {
    await prisma.$transaction(async tx => {
      await tx.userSettings.upsert({ where: { userId }, update: { canvasCourseSelectionJson: json, ...(invalidateCache ? { lastSyncedAt: null } : {}) }, create: { userId, canvasCourseSelectionJson: json } });
      await tx.course.updateMany({ where: { userId, canvasId: { not: null } }, data: { isHidden: true } });
      await tx.course.updateMany({ where: { userId, canvasId: { in: unique } }, data: { isHidden: false } });
    });
  } else {
    const db = getDb();
    db.transaction(() => {
      db.prepare("INSERT INTO user_settings (user_id, canvas_course_selection_json) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET canvas_course_selection_json = excluded.canvas_course_selection_json").run(userId, json);
      if (invalidateCache) db.prepare("UPDATE user_settings SET last_synced_at = NULL WHERE user_id = ?").run(userId);
      db.prepare("UPDATE courses SET is_hidden = 1 WHERE user_id = ? AND canvas_id IS NOT NULL").run(userId);
      const show = db.prepare("UPDATE courses SET is_hidden = 0 WHERE user_id = ? AND canvas_id = ?");
      for (const id of unique) show.run(userId, id);
    })();
  }
}
