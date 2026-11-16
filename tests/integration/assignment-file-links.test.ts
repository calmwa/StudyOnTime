import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("assignment links persist atomically and rank only current owned accessible sources", async t => {
  const previous = { ...process.env };
  const mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "assignment-links-"));
  if (mysql) {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test");
  } else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite") });
  Object.assign(process.env, { CANVAS_ALLOWED_HOSTS: "canvas.example.edu", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "assignment-links-fixture-secret-longer-than-32-characters", STORAGE_PROVIDER: "local" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { syncCanvasToDatabase } = await import("../../lib/canvas");
  const { studyContext, saveStudyState } = await import("../../lib/study-workspace");
  const { linkedAssignmentSources } = await import("../../lib/assignment-file-links");
  const { suggestStudySources } = await import("../../lib/study-suggestions");
  const { prepareStudyAssignment, startingStudySources } = await import("../../lib/study-preparation");
  const { createSessionToken } = await import("../../lib/auth");
  const workspace = await import("../../app/api/study/workspace/route");
  const exporter = await import("../../app/api/account/export/route");
  const deletion = await import("../../app/api/account/data/route");
  const db = mysql ? null : getDb();
  const user = "p2-owner", stranger = "p2-stranger", course = `course-canvas-81-${user}`, assignment = `asg-canvas-83-${user}`;
  const execute = async (sql: string, ...values: (string | number | null)[]) => mysql ? prisma.$executeRawUnsafe(sql, ...values) : db!.prepare(sql).run(...values);
  const links = async () => mysql ? prisma.assignmentFileLink.findMany({ where: { userId: user }, orderBy: { canvasFileId: "asc" } })
    : db!.prepare("SELECT canvas_file_id AS canvasFileId,upstream_reference AS upstreamReference FROM assignment_file_links WHERE user_id=? ORDER BY canvas_file_id").all(user) as { canvasFileId: number; upstreamReference: string }[];
  const req = (suffix: string, owner = user) => new Request(`http://localhost/api/${suffix}`, { headers: { authorization: `Bearer ${createSessionToken({ userId: owner })}` } });
  const original = '<p>Calculate bending stress.</p><a href="/courses/81/files/42/download?verifier=PRIVATE">Lecture</a><a href="/files/43">Other course</a><a href="/files/44">Foreign</a><a href="https://evil.example/files/45">External</a><a href="/courses/99/files/46">Wrong course</a>';
  let description: string | null | undefined = original, denied = false, calls = 0, moduleCase = "normal";
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    calls++;
    const url = new URL(String(input)); assert.equal(url.origin, "https://canvas.example.edu");
    if (url.pathname.endsWith("/modules")) return moduleCase === "denied" ? new Response("denied", {status:403}) : Response.json([{id:20,items_count:moduleCase === "oversized_pages" ? 52 : 4}]);
    if (url.pathname.endsWith("/modules/20/items")) return Response.json(moduleCase === "oversized_pages" ? [{id:1,type:"Assignment",content_id:83},...Array.from({length:51},(_,index)=>({id:index+2,type:"Page",page_url:`page-${index}`}))] : moduleCase === "incomplete" ? [] : [{id:1,type:"File",content_id:42},{id:2,type:"File",content_id:47},{id:3,type:"Assignment",content_id:83},{id:4,type:"Page",page_url:"unit-one"}]);
    if (url.pathname.endsWith("/pages/unit-one")) return Response.json({body:'<a href="/courses/81/files/48">Reading</a><a href="https://evil.example/files/99">Ignore</a>',published:true});
    if (url.pathname.endsWith("/courses")) return Response.json([{ id: 81, course_code: "ME", name: "Mechanics" }]);
    if (url.pathname.endsWith("assignment_groups")) return denied ? new Response("denied", { status: 403 }) : Response.json([{ id: 82, name: "Work", group_weight: 0, assignments: [{ id: 83, name: "Beam bending", due_at: null, points_possible: 100, ...(description === undefined ? {} : { description }) }] }]);
    if (url.pathname.endsWith("announcements")) return Response.json([]);
    throw new Error("Opening sources must not fetch files or call a provider");
  });
  const sync = () => syncCanvasToDatabase("fixture-token", "https://canvas.example.edu", [81], user, true);
  const addDocument = async (id: string, owner: string, courseId: string, fileId: number | null, name: string, content: string) => {
    if (fileId) await execute("INSERT INTO study_materials(id,user_id,course_id,canvas_file_id,fingerprint,name,status,document_id) VALUES (?,?,?,?,?,?,'ready',?)", `material-${id}`, owner, courseId, fileId, "version", name, id);
    await execute("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path,material_id) VALUES (?,?,?,?,?,'fixture',?)", id, owner, courseId, name, `hash-${id}`, fileId ? `material-${id}` : null);
    await execute("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)", `chunk-${id}`, owner, courseId, id, content);
  };
  try {
    for (const owner of [user, stranger]) {
      if (mysql) await ensurePrismaTenantUser(owner); else { ensureTenantUser(owner); await execute("INSERT INTO user_settings(user_id) VALUES (?)", owner); }
    }
    await execute("UPDATE user_settings SET canvas_domain='https://canvas.example.edu',encrypted_canvas_token='fixture-connection' WHERE user_id=?", user);
    assert.equal((await sync()).syncedCoursesCount, 1);
    assert.deepEqual((await links()).map(link => link.canvasFileId), [42, 43, 44]);
    assert.doesNotMatch(JSON.stringify(await links()), /PRIVATE|verifier/);
    const initialLinks = JSON.stringify(await links());
    await execute("INSERT INTO courses(id,user_id,canvas_id,code,name) VALUES ('p2-other',?,99,'OTHER','Other'),('p2-foreign',?,81,'PRIVATE','Private')", user, stranger);
    for (const [id, owner] of [[course, user], ["p2-other", user], ["p2-foreign", stranger]]) await execute("INSERT INTO study_imports(course_id,user_id,domain,enabled,run_id,status,requested_at) VALUES (?,?,'https://canvas.example.edu',1,'fixture','completed',0)", id, owner);
    await addDocument("p2-linked", user, course, 42, "Z linked.pdf", "Thermal expansion depends on temperature.");
    await addDocument("p2-lexical", user, course, null, "A beam.pdf", "Maximum bending stress in a beam uses sigma = M y / I.");
    await addDocument("p2-other-doc", user, "p2-other", 43, "Other.pdf", "Bending stress in a beam.");
    await addDocument("p2-private-doc", stranger, "p2-foreign", 44, "Private.pdf", "Bending stress in a beam.");
    const readsBefore = calls;
    let context = (await studyContext(user, assignment))!;
    let suggestions = await suggestStudySources(user, context);
    assert.deepEqual(suggestions.map(s => [s.documentId, s.origin]), [["p2-linked", "assignment_link"], ["p2-lexical", "text_match"]]);
    assert.equal(suggestions[0].page, 2); assert.equal(suggestions[0].hash, "hash-p2-linked");
    context = { ...context, suggestions }; context.preparation = prepareStudyAssignment(context);
    assert.deepEqual(startingStudySources(context), ["p2-linked", "p2-lexical"]);
    assert.equal(await studyContext(stranger, assignment), null);
    assert.deepEqual(await linkedAssignmentSources(stranger, assignment), []);
    assert.equal((await workspace.GET(req(`study/workspace?assignment=${assignment}`))).status, 200);
    assert.equal(JSON.stringify(await links()), initialLinks, "GET never reconciles or rewrites associations");
    assert.equal(calls, readsBefore, "opening the workspace uses no provider or Canvas calls");
    await saveStudyState(user, context, { revision: 1, sourceIds: ["p2-lexical"], messages: [{ role: "user", content: "Keep my work" }] });
    context = (await studyContext(user, assignment))!;
    assert.deepEqual(startingStudySources(context), ["p2-lexical"]);
    await saveStudyState(user, context, { ...context.state, revision: 2, sourceIds: [] });
    assert.deepEqual(startingStudySources((await studyContext(user, assignment))!), []);
    description = undefined; assert.equal((await sync()).syncedCoursesCount, 1);
    assert.equal((await studyContext(user, assignment))!.assignment.description, original);
    assert.deepEqual((await links()).map(link => link.canvasFileId), [42, 43, 44]);
    denied = true; assert.equal((await sync()).syncedCoursesCount, 0); denied = false;
    assert.deepEqual((await links()).map(link => link.canvasFileId), [42, 43, 44]);
    await execute("UPDATE assignments SET description='Changed outside sync' WHERE id=?", assignment);
    assert.deepEqual(await linkedAssignmentSources(user, assignment), [], "instruction hashes suppress stale associations immediately");
    description = original; await sync();
    await execute("UPDATE documents SET file_hash='new-version' WHERE id='p2-linked'");
    assert.equal((await linkedAssignmentSources(user, assignment))[0].hash, "new-version");
    await execute("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path,material_id) VALUES ('p2-version-two',?,?,'New linked.pdf','version-two','fixture','material-p2-linked')", user, course);
    await execute("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES ('p2-version-two-chunk',?,?,'p2-version-two',0,3,'Updated lecture text.')", user, course);
    await execute("UPDATE documents SET study_available=0 WHERE id='p2-linked'");
    await execute("UPDATE study_materials SET document_id='p2-version-two' WHERE id='material-p2-linked'");
    await execute("UPDATE documents SET study_available=1 WHERE id='p2-linked'"); // Metadata alone must not expose the obsolete material version.
    assert.deepEqual((await linkedAssignmentSources(user, assignment)).map(source => [source.id, source.hash, source.page]), [["p2-version-two", "version-two", 3]]);
    assert.ok(!(await studyContext(user, assignment))!.sources.some(source => source.id === "p2-linked"));
    await execute("UPDATE study_materials SET document_id='p2-linked' WHERE id='material-p2-linked'");
    await execute("UPDATE documents SET study_available=CASE WHEN id='p2-linked' THEN 1 ELSE 0 END WHERE id IN ('p2-linked','p2-version-two')");
    await execute("UPDATE study_materials SET status='removed' WHERE id='material-p2-linked'");
    assert.deepEqual(await linkedAssignmentSources(user, assignment), []);
    await execute("UPDATE study_materials SET status='ready' WHERE id='material-p2-linked'");
    await execute("UPDATE study_imports SET enabled=0 WHERE course_id=?", course);
    assert.deepEqual(await linkedAssignmentSources(user, assignment), []);
    await execute("UPDATE study_imports SET enabled=1 WHERE course_id=?", course);
    await execute("UPDATE user_settings SET canvas_domain='https://other.example.edu' WHERE user_id=?", user);
    assert.deepEqual(await linkedAssignmentSources(user, assignment), []);
    await execute("UPDATE user_settings SET canvas_domain='https://canvas.example.edu',encrypted_canvas_token=NULL WHERE user_id=?", user);
    assert.deepEqual(await linkedAssignmentSources(user, assignment), []);
    await execute("UPDATE user_settings SET encrypted_canvas_token='fixture-connection' WHERE user_id=?", user);
    // A linked document beyond the catalog's first 100 remains discoverable, and
    // a saved eligible selection beyond that limit is preserved alongside it.
    await addDocument("p2-saved", user, course, null, "ZZ saved.pdf", "My saved study notes.");
    for (let i = 0; i < 101; i++) await addDocument(`p2-catalog-${i}`, user, course, null, `B catalog ${i}.pdf`, "Other material.");
    context = (await studyContext(user, assignment))!;
    await saveStudyState(user, context, { ...context.state, revision: 3, sourceIds: ["p2-saved"] });
    context = (await studyContext(user, assignment))!;
    assert.equal(context.sources.length, 100);
    assert.ok(context.sources.some(source => source.id === "p2-linked" && source.assignmentLink));
    assert.deepEqual(startingStudySources(context), ["p2-saved"]);
    // Reject a link write after the assignment update: both must roll back.
    if (mysql) await execute("CREATE TRIGGER p2_link_reject BEFORE INSERT ON assignment_file_links FOR EACH ROW BEGIN IF NEW.canvas_file_id=99 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='fixture rollback'; END IF; END");
    else await execute("CREATE TRIGGER p2_link_reject BEFORE INSERT ON assignment_file_links WHEN NEW.canvas_file_id=99 BEGIN SELECT RAISE(ABORT,'fixture rollback'); END");
    description = '<a href="/files/99">Should roll back</a>';
    assert.equal((await sync()).syncedCoursesCount, 0);
    assert.equal((await studyContext(user, assignment))!.assignment.description, original);
    assert.deepEqual((await links()).map(link => link.canvasFileId), [42, 43, 44]);
    await execute("DROP TRIGGER p2_link_reject");
    description = '<a href="/files/43">Revised source</a>'; await sync();
    assert.deepEqual((await links()).map(link => link.canvasFileId), [43]);
    assert.deepEqual(await linkedAssignmentSources(user, assignment), [], "a reference does not grant foreign-course access");
    const exported = await (await exporter.GET(req("account/export"))).json();
    assert.equal(exported.assignmentFileLinks.length, 1);
    assert.equal((await (await exporter.GET(req("account/export", stranger))).json()).assignmentFileLinks.length, 0);
    description = null; await sync(); assert.deepEqual(await links(), []);
    description = original; await sync();
    process.env.STUDY_MODULE_LINKS_ENABLED = "true";
    const { refreshStudyModuleLinks } = await import("../../lib/study-module-links");
    await addDocument("p2-module", user, course, 47, "Module.pdf", "Context from the module.");
    await addDocument("p2-page-file", user, course, 48, "Page link.pdf", "Context linked by a Canvas page.");
    const discovered = await refreshStudyModuleLinks(user, course);
    assert.equal(discovered.modules, 1); assert.equal(discovered.pages, 1);
    let moduleSources = await linkedAssignmentSources(user, assignment);
    assert.equal(moduleSources.find(source=>source.id === "p2-linked")!.origin, "assignment_link", "explicit links win over module context");
    assert.equal(moduleSources.find(source=>source.id === "p2-module")!.origin, "module_context");
    assert.equal(moduleSources.find(source=>source.id === "p2-page-file")!.origin, "module_context");
    const beforeIncomplete = JSON.stringify(await links()); moduleCase = "incomplete";
    await assert.rejects(refreshStudyModuleLinks(user, course)); assert.equal(JSON.stringify(await links()), beforeIncomplete);
    await assert.rejects(refreshStudyModuleLinks(stranger, course));
    moduleCase = "oversized_pages"; await assert.rejects(refreshStudyModuleLinks(user,course)); assert.equal(JSON.stringify(await links()),beforeIncomplete);
    moduleCase = "normal"; await sync();
    assert.ok((await linkedAssignmentSources(user, assignment)).some(source=>source.origin === "module_context"), "assignment sync preserves module-origin links");
    moduleCase = "denied"; await assert.rejects(refreshStudyModuleLinks(user, course));
    moduleSources = await linkedAssignmentSources(user, assignment);
    assert.ok(moduleSources.every(source=>source.origin === "assignment_link"), "known module denial retracts only module associations");
    await execute("UPDATE documents SET stored_path=NULL WHERE user_id=?", user);
    const deleted = await deletion.DELETE(new Request("http://localhost/api/account/data", { method: "DELETE", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) }));
    assert.equal(deleted.status, 200); assert.deepEqual(await links(), []);
  } finally {
    await execute("DROP TRIGGER IF EXISTS p2_link_reject");
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [user, stranger] } } }); await prisma.$disconnect(); }
    else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
