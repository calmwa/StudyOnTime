import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { engineeringPdf } from "../fixtures/engineering-pdf";
import { syntheticKnowledgeText, syntheticKnowledgeExtraction } from "../fixtures/knowledge-mirror";
import { createShowcaseTimings } from "../fixtures/showcase-timing";

test("showcase connects synced coursework, cited tutoring, concept handoff and one confirmed study task", async t => {
  const timings = createShowcaseTimings("coursework", line => t.diagnostic(line));
  t.after(() => timings.finish());
  timings.begin("fixture_init");
  const previous = { ...process.env }, directory = await mkdtemp(path.join(tmpdir(), "showcase-workflow-"));
  Object.assign(process.env, {
    NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "showcase.sqlite"), STORAGE_PROVIDER: "local",
    AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "showcase-fixture-secret-longer-than-thirty-two-characters", CANVAS_ALLOWED_HOSTS: "canvas.example.edu",
    NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", STUDY_WEB_RESEARCH_ENABLED: "false",
    AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-only", OPENAI_MODEL: "showcase-fixture", INNGEST_DEV: "1", INNGEST_EVENT_KEY: "", INNGEST_SIGNING_KEY: "",
    STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:showcase-fixture": { input: "1", output: "2" } }),
  });
  timings.begin("imports");
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const sync = await import("../../app/api/canvas/sync/route"), courses = await import("../../app/api/courses/route");
  const ingest = await import("../../app/api/rag/ingest-file/route"), workspace = await import("../../app/api/study/workspace/route");
  const source = await import("../../app/api/study/source/route"), extraction = await import("../../app/api/knowledge-mirror/extractions/route");
  const graphRoute = await import("../../app/api/knowledge-mirror/graph/route"), handoff = await import("../../app/api/knowledge-mirror/handoff/route");
  const checklist = await import("../../app/api/study/checklist/route"), tasks = await import("../../app/api/tasks/route");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror");
  const { inngest } = await import("../../lib/inngest/client");
  const { deleteStoredDocument } = await import("../../lib/storage");
  timings.begin("database_init");
  const db = getDb(), user = "showcase-owner", other = "showcase-other";
  let tutorCalls = 0, extractionCalls = 0, dispatched = 0;
  const instructions = "Explain how the Chain rule supports Backpropagation.";
  t.mock.method(inngest, "send", async () => { dispatched++; return { ids: ["controlled-event"] }; });
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === "https://canvas.example.edu") {
      if (url.pathname === "/api/v1/courses") return Response.json([{ id: 71, name: "Fictional calculus", course_code: "DEMO" }]);
      if (url.pathname.endsWith("/assignment_groups")) return Response.json([{ id: 72, name: "Exercises", group_weight: 100, assignments: [{ id: 73, name: "Chain rule practice", description: instructions, due_at: null, points_possible: 10 }] }]);
      if (url.pathname === "/api/v1/announcements") return Response.json([]);
    }
    assert.equal(url.href, "https://api.openai.com/v1/responses", "no uncontrolled outbound service");
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.store, false);
    const isExtraction = Boolean(payload.text.format.schema.properties.concepts);
    if (isExtraction) extractionCalls++; else tutorCalls++;
    const output = isExtraction ? {
      concepts: syntheticKnowledgeExtraction.concepts.map(concept => ({ ...concept, passage: 2 })),
      relations: syntheticKnowledgeExtraction.relations.map(relation => ({ ...relation, passage: 2 })),
    } : { status: "supported", explanation: "Use the Chain rule to differentiate composed functions.", evidence: [{ source: 1, quote: "The Chain rule is a prerequisite of Backpropagation." }] };
    return Response.json({ status: "completed", usage: { input_tokens: 100, output_tokens: 50 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(output) }] }] });
  });
  const headers = (owner = user) => ({ authorization: `Bearer ${createSessionToken({ userId: owner })}`, "Content-Type": "application/json" });
  const request = (url: string, body?: unknown, owner = user) => new Request(`http://localhost${url}`, { method: body === undefined ? "GET" : "POST", headers: headers(owner), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const ok = async (response: Response) => { const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body)); return body; };
  try {
    timings.begin("canvas_sync");
    ensureTenantUser(user); ensureTenantUser(other);
    await ok(await sync.POST(request("/api/canvas/sync", { domain: "https://canvas.example.edu", token: "fixture-token", selectedCourseIds: [71] })));
    const dashboard = await ok(await courses.GET(request("/api/courses"))), course = dashboard.courses[0], assignment = course.assignments[0];
    assert.equal(assignment.name, "Chain rule practice");
    timings.begin("upload_pdf");
    const form = new FormData(); form.set("course_id", course.id);
    form.set("file", new File([engineeringPdf(["Fictional material for integration testing.", syntheticKnowledgeText])], "Showcase lecture.pdf", { type: "application/pdf" }));
    const uploaded = await ok(await ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: headers().authorization }, body: form })));
    const documentId = uploaded.document_id;
    timings.begin("tutoring");
    const state = () => workspace.GET(request(`/api/study/workspace?assignment=${assignment.id}`)).then(ok);
    let context = await state();
    const document = context.sources.find((item: { id: string }) => item.id === documentId); assert.ok(document);
    const ask = (body: Record<string, unknown>) => workspace.POST(request("/api/study/workspace", { assignment: assignment.id, revision: context.state.revision, sourceIds: [documentId], ...body }));
    context = await ok(await ask({ query: "How does the Chain rule support Backpropagation?" }));
    const citation = context.state.messages[1].citations[0];
    assert.deepEqual(citation, { documentId, name: document.name, hash: document.hash, page: 2 });
    timings.begin("source_access");
    const location = `/api/study/source?${new URLSearchParams({ id: documentId, hash: document.hash, page: "2" })}`;
    const pdf = await source.GET(request(location)); assert.equal(pdf.status, 200); assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString(), "%PDF");
    assert.equal((await source.GET(request(location, undefined, other))).status, 404);
    timings.begin("follow_up");
    context = await ok(await ask({ action: "explain", messageIndex: 1 }));
    assert.equal((await state()).state.messages.length, 4); assert.equal(tutorCalls, 2);

    timings.begin("extraction");
    const queued = await extraction.POST(request("/api/knowledge-mirror/extractions", { documentId }));
    assert.equal(queued.status, 202); assert.equal(dispatched, 1);
    // Invoke the stored worker entry point explicitly. The separate local
    // Inngest diagnostic tests transport; this case tests shared record identity.
    const runId = (await queued.json()).runId;
    assert.equal((await processKnowledgeExtraction(runId)).status, "succeeded");
    assert.equal(extractionCalls, 1);
    assert.equal((await processKnowledgeExtraction(runId)).status, "succeeded"); assert.equal(extractionCalls, 1, "completed extraction is reused");
    const graphUrl = `/api/knowledge-mirror/graph?courseId=${course.id}`;
    const graph = await ok(await graphRoute.GET(request(graphUrl)));
    assert.equal(graph.nodes.length, 2); assert.equal(graph.edges.length, 1); assert.equal(graph.edges[0].reviewStatus, "unreviewed");
    assert.ok(graph.nodes.every((node: { progress: { status: string } }) => node.progress.status === "not_assessed"));
    assert.equal((await graphRoute.GET(request(graphUrl, undefined, other))).status, 404);
    for (const evidence of graph.evidence) assert.equal((await source.GET(request(evidence.sourceUrl))).status, 200);

    timings.begin("handoff");
    context = await ok(await ask({ sourceIds: [] }));
    const handoffUrl = `/api/knowledge-mirror/handoff?${new URLSearchParams({ assignmentId: assignment.id, conceptId: graph.nodes[0].id })}`;
    const draft = await ok(await handoff.GET(request(handoffUrl)));
    assert.equal(draft.sources[0].id, documentId); assert.equal(draft.sources[0].hash, document.hash);
    assert.deepEqual((await state()).state.sourceIds, [], "viewing a concept never overwrites a saved empty selection");

    timings.begin("planner");
    const added = await ok(await checklist.POST(request("/api/study/checklist", { assignment: assignment.id, revision: 0, action: "add", title: "Explain the Chain rule", origin: "assignment", quote: instructions })));
    const blocks = [{ itemId: added.items[0].id, date: new Date().toISOString().slice(0, 10), minutes: 25 }];
    const preview = await ok(await checklist.POST(request("/api/study/checklist", { assignment: assignment.id, revision: added.revision, action: "preview", blocks })));
    assert.equal((await ok(await tasks.GET(request("/api/tasks")))).tasks.length, 0);
    const confirmation = { assignment: assignment.id, revision: added.revision, action: "confirm", blocks, requestId: randomUUID(), previewToken: preview.preview.token };
    await ok(await checklist.POST(request("/api/study/checklist", confirmation)));
    assert.equal((await ok(await checklist.POST(request("/api/study/checklist", confirmation)))).replay, true);
    const planned = (await ok(await tasks.GET(request("/api/tasks")))).tasks;
    assert.equal(planned.length, 1); assert.equal(planned[0].assignment_id, assignment.id); assert.equal(planned[0].course_id, course.id);

    timings.begin("withdrawal");
    db.prepare("UPDATE documents SET study_available=0 WHERE id=? AND user_id=?").run(documentId, user);
    assert.equal((await source.GET(request(location))).status, 404);
    assert.equal((await handoff.GET(request(handoffUrl))).status, 404);
    assert.equal((await ok(await graphRoute.GET(request(graphUrl)))).nodes.length, 0);
    assert.ok((await state()).state.messages.filter((message: { role: string }) => message.role === "assistant").every((message: { unavailable: boolean }) => message.unavailable));
    assert.equal(tutorCalls, 2); assert.equal(extractionCalls, 1, "graph, handoff, planning and withdrawal do not generate AI output");
    timings.end("passed");
  } finally {
    timings.end("failed");
    await timings.measure("cleanup", async () => {
      try {
        for (const row of db.prepare<[string], { stored_path: string | null }>("SELECT stored_path FROM documents WHERE user_id=?").all(user)) if (row.stored_path) await deleteStoredDocument(user, row.stored_path);
      } finally {
        try { db.close(); } finally {
          try { await rm(directory, { recursive: true, force: true }); } finally {
            for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
          }
        }
      }
    });
  }
});
