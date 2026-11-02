import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

test("MySQL publishes a 100-file manifest atomically and preserves current-source visibility", { skip: process.env.RUN_STUDY_MYSQL_TESTS !== "1", timeout: 60000 }, async t => {
  const target = new URL(process.env.DATABASE_URL!);
  assert.equal(target.hostname, "127.0.0.1");
  assert.equal(target.pathname, "/study_budget_test");
  Object.assign(process.env, { NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_IMPORTS_ENABLED: "true" });
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { queueStudyImport, listStudyMaterials } = await import("../../lib/study-import-store");
  const { discoverStudyMaterials } = await import("../../lib/study-imports");
  const user = `manifest-${randomUUID()}`, course = `course-${randomUUID()}`, otherCourse = `course-${randomUUID()}`;
  const domain = "https://fixture.instructure.com";
  let files = Array.from({ length: 100 }, (_, index) => ({ id: index + 1, display_name: `Lecture '${index};.pdf`, updated_at: "2026-10-01", size: 100, content_type: "application/pdf", url: `${domain}/files/${index + 1}/download` }));
  t.mock.method(globalThis, "fetch", async (input: unknown) => {
    assert.ok(String(input).startsWith(`${domain}/api/v1/courses/42/files`));
    return Response.json(files);
  });
  try {
    await ensurePrismaTenantUser(user);
    await prisma.userSettings.update({ where: { userId: user }, data: { canvasDomain: domain, encryptedCanvasToken: "fixture-token" } });
    await prisma.course.createMany({ data: [{ id: course, userId: user, canvasId: 42, code: "FIX", name: "Fixture" }, { id: otherCourse, userId: user, canvasId: 43, code: "OTHER", name: "Other" }] });
    const run = await queueStudyImport(user, course, domain, true);
    assert.equal((await discoverStudyMaterials(course, run.runId)).length, 100);
    const materials = await listStudyMaterials(user, course);
    assert.equal(materials.length, 100);
    assert.equal(materials.find(m => m.canvasFileId === 1)?.name, "Lecture '0;.pdf", "names are bound values");
    const first = materials.find(m => m.canvasFileId === 1)!, second = materials.find(m => m.canvasFileId === 2)!;
    await prisma.document.createMany({ data: [
      { id: "current-" + user, userId: user, courseId: course, materialId: first.id, fileName: "current", fileHash: "a" },
      { id: "old-" + user, userId: user, courseId: course, materialId: first.id, fileName: "old", fileHash: "b" },
      { id: "removed-" + user, userId: user, courseId: course, materialId: second.id, fileName: "removed", fileHash: "c" },
      { id: "other-" + user, userId: user, courseId: otherCourse, fileName: "other", fileHash: "d" },
    ] });
    await prisma.studyMaterial.update({ where: { id: first.id }, data: { status: "ready", documentId: "current-" + user, pageCount: 2, textPages: 2 } });
    files = files.filter(f => f.id !== 2);
    assert.equal((await discoverStudyMaterials(course, run.runId)).length, 98);
    const docs = await prisma.document.findMany({ where: { userId: user } });
    assert.equal(docs.find(d => d.id === "current-" + user)?.studyAvailable, true);
    assert.equal(docs.find(d => d.id === "old-" + user)?.studyAvailable, false);
    assert.equal(docs.find(d => d.id === "removed-" + user)?.studyAvailable, false);
    assert.equal(docs.find(d => d.id === "other-" + user)?.studyAvailable, true);
    assert.equal((await prisma.studyMaterial.findUnique({ where: { id: second.id } }))?.status, "removed");
    await queueStudyImport(user, course, domain, false);
    files = [];
    assert.deepEqual(await discoverStudyMaterials(course, run.runId), []);
    assert.equal(await prisma.studyMaterial.count({ where: { courseId: course } }), 100, "stale run cannot publish an empty manifest");
  } finally {
    await prisma.user.deleteMany({ where: { id: user } });
    await prisma.$disconnect();
  }
});
