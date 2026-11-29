import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { engineeringPdf } from "../fixtures/engineering-pdf";
import { showcasePractice as demo } from "../fixtures/showcase-practice";
import type { knowledgeGraph } from "../../lib/knowledge-mirror-store";
import type { KnowledgeProfile } from "../../lib/knowledge-mirror-profile";
import { createShowcaseTimings } from "../fixtures/showcase-timing";

type Graph = Awaited<ReturnType<typeof knowledgeGraph>> & { profile: KnowledgeProfile };

test("fictional showcase connects owner review, scored practice, profile-aware tutoring and one confirmed task", { timeout: 30000 }, async t => {
  const timings = createShowcaseTimings("practice", line => t.diagnostic(line));
  t.after(() => timings.finish());
  timings.begin("fixture_init");
  const previous = { ...process.env }, directory = await mkdtemp(path.join(tmpdir(), "showcase-practice-"));
  const user = "showcase-practice-student", reviewer = "showcase-synthetic-reviewer", other = "showcase-practice-other";
  Object.assign(process.env, {
    NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "practice.sqlite"), STORAGE_PROVIDER: "local",
    AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "showcase-practice-fixture-secret-over-thirty-two-characters", CANVAS_ALLOWED_HOSTS: "canvas.example.edu",
    NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "true", KNOWLEDGE_PRACTICE_OWNER_ID: reviewer,
    STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", STUDY_WEB_RESEARCH_ENABLED: "false",
    AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-only", OPENAI_MODEL: "showcase-practice-fixture", INNGEST_DEV: "1", INNGEST_EVENT_KEY: "", INNGEST_SIGNING_KEY: "",
    STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:showcase-practice-fixture": { input: "1", output: "2" } }),
  });
  timings.begin("imports");
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const sync = await import("../../app/api/canvas/sync/route"), courses = await import("../../app/api/courses/route");
  const upload = await import("../../app/api/rag/ingest-file/route"), workspace = await import("../../app/api/study/workspace/route");
  const source = await import("../../app/api/study/source/route"), extraction = await import("../../app/api/knowledge-mirror/extractions/route");
  const graphRoute = await import("../../app/api/knowledge-mirror/graph/route"), handoff = await import("../../app/api/knowledge-mirror/handoff/route");
  const review = await import("../../app/api/knowledge-mirror/practice/review/route"), practice = await import("../../app/api/knowledge-mirror/practice/route");
  const items = await import("../../app/api/knowledge-mirror/practice/items/route"), checklist = await import("../../app/api/study/checklist/route"), tasks = await import("../../app/api/tasks/route");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror"), { inngest } = await import("../../lib/inngest/client");
  const { assessKnowledgePractice } = await import("../../lib/knowledge-mirror-assessment");
  const { deleteStoredDocument } = await import("../../lib/storage");
  timings.begin("database_init");
  const db = getDb();
  let tutorCalls = 0, extractionCalls = 0, dispatched = 0;
  const learnerPrompts: string[] = [], recordedAttemptIds: string[] = [];
  t.mock.method(inngest, "send", async () => { dispatched++; return { ids: ["controlled-rehearsal-event"] }; });
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === "https://canvas.example.edu") {
      if (url.pathname === "/api/v1/courses") return Response.json([{ id: 471, name: demo.course.name, course_code: demo.course.code }]);
      if (url.pathname.endsWith("/assignment_groups")) return Response.json([{ id: 472, name: "Fictional exercises", group_weight: 100, assignments: [{ id: 473, name: demo.assignment.name, description: demo.assignment.instructions, due_at: null, points_possible: 10 }] }]);
      if (url.pathname === "/api/v1/announcements") return Response.json([]);
    }
    assert.equal(url.href, "https://api.openai.com/v1/responses", "no uncontrolled outbound request");
    const payload = JSON.parse(String(init?.body)); assert.equal(payload.store, false);
    let output;
    if (payload.text.format.schema.properties.concepts) {
      extractionCalls++;
      output = { concepts: demo.concepts.map(concept => ({ name: concept.name, aliases: [], passage: concept.page, quote: concept.quote, confidence: "medium" })), relations: [] };
    } else {
      tutorCalls++;
      for (const message of payload.input as { role: string; content: string }[]) {
        if (message.role === "user" && message.content.includes("Private learner context:") && message.content.includes('"concepts"')) learnerPrompts.push(message.content);
      }
      const passage = [...String(payload.input[1].content).matchAll(/\[Source (\d+)\] \(PDF page (\d+)\)/g)].find(match => Number(match[2]) === 3);
      assert.ok(passage, "the actual retrieval must include the axial-stress source page");
      output = { status: "supported", explanation: "General study guidance: 1. Confirm the uniform axial-load assumptions. 2. Express force and area in compatible units. 3. Divide force by area; the hypothetical 1800 N / 60 mm^2 example gives 30 MPa.",
        evidence: [{ source: Number(passage[1]), quote: demo.concepts[1].quote }], calculations: [{ expression: "1800/60", result: "30", units: "MPa", meaning: "Hypothetical axial-stress arithmetic" }] };
    }
    return Response.json({ status: "completed", usage: { input_tokens: 100, output_tokens: 60 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(output) }] }] });
  });
  const request = (url: string, body?: unknown, actor = user) => new Request(`http://localhost${url}`, { method: body === undefined ? "GET" : "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: actor })}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const json = async (response: Response, status = 200) => { const body = await response.json(); assert.equal(response.status, status, JSON.stringify(body)); return body; };
  try {
    timings.begin("canvas_sync");
    for (const actor of [user, reviewer, other]) ensureTenantUser(actor);
    assert.equal(demo.reviewStatus, "pending_human_review", "synthetic test approval never changes authored review status");
    await json(await sync.POST(request("/api/canvas/sync", { domain: "https://canvas.example.edu", token: "fixture-token", selectedCourseIds: [471] })));
    const course = (await json(await courses.GET(request("/api/courses")))).courses[0], assignment = course.assignments[0];
    timings.begin("upload_pdf");
    const form = new FormData(); form.set("course_id", course.id); form.set("file", new File([engineeringPdf(demo.pages)], demo.source.title, { type: "application/pdf" }));
    const uploaded = await json(await upload.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` }, body: form })));
    const documentId = uploaded.document_id;
    timings.begin("tutoring");
    const state = () => workspace.GET(request(`/api/study/workspace?assignment=${assignment.id}`)).then(response => json(response));
    let context = await state();
    const document = context.sources.find((candidate: { id: string }) => candidate.id === documentId); assert.ok(document);
    const ask = (body: Record<string, unknown>) => workspace.POST(request("/api/study/workspace", { assignment: assignment.id, revision: context.state.revision, sourceIds: [documentId], ...body }));
    context = await json(await ask({ query: "Explain axial stress using the fictional uniform axial-load source." }));
    context = await json(await ask({ action: "explain", messageIndex: 1 }));
    assert.equal(context.state.messages.length, 4); assert.equal(context.state.messages[1].citations[0].page, 3);
    assert.equal(context.state.messages[1].calculations[0].result, "30");
    assert.equal(learnerPrompts.length, 0, "tutoring before reviewed practice has no invented learner profile");
    timings.begin("source_access");
    const location = `/api/study/source?${new URLSearchParams({ id: documentId, hash: document.hash, page: "3" })}`;
    const pdf = await source.GET(request(location)); assert.equal(pdf.status, 200); assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString(), "%PDF");
    assert.equal((await source.GET(request(location, undefined, other))).status, 404);
    timings.begin("extraction");
    const queued = await json(await extraction.POST(request("/api/knowledge-mirror/extractions", { documentId })), 202);
    // Stored worker entry point only. Real local Inngest transport is a separate diagnostic.
    assert.equal((await processKnowledgeExtraction(queued.runId)).status, "succeeded"); assert.equal(dispatched, 1);
    const graphUrl = `/api/knowledge-mirror/graph?courseId=${course.id}`;
    const graph = await json(await graphRoute.GET(request(graphUrl))) as Graph;
    assert.equal(graph.nodes.length, 4); assert.equal(graph.profile.counts.not_assessed, 4);
    const catalogUrl = `/api/knowledge-mirror/practice/items?assignmentId=${assignment.id}`;
    assert.equal((await json(await items.GET(request(catalogUrl)))).items.length, 0);

    timings.begin("practice_profile");
    const submissions: { rubricId: string; response: { requestId: string; rubricVersion: string; itemVersion: string; answers: typeof demo.items[number]["vectors"][number]["answers"] } }[] = [];
    let mechanicalVectors = 0;
    for (const [index, draft] of demo.items.entries()) {
      const concept = demo.concepts.find(candidate => candidate.key === draft.conceptKey)!;
      const node = graph.nodes.find(candidate => candidate.name === concept.name)!;
      const evidence = graph.evidence.find(candidate => candidate.conceptId === node.id && candidate.page === draft.page && candidate.hash === document.hash)!;
      assert.ok(evidence); assert.equal(evidence.quote, draft.quote);
      const rubricId = createHash("sha256").update(JSON.stringify([user, course.id, assignment.id, draft.id, evidence.id, document.hash])).digest("hex");
      const packet = { format: "practice-package-v1", review: { reference: "synthetic-software-fixture-not-human-review", reviewedAt: "2026-11-17T00:00:00.000Z" },
        rubric: { id: rubricId, version: "fixture-v1", itemId: draft.id, itemVersion: "fixture-v1", userId: user, courseId: course.id, assignmentId: assignment.id, reviewStatus: "reviewed",
          criteria: draft.criteria.map(criterion => ({ id: criterion.id, outcomeId: draft.conceptKey, conceptId: node.id, evidenceId: evidence.id, points: criterion.points,
            rule: criterion.rule.kind === "choice" ? { kind: "choice", options: criterion.rule.options.map(option => option.id), correct: criterion.rule.expectedOptionId } : criterion.rule })) },
        presentation: { title: draft.title, prompts: draft.criteria.map(criterion => ({ criterionId: criterion.id, prompt: criterion.prompt, ...(criterion.rule.kind === "choice" ? { options: criterion.rule.options } : {}) })) } };
      for (const vector of draft.vectors) {
        const result = assessKnowledgePractice(packet.rubric, { requestId: randomUUID(), rubricVersion: "fixture-v1", itemVersion: "fixture-v1", answers: vector.answers },
          { userId: user, courseId: course.id, assignmentId: assignment.id, itemId: draft.id, itemVersion: "fixture-v1", evidence: [{ id: evidence.id, conceptId: node.id }] });
        assert.equal(result.status, "scored");
        if (result.status !== "scored") throw new Error("Invalid draft vector");
        assert.equal(result.earnedPoints, vector.expectedEarnedPoints); assert.equal(result.possiblePoints, vector.expectedPossiblePoints); mechanicalVectors++;
      }
      // The alternate sixth question remains a draft; baseline provisions five.
      if (index >= 5) continue;
      if (!index) assert.equal((await review.POST(request("/api/knowledge-mirror/practice/review", { action: "preview", packet }, other))).status, 403);
      const preview = await json(await review.POST(request("/api/knowledge-mirror/practice/review", { action: "preview", packet }, reviewer)));
      assert.equal(preview.status, "preview");
      await json(await review.POST(request("/api/knowledge-mirror/practice/review", { action: "approve", packet, previewToken: preview.previewToken }, reviewer)), 201);
      const vector = draft.vectors.find(candidate => candidate.name === (index < 3 ? "correct" : index === 3 ? "incorrect" : "incomplete"))!;
      const body = { rubricId, response: { requestId: randomUUID(), rubricVersion: "fixture-v1", itemVersion: "fixture-v1", answers: vector.answers } };
      if (!index) assert.equal((await practice.POST(request("/api/knowledge-mirror/practice", body, other))).status, 404);
      const saved = await json(await practice.POST(request("/api/knowledge-mirror/practice", body)), 201);
      assert.equal(saved.result.earnedPoints, vector.expectedEarnedPoints); assert.equal(saved.result.possiblePoints, vector.expectedPossiblePoints); assert.equal(saved.result.verified, false);
      recordedAttemptIds.push(saved.result.attemptId);
      if (index === 4) assert.ok(saved.result.criteria.some((criterion: { answered: boolean }) => !criterion.answered), "skipped part remains missing evidence");
      submissions.push(body);
    }
    assert.equal(mechanicalVectors, 13, "all authored vectors checked without persisting extra attempts");
    const catalog = await json(await items.GET(request(catalogUrl))); assert.equal(catalog.items.length, 5);
    assert.doesNotMatch(JSON.stringify(catalog), /"(?:correct|expected|absoluteTolerance|reviewedAt|reviewerId|approvalId)"\s*:/);
    const historyUrl = `/api/knowledge-mirror/practice?assignmentId=${assignment.id}`;
    assert.equal((await json(await practice.GET(request(historyUrl)))).attempts.length, 5);
    const profiled = await json(await graphRoute.GET(request(graphUrl))) as Graph;
    assert.deepEqual(profiled.profile.counts, { practice_strength: 1, review: 1, building_evidence: 1, not_assessed: 1 });
    assert.equal(profiled.profile.provisional, true);
    assert.ok(profiled.nodes.every(node => node.progress.status !== "demonstrated"), "synthetic practice never produces verified mastery");
    const strain = profiled.profile.concepts.find(concept => concept.name === "Axial strain")!;
    assert.equal(strain.incompleteItems, 1); assert.equal(strain.fullyAnsweredItems, 0); assert.equal(strain.category, "building_evidence");
    await json(await practice.POST(request("/api/knowledge-mirror/practice", submissions[0])));
    assert.equal((await json(await practice.GET(request(historyUrl)))).attempts.length, 5);
    assert.deepEqual((await json(await graphRoute.GET(request(graphUrl)))).profile, profiled.profile, "delivery replay adds no varied practice");
    assert.equal((await graphRoute.GET(request(graphUrl, undefined, other))).status, 404);

    // Acceptance addition: earlier rehearsals stopped at profile -> planner and
    // never asked the tutor again after these same source-backed practice APIs.
    // This verifies prompt composition, not the controlled answer's teaching quality.
    timings.begin("follow_up");
    context = await json(await ask({ query: "Help me review axial stress using this assignment and selected source." }));
    assert.equal(tutorCalls, 3); assert.equal(learnerPrompts.length, 1);
    const learnerPrompt = learnerPrompts[0], learnerData = JSON.parse(learnerPrompt.slice(learnerPrompt.indexOf("{")));
    const stressContext = learnerData.concepts.find((concept: { concept: string }) => concept.concept === "Axial stress");
    assert.ok(stressContext);
    assert.equal(stressContext.provisionalProfile, "area_to_review"); assert.equal(stressContext.profileBasis, "reviewed_practice");
    assert.equal(stressContext.distinctItems, 1); assert.equal(stressContext.recentFullyAnsweredItems, 1); assert.equal(stressContext.recentFullMarksItems, 0);
    assert.equal(stressContext.difficulty, "not_reported"); assert.equal(learnerData.provisional, true);
    assert.ok(learnerData.unknown.includes("assistance_or_independence"));
    assert.doesNotMatch(learnerPrompt, /"(?:id|userId|courseId|assignmentId|documentId|hash|conceptId|rubricId|itemId|attemptId|criteria|answers|correct|expected|absoluteTolerance|quote)"\s*:/);
    for (const privateValue of [user, reviewer, other, course.id, assignment.id, documentId, document.hash, ...graph.nodes.map(node => node.id), ...graph.evidence.map(evidence => evidence.id), ...submissions.map(submission => submission.rubricId), ...recordedAttemptIds, ...demo.items.map(item => item.id)]) {
      assert.ok(!learnerPrompt.includes(privateValue), "private identifiers never enter the semantic learner message");
    }
    const followUpAnswer = context.state.messages.at(-1);
    assert.deepEqual(context.state.sourceIds, [documentId]);
    assert.deepEqual(followUpAnswer.citations, [{ documentId, name: document.name, hash: document.hash, page: 3 }]);
    assert.equal(followUpAnswer.calculations[0].result, "30");
    assert.doesNotMatch(JSON.stringify(context), /Private learner context:|learningSnapshot|provisionalProfile/);
    const stored = db.prepare("SELECT messages_json FROM study_conversations WHERE user_id=? AND assignment_id=?").get(user, assignment.id) as { messages_json: string };
    assert.doesNotMatch(stored.messages_json, /Private learner context:|learningSnapshot|provisionalProfile/);
    assert.deepEqual((await json(await graphRoute.GET(request(graphUrl)))).profile, profiled.profile, "asking for help creates no new scored practice or strength");

    timings.begin("handoff");
    context = await json(await ask({ sourceIds: [] }));
    const stressId = graph.nodes.find(node => node.name === "Axial stress")!.id;
    const handoffUrl = `/api/knowledge-mirror/handoff?${new URLSearchParams({ assignmentId: assignment.id, conceptId: stressId })}`;
    assert.equal((await json(await handoff.GET(request(handoffUrl)))).sources[0].id, documentId);
    assert.deepEqual((await state()).state.sourceIds, [], "concept handoff preserves the deliberately empty selection");
    timings.begin("planner");
    const added = await json(await checklist.POST(request("/api/study/checklist", { assignment: assignment.id, revision: 0, action: "add", title: "Review the fictional axial-stress method", origin: "assignment", quote: demo.assignment.instructions })));
    const blocks = [{ itemId: added.items[0].id, date: new Date().toISOString().slice(0, 10), minutes: 20 }];
    const preview = await json(await checklist.POST(request("/api/study/checklist", { assignment: assignment.id, revision: added.revision, action: "preview", blocks })));
    assert.equal((await json(await tasks.GET(request("/api/tasks")))).tasks.length, 0);
    const confirm = { assignment: assignment.id, revision: added.revision, action: "confirm", blocks, requestId: randomUUID(), previewToken: preview.preview.token };
    await json(await checklist.POST(request("/api/study/checklist", confirm))); assert.equal((await json(await checklist.POST(request("/api/study/checklist", confirm)))).replay, true);
    const planned = (await json(await tasks.GET(request("/api/tasks")))).tasks; assert.equal(planned.length, 1); assert.equal(planned[0].assignment_id, assignment.id);

    timings.begin("withdrawal");
    db.prepare("UPDATE documents SET study_available=0 WHERE id=? AND user_id=?").run(documentId, user);
    assert.equal((await source.GET(request(location))).status, 404); assert.equal((await handoff.GET(request(handoffUrl))).status, 404);
    assert.deepEqual((await json(await graphRoute.GET(request(graphUrl)))).profile.concepts, []);
    assert.equal((await json(await items.GET(request(catalogUrl)))).items.length, 0); assert.equal((await json(await practice.GET(request(historyUrl)))).attempts.length, 0);
    assert.equal(tutorCalls, 3); assert.equal(extractionCalls, 1, "approval, scoring, profile, handoff, planner and withdrawal need no AI call");
    assert.equal(demo.reviewStatus, "pending_human_review");
    t.diagnostic(JSON.stringify({ synthetic: true, humanReviewed: 0, mechanicalVectors, recordedFixtureAttempts: 5,
      profileBeforeWithdrawal: profiled.profile.counts, confirmedFixtureTasks: planned.length,
      controlledTutorCalls: tutorCalls, controlledExtractionCalls: extractionCalls, liveProviderCalls: 0, workerTransport: "direct_function_invocation" }));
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
