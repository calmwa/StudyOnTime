# Study Buddy implementation plan

Status: proposed implementation sequence; no feature work or production release is authorized by this document alone.

October 9 sequencing update: [platform milestones P0–P8](../../archive/earlier-plans/PLATFORM-MILESTONES.md) now coordinate the two services and define the next implementation order. This document retains original Study Buddy milestones 0–5, detailed feature contracts and dated implementation history. Historical gaps below may have later evidence in the [check log](../../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md); they are not a current consolidated status report. See the [structure decision](../../product/PLATFORM-STRUCTURE-DECISION.md) for shared-data boundaries.

Product reference: [Study Buddy product direction](../../product/STUDY-BUDDY-PRODUCT-DIRECTION.md).

Technical refinement: [Architecture and delivery process](STUDY-BUDDY-ARCHITECTURE.md) proposes Inngest for document workflows, a document-processing worker and Upstash Vector for benchmarked hybrid retrieval. The milestone sequence below remains the delivery order.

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
- Queue downloads, extraction, rendering and indexing as separate retryable work. Adopt the proposed Inngest document workflow while retaining unrelated existing jobs; assign each job type one execution owner. Reuse existing document/status records rather than performing a whole deck inside a page request. Verify a real worker/scheduler and capacity before claiming automatic background processing.
- Detect unchanged files and skip duplicate work. Use bounded retries, leases/checkpoints and a terminal error state with a retry action.
- Preserve original PDF pages; extract PPTX slide text/notes and create renderable slide previews in a worker. Do not rely on a browser natively rendering PPTX. Evaluate equation/diagram fidelity with the engineering fixtures.
- Flag image-only or poorly extracted pages. Add bounded OCR/visual processing where needed; show unsupported content explicitly when it cannot be interpreted reliably. Include large-deck tests, with measured processing time rather than an instant-readiness promise.
- Import student-provided textbook chapters and notes through the same pipeline. Bound file size, pages, storage and processing work.
- Promote a new version only after successful processing. Stop retrieving deleted or inaccessible sources; reconcile originals, previews, chunks, vectors and saved citation access.

Done when enabled courses import new and revised materials without manual download/upload, an unchanged resync adds no duplicate processing, interrupted jobs recover, and source status accurately reflects what the assistant can use.

## Milestone 3 — Reliable contextual tutoring

- Persist conversations and messages scoped to user/course, with optional assignment and explicit selected sources.
- Include assignment requirements and relevant passages automatically; retain bounded follow-up context. New course context starts or resumes a separate conversation.
- Implement keyword plus semantic retrieval, applying tenant/course/source/version filters before retrieval. Benchmark the proposed Upstash Vector hybrid index using the fixture set before finalizing adoption; retain MySQL as the canonical application database and private object storage for originals.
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

## Implementation update — September 24, 2026

Milestones 0–1 are in progress. The first local PDF workflow is implemented; this is not a production release or completion of the full milestone.

Implemented:

- Assignment details link to `/study?assignment=...` when Study Buddy is enabled. The workspace shows assignment instructions, course identity, saved conversation and editable source selection, with mobile tabs.
- New PDF uploads retain per-page chunk locations. Existing chunks without page metadata are excluded from this preview; upload the original PDF again to index its pages.
- Questions use only selected, owned course PDFs plus bounded assignment and recent conversation context. Source quotations are checked against retrieved text and displayed separately from general teaching. Answers use server-resolved citations that open the exact page in PDF.js, with extracted page text available for accessibility.
- One conversation per assignment persists in MySQL/Prisma or isolated local SQLite, with revision checks preventing concurrent overwrites. Export includes conversations; account/course/assignment deletion cascades remove them.
- Successful saved answers retain provider/model and reported input/output tokens. Existing shared request-attempt budgets and a 1,600-token output cap apply. These are not a complete billing ledger or monetary spending controls.
- Additive migration `20260924000000_study_workspace` adds nullable chunk page numbers and conversations. The hosted migration has not been applied in this session.
- New study routes and the workspace honor the existing production release switch. Other AI summaries retain their original-content fallbacks.

