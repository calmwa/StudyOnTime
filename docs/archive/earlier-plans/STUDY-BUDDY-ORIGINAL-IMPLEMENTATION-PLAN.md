# Study Buddy implementation plan

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

Status: proposed implementation sequence; no feature work or production release is authorized by this document alone.

Product reference: [Study Buddy product direction](../../product/STUDY-BUDDY-PRODUCT-DIRECTION.md).

## Outcome and first release scope

A student opens an assignment, sees its requirements, asks for help using relevant course material, opens the cited slide beside the answer, and saves useful steps to the existing planner. The student should not have to download and re-upload Canvas material to another AI application.

First release includes course/source selection, authorized Canvas imports, PDF and PPTX processing, precise source locations, an integrated source viewer, saved contextual conversations, and editable assignment steps. Student-uploaded text-based textbook chapters and notes are supported. Large/scanned/image-heavy files must have explicit processing status and coverage limits.

Defer audio/video generation, publisher-portal integrations, cross-student shared libraries, extensive flashcards, autonomous scheduling, and mastery prediction. Basic existing quizzes remain available for local regression testing; expanding quizzes is not on the critical path.

## Existing foundation and gaps

| Area | Reuse | Required work |
| --- | --- | --- |
| Identity/data | Clerk, tenant checks, MySQL/Prisma, local SQLite | Scope every new resource and operation to its owner |
| Course context | Canvas courses, assignments, source links | Persistent assignment-to-source associations and explicit selected context |
| Materials | Private storage, document records, text extraction | PDF page/PPTX slide locations, versions, reliable processing jobs and source lifecycle |
| Retrieval | Text chunks and lexical ranking | Hybrid search, bounded database/index reads, selection filters and evidence evaluation |
| Assistant | Existing query/quiz endpoints and provider layer | Saved conversations, follow-up context, validated citations and in-app source navigation |
| Productivity | Assignment views, tasks, scheduler and focus timer | Editable proposed steps and duplicate-safe saves |
| Costs | Request budgets and summary-cache token telemetry | Unified generation/import usage ledger, reservations, spending controls and reporting |
| Release | NEXT_PUBLIC_STUDY_BUDDY_ENABLED | Keep production off; independent local and invited-pilot validation |

