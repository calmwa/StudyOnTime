import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { engineeringPdf, beamLecture } from "../fixtures/engineering-pdf";

test("PDF publication is atomic, rejects unreadable uploads and preserves accessible originals", async () => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1", directory = await mkdtemp(path.join(tmpdir(), "study-upload-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "fixture.sqlite") });
  Object.assign(process.env, { NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_SEMANTIC_ENABLED: "false", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "upload-fixture-secret-longer-than-thirty-two", STORAGE_PROVIDER: "local" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { knowledgeWrite, knowledgeQuery } = await import("../../lib/knowledge-mirror-store");
  const { createSessionToken } = await import("../../lib/auth");
  const { deleteStoredDocument } = await import("../../lib/storage");
  const ingest = await import("../../app/api/rag/ingest-file/route"), source = await import("../../app/api/study/source/route");
  const user = "upload-owner", bytes = engineeringPdf(beamLecture), hash = createHash("sha256").update(bytes).digest("hex");
  const id = `doc-${createHash("sha256").update(`${user}:upload-course:${hash}`).digest("hex")}`;
  const upload = (name = "Original.pdf", data = bytes, type = "application/pdf") => {
    const form = new FormData(); form.set("course_id", "upload-course"); form.set("file", new File([data], name, { type }));
    return ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` }, body: form }));
  };
  let trigger = false;
  const triggerName = "fixture_reject_study_chunks";
  const dropTrigger = async () => { if (trigger) { await knowledgeWrite(`DROP TRIGGER ${triggerName}`); trigger = false; } };
  try {
    if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES ('upload-course',?,'TEST','Fictional course')", [user]);
    // A failed chunk insert must not publish a new source or rename an old one.
    await knowledgeWrite(mysql ? `CREATE TRIGGER ${triggerName} BEFORE INSERT ON document_chunks FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fixture chunk failure'` : `CREATE TRIGGER ${triggerName} BEFORE INSERT ON document_chunks BEGIN SELECT RAISE(ABORT,'Fixture chunk failure'); END`); trigger = true;
    assert.equal((await upload()).status, 500);
    assert.equal(Number((await knowledgeQuery<{ n: number | bigint }>("SELECT COUNT(*) AS n FROM documents WHERE user_id=?", [user]))[0].n), 0);
    await dropTrigger();
    assert.equal((await upload()).status, 200);
    assert.deepEqual((await knowledgeQuery<{ page_number: number }>("SELECT page_number FROM document_chunks WHERE document_id=? ORDER BY chunk_index", [id])).map(row => row.page_number), [1, 2]);
    const original = await knowledgeQuery("SELECT file_name,file_hash,stored_path FROM documents WHERE id=?", [id]);
    await knowledgeWrite(mysql ? `CREATE TRIGGER ${triggerName} BEFORE INSERT ON document_chunks FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fixture chunk failure'` : `CREATE TRIGGER ${triggerName} BEFORE INSERT ON document_chunks BEGIN SELECT RAISE(ABORT,'Fixture chunk failure'); END`); trigger = true;
    assert.equal((await upload("Renamed.pdf")).status, 500);
    assert.deepEqual(await knowledgeQuery("SELECT file_name,file_hash,stored_path FROM documents WHERE id=?", [id]), original);
    await dropTrigger();
    for (const page of [1, 2]) {
      const pdf = await source.GET(new Request(`http://localhost/api/study/source?${new URLSearchParams({ id, hash, page: String(page) })}`, { headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` } }));
      assert.equal(pdf.status, 200); assert.equal(pdf.headers.get("content-type"), "application/pdf"); assert.deepEqual(Buffer.from(await pdf.arrayBuffer()), bytes);
    }
    assert.equal((await upload("Unsupported.pptx", Buffer.from("unsupported presentation"), "application/vnd.openxmlformats-officedocument.presentationml.presentation")).status, 415);
    assert.equal((await upload("Broken.pdf", Buffer.from("not a PDF"))).status, 422);
    assert.equal(Number((await knowledgeQuery<{ n: number | bigint }>("SELECT COUNT(*) AS n FROM documents WHERE user_id=?", [user]))[0].n), 1);
  } finally {
    await dropTrigger();
    const storageKey = `local:documents/${createHash("sha256").update(user).digest("hex")}/${createHash("sha256").update(id).digest("hex")}`;
    await deleteStoredDocument(user, storageKey);
    if (mysql) { await prisma.user.deleteMany({ where: { id: user } }); await prisma.$disconnect(); } else getDb().close();
    await rm(directory, { recursive: true, force: true }); for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