Current preview bounds: manual text-PDF uploads up to 4 MB, up to 10 selected sources, one conversation and 20 questions per assignment, bounded lexical retrieval over at most 2,000 chunks. The source list displays up to 100 page-indexed documents. These limits are local-preview safeguards, not commercial entitlements or final product limits.

Known work before milestone sign-off:

- Development settings have no `OPENAI_API_KEY`, but the production environment configuration passed live connectivity and two synthetic engineering questions. The configured GPT-5 nano initially exhausted the response budget; the workspace now opts into low reasoning for supported original GPT-5 models, leaving other feature defaults unchanged. Two examples do not establish broad course-material accuracy or latency targets. Use `npm run check:study -- --production-config` to repeat the isolated synthetic check; it uses the real AI provider but temporary local data/storage.
- Provider calls that fail or produce rejected/conflicting answers do not yet have a complete persistent usage ledger. Add reservations, reconciliation, cost accounting and broader spending controls before any pilot. Concurrent requests are protected against overwriting saved chat, but may both incur provider cost.
- Uploaded PDFs use content-hash document identities for citation stability. A complete source/version lifecycle for revised Canvas files remains milestone 2 work.
- The first engineering fixtures cover two lectures, exact supporting pages, source scoping and failures; the broader 50-question evaluation and real large-deck measurements remain outstanding.
- Hosted MySQL/R2 behavior, production deployment configuration, automatic Canvas preparation, Inngest, PPTX conversion/OCR and Upstash hybrid retrieval remain unvalidated or unimplemented. The conversion worker and embedding choices remain open.

Verification results are recorded in [the local workflow check log](../../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md).

## Background import hardening update — September 24, 2026

Milestone 2 now has a tested local text-PDF pipeline. Added shared access checks to legacy document/retrieval/policy/export readers, revoked-access withdrawal, incomplete-list protection, stale-run recovery, completion checks for unfinished files, bounded metadata reads and cleanup when the same content replaces its storage object. Production worker requests reject missing or forged signatures even if the development flag is mistakenly set.

The real local Inngest server registered the functions and completed a synthetic no-material job and a scheduled reconciliation run. PDF lifecycle tests use real extraction/storage/SQLite with controlled Canvas responses. This is not proof of an end-to-end real Canvas import or hosted MySQL execution, and milestone 2 is not complete.

Setup, missing credentials and current preview limits are in [the background import setup guide](../../operations/STUDY-BUDDY-IMPORT-SETUP.md). Verification results are in [the local check log](../../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md).

## Milestone 3 first implementation batch — September 24, 2026

Implemented locally:

- A Study Buddy-specific lexical retriever with term rarity weighting, engineering-symbol handling, duplicate removal and per-document diversity. Broad starting questions use assignment context; explicit topic changes do not automatically retrieve the last topic. This is not semantic search.
- An explicit supported/insufficient/conflicting answer contract. Exact quotes remain checked server-side, only used passages become citations, and citation numbering is resolved by the server. Insufficient responses use fixed text with no invented answer. Conflicting responses require quotations from at least two passages. These checks do not prove every generated explanation or conflict judgment is correct.
- Explain more and Give an example actions resolve their original question/answer on the server and re-retrieve from the same selected sources. They share existing generation limits and token caps.
- Save note bookmarks a persisted assistant answer without a new AI call or duplicate note. Notes live in the existing conversation JSON; editable notes and planner/task conversion remain milestone 4 work.
- Conversation responses and conversation exports redact answers/notes whose cited source version is no longer accessible. Stored history is preserved internally; the student sees a source-unavailable message.
- A 50-question synthetic retrieval benchmark and an expanded live synthetic tutoring check. Run `npx tsx scripts/check-study-retrieval.ts` for the provider-free retrieval baseline; `npm run check:study -- --production-config --tutoring` runs up to six real-provider questions using isolated synthetic local data.