Current file touchpoints include components/StudyBuddyPanel.tsx, components/AssignmentDetails.tsx, components/Dashboard.tsx, lib/document-extract.ts, lib/rag.ts, lib/jobs.ts, lib/ai.ts, app/api/rag/*, app/api/documents/*, app/api/tasks/route.ts, prisma/schema.prisma and lib/db.ts. Verify their current state before each implementation milestone; do not assume older project status documents are current.

## Milestone 0 — Baseline and representative fixtures

- Recheck configured AI access with small synthetic prompts; prior funding errors are not proof of the present account state.
- Run targeted current regressions for summaries/fallbacks, tenant boundaries, tasks and the Study Buddy production switch.
- Establish a small representative course dataset: a multipart engineering assignment, two lectures, textbook excerpt, personal notes, conflicting instructions, missing material, a revised lecture and an image-heavy deck.
- Define expected supporting pages/slides and answerable versus unanswerable questions before tuning retrieval.
- Record baseline time/steps to find an explanation through the existing manual workflow.

Done when baseline failures are understood, the evaluation fixtures have expected outcomes, and later tests can distinguish model quality from API/connectivity problems.

## Milestone 1 — Assignment workspace and source viewer

Deliver a dedicated /study workspace with stable course and optional assignment context. Add an assignment action that opens that context directly. Keep the existing floating launcher as an entry point only while the feature is enabled.

Desktop: assignment/checklist, conversation, and source viewer. Mobile: Assignment, Chat, Sources tabs. Display selected class, assignment and sources persistently. Students can revise suggested source selection and return to the original assignment without losing the conversation.

Start with a vertical slice using a small text-based PDF: preserve page locations, ask a question, open the supporting page inside the workspace. This early slice establishes the citation/viewer contract before adding every import format.

Done when a student can open an assignment, ask one source-grounded question and inspect its supporting page without leaving the website; refresh preserves the chosen context; keyboard/mobile navigation works; cross-user source requests are denied.

## Milestone 2 — Materials ready before the student needs them

- Add course-level opt-in for automatic material import and a source library showing origin, status, version, last sync and extraction coverage.
- Discover accessible course files and follow assignment/module references where authorized. Rank explicit assignment links ahead of inferred relevance; do not assume every Canvas course exposes its files identically.
- Queue downloads, extraction, rendering and indexing as separate retryable work. Extend the current job infrastructure rather than performing a whole deck inside a page request. Verify a real worker/scheduler and capacity before claiming automatic background processing.
- Detect unchanged files and skip duplicate work. Use bounded retries, leases/checkpoints and a terminal error state with a retry action.
- Preserve original PDF pages; extract PPTX slide text/notes and create renderable slide previews in a worker. Do not rely on a browser natively rendering PPTX. Evaluate equation/diagram fidelity with the engineering fixtures.
- Flag image-only or poorly extracted pages. Add bounded OCR/visual processing where needed; show unsupported content explicitly when it cannot be interpreted reliably. Include large-deck tests, with measured processing time rather than an instant-readiness promise.
- Import student-provided textbook chapters and notes through the same pipeline. Bound file size, pages, storage and processing work.
- Promote a new version only after successful processing. Stop retrieving deleted or inaccessible sources; reconcile originals, previews, chunks, vectors and saved citation access.

Done when enabled courses import new and revised materials without manual download/upload, an unchanged resync adds no duplicate processing, interrupted jobs recover, and source status accurately reflects what the assistant can use.

## Milestone 3 — Reliable contextual tutoring

- Persist conversations and messages scoped to user/course, with optional assignment and explicit selected sources.
- Include assignment requirements and relevant passages automatically; retain bounded follow-up context. New course context starts or resumes a separate conversation.
- Implement keyword plus semantic retrieval, applying tenant/course/source/version filters before retrieval. Choose the vector index only after a small benchmark using the fixture set; retain MySQL as the canonical application database and private object storage for originals.
- Bound retrieved passages and history; route simple questions through the economical provider configuration. More expensive reasoning should be explicit and measured, not an unbounded agent loop.
- Return a short answer with source identifiers and page/slide anchors resolved by the server. Never trust model-generated resource URLs or unrestricted slide numbers.
- Distinguish supported course facts, general explanations, missing material and conflicting sources. Do not silently broaden beyond the student's selected sources to manufacture an answer.
- Make explanations useful for engineering: preserve variables/units, show equations legibly, and acknowledge when the diagram or assumptions are missing.
- Offer Explain more, Give an example and Save note without forcing students to repeat source context.

Done when the evaluation set demonstrates correct source selection and useful follow-ups; citations open the right source version/location; unanswerable questions are identified; prompt-like text inside documents cannot expand permissions or invoke actions.

## Milestone 4 — Turn assignment help into progress

- Generate a proposed assignment breakdown from the actual instructions and available rubric material.
- Clearly separate required deliverables from suggested study steps. Keep missing linked requirements visible rather than inventing them.
- Let students edit titles, estimates, order and target dates before saving.
- Create assignment-linked tasks through existing validated task/scheduler logic. Use idempotency so repeated clicks/retries cannot create duplicate plans.
- Respect available study time and deadlines; show conflicts or insufficient time. AI proposes work; deterministic code checks dates, capacity and ownership.
- Save useful notes/explanations in the assignment workspace and retain progress across sessions.

Done when a student can convert a conversation into a reviewed checklist and realistic study blocks without duplicate tasks or cross-course associations.

## Cross-cutting cost and reliability work (begin in milestone 1)

Track each import/generation operation with user, feature, provider/model, reported token usage, processing/storage usage, result and estimated cost. Avoid logging full student documents, credentials or signed URLs.

Reserve a bounded allowance before work begins, settle actual usage after completion, release reservations on failure, and reconcile interrupted jobs. Apply per-user limits, concurrency limits and an application-wide operating budget. Account for multi-call requests and retries. Avoid charging students for failed work or reopening saved outputs even when some underlying provider cost was incurred.

Cache reusable outputs by tenant, sources/versions, parameters and prompt version. Do not reuse personal content across students. Invalidate affected outputs when source permissions or versions change.

These controls must exist before broad access; checkout is not a substitute for cost enforcement.

## Milestone 5 — Invited pilot, then paid release

First conduct a small invited pilot with capped usage and measured cost. Confirm that students can complete the assignment-to-source workflow with fewer manual steps and return to use it again.

Only after validating that value, implement subscription checkout, verified/idempotent billing webhooks, entitlements, a usage dashboard and optional explicitly purchased top-ups. Test payment failures, cancellations, duplicate webhook deliveries and quota exhaustion. Preserve access/export behavior for saved work when an allowance or subscription expires; decide and disclose retention separately.

Evaluate a subscription plus allowance and prepaid top-ups. The earlier $7.99 proposal remains a pricing hypothesis. Set actual included actions, page/OCR/storage allowances and top-up prices from observed typical and heavy-user costs. Include processing, infrastructure, payment fees and support in the margin calculation; validate willingness to pay through purchases.

Done when real usage supports the allowance/price, account access follows billing state correctly, and caps prevent uncontrolled spending.

## Proposed data and API contracts

Finalize names in schema review rather than creating all tables immediately.

- Source/document: tenant, course, origin, external file reference, current version, access/processing status.
- Source version/page: hash, original/preview storage references, page or slide number, extracted content and coverage.
- Chunk: version/page location, retrieval text, embedding/index identifier; optional highlight coordinates.
- Conversation/message/citation: tenant/course/assignment context, selected sources, message content, referenced version/page/chunk and generation metadata.
- Assignment source link: explicit versus suggested association, student selection and provenance.
- Saved note/proposed plan: parent assignment/conversation, editable content, task-save idempotency key.
- Usage operation: reserved and actual usage, state, billing period and retry/reconciliation identifiers.

Server operations should cover listing sources/status, enqueueing imports, serving authenticated pages/previews, creating/resuming conversations, sending contextual messages, saving notes, generating plan previews and confirming task creation. Clients submit owned IDs and user input; servers resolve authoritative instructions, permissions and source URLs.

Use additive MySQL migrations and equivalent isolated local schema support. Plan reindexing of existing documents rather than pretending old chunks have page metadata they never retained.

## Acceptance and release checks

Proposed pilot targets, to be calibrated against the fixture set and measured environment:

- No cross-tenant access in adversarial API/storage/retrieval tests; no retrieval from deleted or deselected sources.
- Every displayed citation resolves to a valid source/version/location; manually review whether it supports the adjacent claim.
- On a curated set of at least 50 representative questions, target at least 90% useful, source-supported answers and correct handling of all explicitly missing-source cases. Record failures by category; these are evaluation targets, not accuracy claims.
- Measure time to first answer, completed answer, source opening and import readiness separately. Aim for common indexed questions to finish within 10 seconds at the 95th percentile in the pilot; establish large-deck import expectations from measurements.
- Resume interrupted processing; never duplicate imports, charges, or tasks on repeated requests.
- Successful and unavailable-AI browser flows work on desktop/mobile, including source viewing and returning to an assignment.
- Original assignment/policy/announcement behavior remains usable when unrelated AI summaries fail.
- Test realistic production-build behavior locally/staging, as well as development mode; passing local SQLite tests is not proof of hosted MySQL or worker behavior.

Keep NEXT_PUBLIC_STUDY_BUDDY_ENABLED off in production until the owner explicitly approves re-release after reviewing test/pilot evidence. Do not disable other AI features as part of this gate.

## First implementation batch

After approval to implement this plan, begin milestones 0–1 with a small engineering assignment and two PDFs: baseline checks, page-preserving extraction, assignment workspace, authenticated page viewer, one scoped conversation, and an end-to-end citation-opening test. Then complete the automatic import pipeline before presenting the convenience promise as delivered.
