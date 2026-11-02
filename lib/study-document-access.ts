import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/** Also reject imported sources after a school change or opt-out, before the next sync. */
export async function studyDocumentScope(userId: string, courseId?: string): Promise<Prisma.DocumentWhereInput> {
  const settings = await prisma.userSettings.findUnique({ where: { userId }, select: { canvasDomain: true, encryptedCanvasToken: true } });
  return { userId, ...(courseId ? { courseId } : {}), studyAvailable: true, OR: [
    { materialId: null },
    ...(settings?.encryptedCanvasToken ? [{ material: { is: { userId, status: "ready", course: { studyImport: { is: { userId, enabled: true, domain: settings.canvasDomain || "" } } } } } }] : []),
  ] };
}
// The enclosing query must bind d.user_id/course_id to the authenticated owner.
export const STUDY_DOCUMENT_SQL = `d.study_available=1 AND (d.material_id IS NULL OR EXISTS (
  SELECT 1 FROM study_materials m JOIN study_imports i ON i.course_id=m.course_id
  JOIN user_settings s ON s.user_id=i.user_id
  WHERE m.id=d.material_id AND m.user_id=d.user_id AND m.document_id=d.id
  AND m.status='ready' AND i.enabled=1 AND i.domain=s.canvas_domain
  AND s.encrypted_canvas_token IS NOT NULL AND s.encrypted_canvas_token!=''))`;