The retrieval baseline found the expected passage in the first three results for 33/40 answerable questions (82.5%); all 10 unrelated questions returned no passages. These short synthetic fixtures are not the planned representative real-course answer-quality evaluation. Paraphrase misses demonstrate the remaining need for semantic retrieval.

Still required for milestone 3 completion: implement and benchmark managed semantic/hybrid indexing and retrieval, validate automatic relevant-source suggestions and broader real-course follow-ups, test diagram/equation limitations, and expand live answer-quality evaluation. At that checkpoint, Upstash credentials were absent; the follow-up below supersedes this status. Milestone 2 hosted import validation and cross-cutting usage/cost controls also remain open.

The existing economical provider/model configuration is unchanged. The [official retrieval guide](https://developers.openai.com/api/docs/guides/retrieval) informed the distinction between lexical and semantic retrieval; no OpenAI-hosted vector store was created. Study Buddy remains disabled in production.


## Semantic indexing follow-up — September 24, 2026

The first optional hybrid-search pipeline is implemented behind `STUDY_SEMANTIC_ENABLED` and the existing release gate: signed Inngest jobs, embedding batches, deterministic per-version vectors, unchanged-source deduplication, bounded reconciliation/retries, user namespaces, pre-query course/version filters, canonical database hydration and lexical fallback. Account deletion purges the user's namespace before database removal. No new hosted schema migration is needed for the existing Prisma vector fields; SQLite now adds its previously missing manifest column.

New credentials passed live checks. Inngest accepted a diagnostic event but has no registered app in the inspected signing-key environment. Upstash/OpenAI passed the disposable synthetic retrieval check: 39/40 expected passages in the top three, compared with lexical 33/40, and 10/10 unrelated questions with no passages. This fixture-calibrated retrieval result is not generated-answer accuracy or milestone completion.

Next: isolated hosted worker/migration validation with a real accessible Canvas PDF; durable usage and cost accounting; indexing status/retry controls; obsolete-vector cleanup; independent real-course retrieval and answer evaluation. Relevant-source suggestions, diagrams, large files and PPTX/OCR remain open. Keep Study Buddy and semantic imports off in production. Detailed evidence is in [the check log](../../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md).

## Assignment-source suggestions — September 25, 2026

Continued milestone 3 with local, assignment-based source suggestions. Opening the workspace ranks accessible PDFs in the current course against the assignment title and extracted instructions, returning up to three document suggestions with canonical version/page anchors and short text excerpts. Preview opens the original PDF page; adding a suggestion is explicit and does not overwrite saved selections or broaden the sources used by a question. Administrative words such as submission/file/deadline are excluded from the query. No provider call or embedding is made on workspace opening.

The UI now states that diagrams and image-only equations are not interpreted and asks students to inspect original figures, symbols and assumptions. This is a limitation notice, not added diagram understanding. Suggestion search shares the existing 100-source/2,000-chunk preview bounds, uses lexical matching, and may miss paraphrases or material outside the bounded sample. Suggestions are optional matches, not instructor-required readings.

Milestone 3 remains in progress: independent real-course answer-quality and adversarial-document evaluation, broader engineering follow-ups, indexing status/retry controls and cross-cutting cost accounting are still required. This change does not resolve hosted Inngest registration or authorize production release.

## Search preparation status and retries — September 25, 2026

The Sources panel now includes PDF search preparation status: waiting, requested/running, prepared, failed, or unsupported. Keyword search stays available, and unavailable background configuration is stated explicitly. Status reads do not invoke embedding or generation providers. Polling runs every ten seconds only while configured documents are waiting/preparing; students can also refresh manually. These statuses describe database preparation state, not a live Upstash health/readiness probe.

An authenticated `/api/study/indexing` endpoint lists up to 100 accessible course PDFs and accepts retries only for currently failed sources. It applies the main release gate, tenant/course/source access, same-origin authentication checks and shared document request limits. A conditional database update claims a retry before sending its uniquely identified event; concurrent clicks cannot create a second retry. Delivery failures remain queued for existing reconciliation instead of being reported as completed. No browser-submitted provider/model/namespace or source content is accepted.

Also corrected import configuration reporting: enabling semantic search alone must not claim Canvas imports are enabled. No new hosted migration, credential edit or production release was performed. Existing signed-worker concurrency and unchanged-source deduplication still apply. The persistent AI usage/cost ledger, obsolete-vector cleanup, independent real-course evaluation and hosted worker validation remain next requirements; this batch does not complete milestone 3.

## Persistent provider-attempt usage — September 25, 2026

Added a metadata-only `StudyUsage` ledger for Study Buddy answers, index embedding batches and query embeddings. Each attempt persists intent before calling a provider. Received token counts are written before answer validation/persistence, and final outcomes distinguish success, failure, rejected evidence and save/source conflicts. Embedding attempts are recorded independently, including successful embeddings followed by a Vector failure. Unchanged-document skips and reopening/saving notes do not create paid-provider records.

Unknown or invalid token counts remain null; they are not treated as free requests. Pending/received records remain visible after an interrupted process or failed settlement. Account export includes owned usage, and account deletion cascades remove it. No prompts, answers, excerpts, signed URLs or provider error bodies are stored in this table. Export returns null for this ledger if its hosted table has not yet been migrated, preserving other export data.

Additive migration `20260925000000_study_usage` is prepared and the Prisma client generated; the hosted migration has NOT been applied. Before enabling Study Buddy in staging, apply this alongside the existing workspace/import migrations and validate MySQL behavior. Local SQLite creates the equivalent table automatically. If intent cannot be persisted, a new Study Buddy provider call does not start.

This is provider-attempt accounting, not a complete cost/billing system. The existing AI wrapper does not surface usage from incomplete/malformed/provider-error responses, so such failures currently remain unknown even if the provider billed them. No dollar rates, cached-token breakdown, account/global monetary budgets, allowance reservations, reconciliation worker, student charges or billing UI are implemented here. The shared request-attempt limits remain unchanged. Complete these controls and independent real-course/hosted worker validation before a paid pilot; production remains paused.

## Provider admission and interrupted-attempt recovery — September 27, 2026

Study Buddy now admits at most two active provider attempts per student, with UTC-day preview limits of 60 answer attempts and 200 combined index/query embedding calls. A batch of up to 32 embedding inputs counts as one embedding call. All persisted outcomes count toward the daily limit, including failures, rejected answers and interrupted requests. These are operational safeguards, not subscription entitlements, student charges or dollar-denominated spending limits. Existing input/output and shared request limits also remain in force.

Admission and intent creation are atomic: MySQL locks the existing tenant row inside a transaction before counting and inserting; SQLite uses an immediate transaction. Over-limit answers return 429 with Retry-After and a readable explanation; denied embedding queries use the existing lexical fallback. These checks do not provide an application-wide monetary ceiling.

Pending/received attempts older than ten minutes are marked interrupted without discarding known tokens or pretending unknown usage is zero. Recovery runs lazily before admission for that student and through a bounded Inngest cron (five minutes, up to 100 records per run). It never replays a provider request or refunds daily attempt counts. Late usage can fill unknown counters without restoring an interrupted attempt to active/successful. The ten-minute expiry is a lease safeguard, not proof the provider stopped processing; current provider HTTP timeouts and route budgets are much shorter.

Additive migration `20260927000000_study_usage_reconciliation` indexes status/time for the scheduled scan. It and the previous usage migration remain unapplied to hosted MySQL. The cron uses the existing gated, signed Inngest endpoint; lazy recovery remains available if hosted workers are not registered. Hosted concurrency/cron execution still needs validation. Next requirements: monetary reservations and application-wide spending controls, provider-error usage reconciliation, and independent real-course/hosted-pipeline evidence. Study Buddy remains disabled in production.

## Monetary reservation controls — September 27, 2026

Added explicit per-student and site-wide estimated USD reservation budgets for Study Buddy provider calls. Admission reserves budget and creates its usage record atomically. Covered workspace, embedding and legacy query/quiz calls require configured exact-model rates when controls are enabled; production Study Buddy cannot bypass this by setting the local opt-in flag false. Other AI features retain their existing behavior.

Rate snapshots, reserved microdollars and estimated reported usage are persisted. Reservations remain held for the UTC day regardless of outcome; unknown usage never releases allowance. This is conservative operating-cost control, not billing, refundable entitlements or an exact invoice cap. The site aggregate survives account deletion; user-specific records cascade. New migration `20260927010000_study_cost_budgets` is prepared but unapplied to hosted MySQL.

Read [cost-control setup and limitations](../../operations/STUDY-BUDDY-COST-CONTROLS.md) before staging. Required next steps: choose explicit operator budgets/rates, validate transaction locking and migrations in staging, measure reservation accuracy with real-course material, complete known-usage settlement/provider-error reconciliation, and validate hosted Canvas/Inngest processing. Production remains paused; no private configuration or model defaults were changed.

## Disposable MySQL admission validation — September 27, 2026

Added `npm run check:study:mysql`, an isolated Docker runner that applies the full migration history and checks cross-process admission on MySQL 8.4. Initial execution uncovered a real deadlock during simultaneous site-budget reservation by different students. Added bounded retries only for database-confirmed transaction rollbacks; no provider call is replayed. The first rerun passed. Expanded the final check to repeat the shared-budget race five times.

Production remains disabled and hosted migrations remain unapplied. Remaining release gates include hosted Canvas/Inngest processing, explicit operator budget/rate configuration, provider-error usage reconciliation and real-course answer/citation evaluation. Local MySQL success does not complete those gates or authorize a release.

## Release validation and incomplete-output accounting — September 27, 2026

Added reusable read-only hosted readiness and isolated real-Inngest worker diagnostics. The local event-to-import-to-source-viewer path passed with synthetic Canvas responses. Live semantic retrieval again reached 39/40 top-three matches and 10/10 unrelated abstentions; hosted app registration and explicit monetary settings remain missing from inspected configuration.

Validated token usage from incomplete/failed OpenAI responses and malformed embedding results is retained before failed settlement. Reservations remain held; unknown transport/HTTP usage remains unknown. Workspace and legacy Study Buddy paths are covered. Follow-up prompts no longer include generated answer text as possible evidence, and Study Buddy OpenAI responses use a strict JSON schema in addition to server quotation checks. Other AI features retain their existing request formats/fallbacks.

Live tutoring still failed quality checks (quotation contamination, malformed JSON before schema enforcement, altered source text, incorrect arithmetic and weak follow-up instruction adherence). These are release blockers, not completed work. Follow [release validation](../../operations/STUDY-BUDDY-RELEASE-VALIDATION.md) for staging requirements and a fixed real-course evaluation. Production remains disabled; no hosted migration, app registration or private configuration was changed.

## Hosted staging foundation — September 30, 2026

The user-supplied staging database and private R2 configuration are now validated. All 14 migrations were applied only to staging using the Linux/Docker TLS-compatible migration path. Hosted accounting and disposable storage checks passed and test-owned data was removed. Private staging URL now uses strict TLS and the already trusted Aiven certificate. Production remains unchanged and Study Buddy flags remain off. Next external dependency: a Vercel preview containing the current changes and its environment settings, then registration of that preview's Inngest endpoint. Real-course evaluation and tutoring accuracy fixes are still required.
