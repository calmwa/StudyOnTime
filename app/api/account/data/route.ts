import { deleteStudyNamespace } from "@/lib/study-vector-client";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isMysqlConfigured, prisma } from "@/lib/prisma";
import { deleteStoredDocument } from "@/lib/storage";

/** Removes application data; the identity-provider login remains available. */
export async function DELETE(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json();
    if (body.confirm !== "DELETE") return Response.json({ error: "Type DELETE to confirm removal of your application data" }, { status: 400 });
    if (isMysqlConfigured()) {
      // Cancel queued work before deleting records. Refuse deletion while a worker
      // has an active lease so it cannot repopulate the account during deletion.
      const documents = await prisma.$transaction(async (tx) => {
        const running = await tx.syncJob.count({ where: { userId, status: "running" } });
        if (running) throw new Error("Wait for your current sync to finish before deleting data");
        await tx.syncJob.deleteMany({ where: { userId } });
        await tx.studyImport.updateMany({ where: { userId }, data: { enabled: false, status: "disabled", revision: { increment: 1 } } });
        await tx.document.updateMany({where:{userId},data:{studyAvailable:false}});
        return tx.document.findMany({ where: { userId }, select: { storedPath: true, vectorIndex: true } });
      });
      if (documents.some(d=>d.vectorIndex)) await deleteStudyNamespace(userId);
      for (const document of documents) if (document.storedPath) await deleteStoredDocument(userId, document.storedPath);
      await prisma.user.deleteMany({ where: { id: userId } });
    } else {
      const db = getDb();
      db.prepare("UPDATE study_imports SET enabled=0,status='disabled',revision=revision+1 WHERE user_id=?").run(userId);
      db.prepare("UPDATE documents SET study_available=0 WHERE user_id=?").run(userId);
      const documents = db.prepare("SELECT stored_path,vector_index FROM documents WHERE user_id = ?").all(userId) as { stored_path: string|null; vector_index:string|null }[];
      if (documents.some(d=>d.vector_index)) await deleteStudyNamespace(userId);
      for (const document of documents) if (document.stored_path) await deleteStoredDocument(userId, document.stored_path);
      db.transaction(() => {
        for (const table of ["document_chunks", "documents", "study_tasks", "assignments", "assignment_categories", "announcements", "courses", "user_settings"]) db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
        db.prepare("DELETE FROM users WHERE id = ?").run(userId);
      })();
    }
    return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return authErrorResponse(error) || Response.json({ error: "Deletion failed" }, { status: 409 });
  }
}
