import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";

test("usage ledger preserves unknowns, isolates tenants, settles once and blocks unrecorded calls", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-usage-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite"), OPENAI_API_KEY: "fixture" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { beginStudyUsage, recordStudyUsage, settleStudyUsage, exportStudyUsage } = await import("../../lib/study-usage");
  const { trackedStudyEmbedding } = await import("../../lib/study-embedding");
  const db = getDb(); let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ data: [{ index: 0, embedding: Array(1536).fill(0.01) }] }); });
  try {
    ensureTenantUser("student"); ensureTenantUser("other");
    const id = await beginStudyUsage("student", "answer", "openai");
    await recordStudyUsage("other", id, { inputTokens: 999, outputTokens: 999 });
    await settleStudyUsage("other", id, "succeeded");
    let row = db.prepare("SELECT * FROM study_usage WHERE id=?").get(id) as Record<string,unknown>;
    assert.equal(row.status, "pending"); assert.equal(row.input_tokens, null);
    await recordStudyUsage("student", id, { inputTokens: 120, outputTokens: 30 }, "fixture-model");
    await settleStudyUsage("student", id, "rejected");
    await recordStudyUsage("student", id, { inputTokens: 0, outputTokens: 0 });
    await settleStudyUsage("student", id, "succeeded");
    row = db.prepare("SELECT * FROM study_usage WHERE id=?").get(id) as Record<string,unknown>;
    assert.equal(row.status, "rejected"); assert.equal(row.input_tokens, 120); assert.equal(row.output_tokens, 30); assert.ok(row.finished_at);
    const invalid = await beginStudyUsage("student", "answer", "openai");
    await recordStudyUsage("student", invalid, { inputTokens: -1, outputTokens: Number.NaN });
    await settleStudyUsage("student", invalid, "conflict");
    row = db.prepare("SELECT * FROM study_usage WHERE id=?").get(invalid) as Record<string,unknown>;
    assert.equal(row.input_tokens, null); assert.equal(row.output_tokens, null);
    const pending = await beginStudyUsage("student", "answer", "openai");
    assert.equal((db.prepare("SELECT status FROM study_usage WHERE id=?").get(pending) as {status:string}).status,"pending","interrupted attempts remain visible, not falsely zero-cost successes");
    await trackedStudyEmbedding("student", "query_embedding", ["fixture question"]);
    row = db.prepare("SELECT * FROM study_usage WHERE feature='query_embedding'").get() as Record<string,unknown>;
    assert.equal(row.status,"succeeded"); assert.equal(row.input_tokens,null); assert.equal(row.output_tokens,0);
    assert.equal((await exportStudyUsage("student"))?.length,4); assert.deepEqual(await exportStudyUsage("other"),[]);
    assert.equal(calls,1);
    db.exec("ALTER TABLE study_usage RENAME TO unavailable_usage");
    await assert.rejects(trackedStudyEmbedding("student", "query_embedding", ["fixture question"]));
    assert.equal(calls,1,"no provider call when the ledger cannot persist intent");
    db.exec("ALTER TABLE unavailable_usage RENAME TO study_usage");
    db.prepare("DELETE FROM users WHERE id='student'").run();
    assert.deepEqual(await exportStudyUsage("student"),[]);
  } finally {
    db.close(); await rm(directory,{recursive:true,force:true});
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous);
  }
});
