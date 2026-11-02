import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("assignment suggestions use accessible course text without changing saved scope or calling AI", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-suggestions-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite"), NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "suggestions-fixture-secret-longer-than-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const route = await import("../../app/api/study/workspace/route");
  const { studyContext, saveStudyState } = await import("../../lib/study-workspace");
  const { startingStudySources } = await import("../../lib/study-preparation");
  const db = getDb();
  let providerCalls = 0;
  t.mock.method(globalThis, "fetch", async () => { providerCalls++; throw new Error("Suggestions must not call a provider"); });
  const request = (user = "student") => new Request("http://localhost/api/study/workspace?assignment=beam-task", { headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` } });
  try {
    ensureTenantUser("student"); ensureTenantUser("stranger");
    for (const [id, user] of [["mechanics", "student"], ["circuits", "student"], ["foreign", "stranger"]]) db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES (?,?,?,?)").run(id, user, id, id);
    db.prepare("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('beam-task','student','mechanics','Beam bending','<p>Calculate maximum bending stress.</p>')").run();
    for (const [id, user, course, content, available] of [
      ["beam", "student", "mechanics", "Maximum bending stress in a beam uses sigma = M y / I.", 1],
      ["thermal", "student", "mechanics", "Thermal expansion depends on temperature change.", 1],
      ["other-course", "student", "circuits", "Maximum bending stress in a beam uses sigma = M y / I.", 1],
      ["private", "stranger", "foreign", "Maximum bending stress in a beam uses sigma = M y / I.", 1],
      ["withdrawn", "student", "mechanics", "Maximum bending stress in a beam uses sigma = M y / I.", 0],
    ]) {
      db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path,study_available) VALUES (?,?,?,?,'hash','fixture',?)").run(id, user, course, `${id}.pdf`, available);
      db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)").run(id, user, course, id, content);
    }
    assert.equal((await route.GET(request("stranger"))).status, 404);
    let response = await route.GET(request()); assert.equal(response.status, 200);
    let context = await response.json();
    assert.deepEqual(context.suggestions.map((s: { documentId: string }) => s.documentId), ["beam"]);
    assert.equal(context.suggestions[0].page, 2); assert.equal(context.suggestions[0].hash, "hash");
    assert.deepEqual(context.state.sourceIds, []); assert.equal(context.state.revision, 0);
    assert.deepEqual(context.preparation.suggestedSourceIds, ["beam"]);
    assert.deepEqual(startingStudySources(context), ["beam"]);
    assert.match(context.preparation.instructions, /Calculate maximum bending stress/);
    assert.equal(context.preparation.questions.length, 3);
    assert.equal((db.prepare("SELECT count(*) AS n FROM study_conversations").get() as { n: number }).n, 0);
    const raw = (await studyContext("student", "beam-task"))!;
    assert.ok(await saveStudyState("student", raw, { ...raw.state, sourceIds: ["thermal"], revision: 1 }));
    context = await (await route.GET(request())).json();
    assert.deepEqual(context.state.sourceIds, ["thermal"]); assert.equal(context.state.revision, 1);
    assert.deepEqual(startingStudySources(context), ["thermal"]);
    assert.equal(context.suggestions[0].documentId, "beam");
    const saved = (await studyContext("student", "beam-task"))!;
    assert.ok(await saveStudyState("student", saved, { ...saved.state, sourceIds: [], revision: 2 }));
    context = await (await route.GET(request())).json();
    assert.deepEqual(startingStudySources(context), []);
    assert.deepEqual(context.preparation.suggestedSourceIds, ["beam"]);
    db.prepare("UPDATE documents SET study_available=0 WHERE id='beam'").run();
    context = await (await route.GET(request())).json(); assert.deepEqual(context.suggestions, []);
    assert.deepEqual(context.preparation.suggestedSourceIds, []);
    db.prepare("UPDATE assignments SET name='Submit PDF',description='Upload the required file by the due date.' WHERE id='beam-task'").run();
    context = await (await route.GET(request())).json(); assert.deepEqual(context.suggestions, []);
    assert.equal(providerCalls, 0);
    process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED = "false";
    response = await route.GET(request()); assert.equal(response.status, 404);
  } finally {
    db.close(); await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
