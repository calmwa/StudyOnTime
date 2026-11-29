import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { engineeringPdf } from "../fixtures/engineering-pdf";
import { syntheticKnowledgeExtraction, syntheticKnowledgeText } from "../fixtures/knowledge-mirror";

function heldResponse() {
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const resumed = new Promise<void>(resolve => { release = resolve; });
  return { started, release, async hold() { entered(); await resumed; } };
}

test("account DELETE fences held import, extraction and index workers while preserving all B rows and private artifacts", { timeout: 60000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "account-lifecycle-"));
  if (mysql) {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.protocol, "mysql:"); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test");
  } else Object.assign(process.env, { DATABASE_URL: "", SQLITE_PATH: path.join(directory, "fixture.sqlite") });
  Object.assign(process.env, {
    NODE_ENV: "test", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "lifecycle-fixture-session-secret-longer-than-thirty-two",
    ENCRYPTION_SECRET: "lifecycle-fixture-encryption-secret-longer-than-thirty-two", STORAGE_PROVIDER: "local",
    NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "true", STUDY_IMPORTS_ENABLED: "true", STUDY_SEMANTIC_ENABLED: "true",
    STUDY_WEB_RESEARCH_ENABLED: "false", BACKGROUND_SYNC_ENABLED: "false", INNGEST_DEV: "1", INNGEST_EVENT_KEY: "", INNGEST_SIGNING_KEY: "",
    AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "lifecycle-fixture", UPSTASH_VECTOR_REST_URL: "https://fixture.upstash.io", UPSTASH_VECTOR_REST_TOKEN: "fixture",
    STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5",
    STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:lifecycle-fixture": { input: "1", output: "2" }, "openai:text-embedding-3-small": { input: "0.02", output: "0" } }),
  });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken } = await import("../../lib/auth");
  const { encryptToken } = await import("../../lib/crypto");
  const { storeDocument } = await import("../../lib/storage");
  const { inngest } = await import("../../lib/inngest/client");
  const { knowledgeQuery, knowledgeWrite, knowledgeRun } = await import("../../lib/knowledge-mirror-store");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror");
  const { queueStudyImport, finishStudyImport, getStudyMaterial } = await import("../../lib/study-import-store");
  const { discoverStudyMaterials, prepareStudyMaterial } = await import("../../lib/study-imports");
  const { indexStudyDocument } = await import("../../lib/study-semantic");
  const { studyNamespace } = await import("../../lib/study-vector-client");
  const extraction = await import("../../app/api/knowledge-mirror/extractions/route");
  const deletion = await import("../../app/api/account/data/route");
  const source = await import("../../app/api/study/source/route");
  const a = `lifecycle-a-${randomUUID()}`, b = `lifecycle-b-${randomUUID()}`;
  const course = (owner: string) => `${owner}-course`, document = (owner: string) => `${owner}-document`;
  const bytes = engineeringPdf([syntheticKnowledgeText]), hash = createHash("sha256").update(bytes).digest("hex");
  const domain = "https://fixture.instructure.com";
  const files = new Map([a, b].map((owner, i) => [i + 71, { id: i + 71, display_name: "Fictional.pdf", updated_at: "2026-11-19T12:00:00Z", size: bytes.length, content_type: "application/pdf", url: `${domain}/files/${i + 71}/download`, owner }]));
  const namespaces = new Map<string, Map<string, unknown>>();
  const download = heldResponse(), model = heldResponse(), upsert = heldResponse();
  const jobs: Promise<unknown>[] = [];
  let holding = false, providerCalls = 0, namespaceDeletes = 0, compensatedDeletes = 0;
  const request = (owner: string, route: string, method = "GET", body?: unknown) => new Request(`http://localhost/api/${route}`, { method, headers: { authorization: `Bearer ${createSessionToken({ userId: owner })}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const queueExtraction = async (owner: string) => {
    const response = await extraction.POST(request(owner, "knowledge-mirror/extractions", "POST", { documentId: document(owner) }));
    assert.equal(response.status, 202); return (await response.json()).runId as string;
  };
  t.mock.method(inngest, "send", async () => { throw new Error("Controlled event delivery outage"); });
  t.mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
    providerCalls++;
    const url = new URL(String(input)), body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (url.origin === domain) {
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer lifecycle-canvas-fixture");
      const number = Number(url.pathname.match(/\/(\d+)(?:\/download|\/files)?$/)?.[1]);
      const file = files.get(number); assert.ok(file, `Unexpected Canvas fixture path: ${url.pathname}`);
      if (url.pathname.includes("/courses/")) return Response.json([file]);
      if (url.pathname.startsWith("/api/v1/files/")) return Response.json(file);
      assert.equal(url.pathname, `/files/${file.id}/download`);
      if (holding && file.owner === a) await download.hold();
      return new Response(new Uint8Array(bytes));
    }
    if (url.href === "https://api.openai.com/v1/responses") {
      assert.equal(body.store, false);
      if (holding) await model.hold();
      return Response.json({ status: "completed", usage: { input_tokens: 120, output_tokens: 100 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(syntheticKnowledgeExtraction) }] }] });
    }
    if (url.href === "https://api.openai.com/v1/embeddings") return Response.json({ data: body.input.map((_: string, index: number) => ({ index, embedding: Array(1536).fill(0.01) })), usage: { total_tokens: 12 } });
    assert.equal(url.origin, "https://fixture.upstash.io");
    if (url.pathname === "/info") return Response.json({ result: { dimension: 1536, similarityFunction: "COSINE" } });
    const namespace = url.pathname.split("/")[2];
    assert.ok([studyNamespace(a), studyNamespace(b)].includes(namespace), "provider operations stay in fixture tenants");
    if (url.pathname.startsWith("/upsert/")) {
      if (holding && namespace === studyNamespace(a)) await upsert.hold();
      const entries = namespaces.get(namespace) || new Map<string, unknown>();
      for (const vector of body) entries.set(vector.id, vector);
      namespaces.set(namespace, entries); return Response.json({ result: "Success" });
    }
    assert.equal(init?.method, "DELETE");
    if (url.pathname.startsWith("/delete-namespace/")) { namespaceDeletes++; namespaces.delete(namespace); return Response.json({ result: "Success" }); }
    assert.equal(url.pathname, `/delete/${studyNamespace(a)}`);
    compensatedDeletes++;
    assert.ok(body.ids.length > 0);
    for (const id of body.ids) namespaces.get(namespace)?.delete(id);
    return Response.json({ result: { deleted: body.ids.length } });
  });
  const ownerFiles = async (owner: string) => {
    const folder = path.join(process.cwd(), "uploads", "documents", createHash("sha256").update(owner).digest("hex"));
    const entries = await readdir(folder, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => { if (error.code === "ENOENT") return []; throw error; });
    return Promise.all(entries.sort((x, y) => x.name.localeCompare(y.name)).map(async entry => {
      assert.ok(entry.isFile(), "fixture owner directory contains only private objects");
      return [entry.name, createHash("sha256").update(await readFile(path.join(folder, entry.name))).digest("hex")];
    }));
  };
  const ownerRows = async (owner: string) => {
    const rawTables = mysql ? await knowledgeQuery<{ name: string | Uint8Array }>("SELECT table_name AS name FROM information_schema.columns WHERE table_schema=DATABASE() AND column_name='user_id'")
      : (await knowledgeQuery<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'")).filter(({ name }) => /^[a-z_]+$/.test(name) && getDb().prepare(`PRAGMA table_info(${name})`).all().some(column => (column as { name: string }).name === "user_id"));
    // MySQL information_schema identifiers may be binary-encoded by the driver;
    // decode only metadata, then retain the existing identifier allowlist below.
    const tables = rawTables.map(({ name }) => ({ name: typeof name === "string" ? name : Buffer.from(name).toString("utf8") }));
    const snapshot: Record<string, string[]> = {};
    for (const { name } of [...tables, { name: "users" }].sort((x, y) => x.name.localeCompare(y.name))) {
      assert.match(name, /^[a-z_]+$/);
      const rows = await knowledgeQuery(`SELECT * FROM \`${name}\` WHERE ${name === "users" ? "id" : "user_id"}=?`, [owner]);
      snapshot[name] = rows.map(row => JSON.stringify(row, (_, value) => typeof value === "bigint" ? String(value) : value)).sort();
    }
    return snapshot;
  };
  try {
    for (const [i, owner] of [a, b].entries()) {
      if (mysql) await ensurePrismaTenantUser(owner); else { ensureTenantUser(owner); await knowledgeWrite("INSERT INTO user_settings(user_id) VALUES (?)", [owner]); }
      await knowledgeWrite("UPDATE user_settings SET canvas_domain=?,encrypted_canvas_token=? WHERE user_id=?", [domain, encryptToken("lifecycle-canvas-fixture"), owner]);
      await knowledgeWrite("INSERT INTO courses(id,user_id,canvas_id,code,name) VALUES (?,?,?,'FIXTURE','Fictional lifecycle course')", [course(owner), owner, i + 71]);
      await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name) VALUES (?,?,?,'Fictional task')", [`${owner}-assignment`, owner, course(owner)]);
      await knowledgeWrite("INSERT INTO study_tasks(id,user_id,course_id,assignment_id,title,scheduled_date) VALUES (?,?,?,?,'Preserve this task','2026-11-19')", [`${owner}-task`, owner, course(owner), `${owner}-assignment`]);
      const storedPath = await storeDocument(owner, document(owner), bytes, "application/pdf");
      await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,'Fictional.pdf',?,?)", [document(owner), owner, course(owner), hash, storedPath]);
      await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,1,?)", [`${owner}-chunk`, owner, course(owner), document(owner), syntheticKnowledgeText]);
    }
    const bImport = await queueStudyImport(b, course(b), domain, true), bMaterials = await discoverStudyMaterials(course(b), bImport.runId);
    await prepareStudyMaterial(course(b), bImport.runId, bMaterials[0]); await finishStudyImport(course(b), bImport.runId);
    assert.equal((await processKnowledgeExtraction(await queueExtraction(b))).status, "succeeded");
    assert.equal((await indexStudyDocument(document(b))).status, "indexed");
    assert.equal((await indexStudyDocument(document(a))).status, "indexed");
    await knowledgeWrite("UPDATE documents SET vector_index=NULL,vector_indexed_at=NULL WHERE id=?", [document(a)]);
    const bBefore = await ownerRows(b), bObjects = await ownerFiles(b), bVectors = [...namespaces.get(studyNamespace(b))!.entries()];
    assert.ok(bBefore.knowledge_evidence.length > 0 && bBefore.study_materials.length > 0 && bBefore.study_usage.length > 0);
    assert.equal(bObjects.length, 2); assert.ok(bVectors.length > 0);
    const aImport = await queueStudyImport(a, course(a), domain, true), aMaterials = await discoverStudyMaterials(course(a), aImport.runId), runId = await queueExtraction(a);
    holding = true;
    const importing = prepareStudyMaterial(course(a), aImport.runId, aMaterials[0]);
    const extracting = processKnowledgeExtraction(runId);
    const indexing = indexStudyDocument(document(a)).then(value => ({ value, error: null }), error => ({ value: null, error }));
    jobs.push(importing, extracting, indexing);
    await Promise.race([Promise.all([download.started, model.started, upsert.started]), new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error("Fixture workers did not reach their held provider boundaries")), 10000); timer.unref(); })]);
    const removed = await deletion.DELETE(request(a, "account/data", "DELETE", { confirm: "DELETE" }));
    assert.equal(removed.status, 200); assert.match(removed.headers.get("cache-control")!, /no-store/);
    assert.equal(namespaceDeletes, 1); assert.equal(namespaces.has(studyNamespace(a)), false);
    assert.ok(Object.values(await ownerRows(a)).every(rows => rows.length === 0), "all A-owned rows are deleted before held completions resume");
    download.release(); model.release(); upsert.release();
    await t.test("late import removes staged private bytes and cannot recreate records", async () => {
      await importing; assert.equal(await getStudyMaterial(aMaterials[0]), null);
      assert.deepEqual(await ownerFiles(a), []);
    });
    await t.test("late extraction cannot publish graph or resurrect usage", async () => {
      assert.equal((await extracting).status, "conflict"); assert.equal(await knowledgeRun(runId), null);
    });
    await t.test("late vector upsert is compensated within A's namespace", async () => {
      const result = await indexing; assert.match(String(result.error), /indexing failed/i); assert.equal(result.value, null);
      assert.equal(compensatedDeletes, 1); assert.equal(namespaces.get(studyNamespace(a))?.size || 0, 0);
    });
    assert.ok(Object.values(await ownerRows(a)).every(rows => rows.length === 0), "late completions cannot resurrect A-owned data");
    assert.deepEqual(await ownerRows(b), bBefore, "every B-owned table row remains byte-for-byte unchanged");
    assert.deepEqual(await ownerFiles(b), bObjects); assert.deepEqual([...namespaces.get(studyNamespace(b))!.entries()], bVectors);
    const beforeReplay = providerCalls;
    await prepareStudyMaterial(course(a), aImport.runId, aMaterials[0]);
    assert.equal((await processKnowledgeExtraction(runId)).status, "missing"); assert.equal((await indexStudyDocument(document(a))).status, "unavailable");
    assert.equal(providerCalls, beforeReplay, "late delivery replays make no provider calls after deletion");
    const query = `study/source?${new URLSearchParams({ id: document(b), hash, page: "1" })}`;
    assert.equal((await source.GET(request(a, query))).status, 404);
    const original = await source.GET(request(b, query)); assert.equal(original.status, 200); assert.deepEqual(Buffer.from(await original.arrayBuffer()), bytes);
  } finally {
    download.release(); model.release(); upsert.release(); await Promise.allSettled(jobs);
    t.mock.restoreAll();
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [a, b] } } }); await prisma.$disconnect(); } else getDb().close();
    for (const owner of [a, b]) await rm(path.join(process.cwd(), "uploads", "documents", createHash("sha256").update(owner).digest("hex")), { recursive: true, force: true });
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
