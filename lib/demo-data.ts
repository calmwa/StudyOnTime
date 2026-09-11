import { getDb } from "./db";

export function demoCourseIds(userId: string) {
  return ["6150", "6156", "6114", "6158"].map(code => `course-itcs${code}-${userId}`);
}

/** Remove only courses with the exact seed IDs; course codes can match real classes. */
export function removeDemoData(userId: string) {
  const db = getDb();
  db.transaction(() => {
    for (const id of demoCourseIds(userId)) {
      db.prepare("DELETE FROM courses WHERE id = ? AND user_id = ?").run(id, userId);
    }
    // Older versions could attach generated notes to a real course with the same code.
    db.prepare("DELETE FROM documents WHERE user_id = ? AND id IN (?, ?, ?, ?)").run(userId,
      ...["6150", "6156", "6114", "6158"].map(code => `doc-demo-ITCS${code}-${userId}`));
  })();
}
