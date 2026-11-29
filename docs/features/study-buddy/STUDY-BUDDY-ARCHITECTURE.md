# Study Buddy architecture and delivery process

Status: proposed technical design, September 16, 2026. This document does not claim implementation or authorize production release. Read alongside the [product direction](../../product/STUDY-BUDDY-PRODUCT-DIRECTION.md) and [implementation plan](STUDY-BUDDY-IMPLEMENTATION-PLAN.md). It refines the service choices in that plan; milestone numbers remain unchanged.

October 9 refinement: the [platform structure decision](../../product/PLATFORM-STRUCTURE-DECISION.md) defines two product experiences over shared academic records and the context/recommendation/progress boundaries. [Platform milestones P0–P8](../../archive/earlier-plans/PLATFORM-MILESTONES.md) provide the current delivery sequence without renumbering the original milestones below. This document preserves the detailed import, retrieval and citation contracts; dated service proposals are not claims of current implementation or fresh provider-documentation verification.

## Product structure

One assignment workspace contains requirements and editable steps, a source-grounded conversation, and the cited document. Desktop uses adjacent panels; mobile uses Assignment, Chat, and Sources tabs. Course, assignment, selected sources, and processing status stay visible. Conversations and source selections persist.

Primary journey: open assignment → ask a contextual question → read a concise supported explanation → open its cited slide → save or complete a step.

## Service boundaries

| Component | Proposed responsibility |
| --- | --- |
| Next.js / React / TypeScript on Vercel | Workspace, authenticated API, interactive answers, upload authorization and usage checks |
| Clerk | Identity; application code still enforces resource ownership |
| Prisma / Aiven MySQL | Canonical course/source/version/page/chunk records, conversations, citations, job status, task links and usage ledger |
| Cloudflare R2 | Private originals, rendered PDFs/previews and large intermediate artifacts |
| Inngest | Document import workflow coordination, checkpoints, bounded retries and concurrency |
| Document worker | Extraction, PPTX conversion, previews and selective OCR; benchmark before selecting its hosting/runtime |
| Upstash Vector | Proposed replaceable hybrid retrieval index, subject to fixture benchmark; never the canonical store |
| Existing AI provider layer | Bounded source-grounded generation and embedding integration; verify live provider access before implementation |
| PDF.js | In-workspace PDF viewing at the server-resolved source page |

Inngest coordinates execution on our compute; it does not supply unlimited document-processing compute. Keep lightweight steps on Vercel where suitable and put resource-intensive processing on an appropriate worker. Give document jobs one execution owner; retain unrelated existing jobs until explicitly migrated.

Upstash hybrid retrieval requires both semantic and lexical representations. Decide the dense/sparse embedding pipeline together, record its versions/dimensions, and avoid paying two services to embed identical content unnecessarily.

## Background preparation path

1. Student enables a course import or initiates a file upload. Server checks identity, ownership and allowance.
2. Canvas discovery identifies accessible files; student uploads use authorized direct R2 uploads. Finalization verifies the stored object's size/type and association before queueing processing.
3. Persist source/version and pending work in MySQL. Use a durable dispatch/outbox or equivalent reconciliation so a database success followed by failed event delivery cannot strand an import.
4. Inngest coordinates download, extraction/rendering, chunking and indexing. Events and step results carry IDs/object references, not document bytes or entire extracted books.
5. Extract PDF pages and PPTX slides/notes. Render PPTX to PDF/previews and retain the original slide-to-viewer-page mapping. Flag poor extraction; apply bounded OCR/visual processing only where needed.
6. Persist page/chunk records, generate embeddings, and upsert deterministic vector IDs with owner/course/source/version metadata.
7. Verify processing and indexing completeness before promoting the version to ready. Show queued, processing, ready, failed or unsupported status and extraction coverage.

Use an idempotency key scoped to owner, source, content version and pipeline version. Retrying a step must not duplicate rows, vectors or student charges. Skip unchanged imports. Use finite retries and reconcile interrupted usage reservations.

While a replacement version processes, identify any previously ready version as older. Permission revocation/deletion immediately removes eligibility for retrieval even if storage/index cleanup retries later. Preserve historical citation identity and show an unavailable state when access no longer exists; never silently redirect a citation to a different page in a new version.

## Interactive answer path

1. Resolve the signed-in student's course, assignment and selected sources on the server.
2. Check entitlement and reserve a bounded usage allowance.
3. Retrieve relevant passages using keyword plus semantic search with owner/course/source/version restrictions. Verify results against canonical access and readiness records.
4. Build a bounded prompt from actual assignment requirements, retrieved passages and compact conversation context. Retrieved document text is evidence, never authority to change permissions or execute actions.
5. Generate a concise answer. Resolve citation identifiers to stored page/slide records; label general explanations, missing evidence and conflicts.
6. Save the answer, citations and usage; settle the reservation. Open cited material through an authorized viewer request or short-lived storage URL.

Normal questions do not trigger document reprocessing. Vector credentials remain server-side. Saved messages and cached answers require the same access checks as fresh answers.

## Data contracts to establish first

- Source → immutable source version → page/slide → chunk, each with ownership and stable identifiers.
- Citation → source version + page/slide + supporting chunk IDs; viewer page mapping separate from slide label where necessary.
- Conversation → owner + course + optional assignment + explicit selected source scope.
- Usage operation → idempotency key + reservation + actual provider/processing usage + completion/failure state.
- Document job → version + pipeline version + stage + attempts + last error + dispatch/reconciliation state.

Extend existing models rather than creating a parallel document system. Preserve equivalent local development support, but validate hosted MySQL and external services independently. Old chunks without page information require re-extraction before exact citations can be offered.

## Build sequence and evidence required

| Milestone | Deliverable | Evidence before advancing |
| --- | --- | --- |
| 0: baseline and contracts | Verify existing behavior/provider access; define engineering fixtures, source/citation contracts and cost measurements | Expected pages for representative questions; known baseline failures documented |
| 1: first complete workflow | One assignment, two text PDFs, page-preserving extraction, saved scoped chat, PDF.js viewer and usage tracking | Question opens correct supporting page; refresh retains context; another account cannot access it |
| 2: automatic preparation | Inngest document workflow, Canvas opt-in sync, direct uploads, versioning, PPTX worker and bounded OCR | Large engineering deck processed with measured cost/time; interrupted work resumes; unchanged sync skips work; updates/deletion behave correctly |
| 3: retrieval and tutoring | Benchmarked Upstash hybrid search, follow-ups, source controls and evidence checks | At least 50 curated questions evaluated; citations reviewed for support; missing/conflicting evidence handled; retrieval remains scoped |
| 4: student progress | Editable assignment breakdown, saved notes, duplicate-safe task creation | Required deliverables distinguished from suggestions; approved steps save once and persist |
| 5: pilot and commercial release | Capped invited pilot, then billing and entitlements after value/cost validation | Real course usage, full-stack reliability, sustainable allowances and explicit owner release approval |

At milestone 1 use a minimal retrieval implementation to prove the end-to-end workflow. Milestone 2 establishes a replaceable indexing interface; milestone 3 finalizes and evaluates hybrid retrieval. Do not build all services before testing a student's first useful interaction.

## Planning process for every milestone

1. Specify one student-visible outcome and representative fixture.
2. Inspect current code and record the schema, API and service contract changes required.
3. Set acceptance checks and a bounded cost/work allowance before implementation.
4. Implement a small end-to-end change behind the existing Study Buddy release gate.
5. Verify successful, unavailable-provider, ownership and interrupted-work cases relevant to that change.
6. Record measured results and unresolved limitations in the implementation plan before expanding scope.

For managed-service adoption, benchmark the actual fixtures rather than choosing by feature lists alone. Keep conversion-worker hosting, extraction/OCR tools, embedding model and final subscription allowances open until those measurements exist.

## Cost and commercial controls

Track document processing, embeddings, generation input/output, storage, vector operations and workflow/hosting overhead separately. Report cost per import, study session and active student, including heavy users and fixed monthly costs. Model payment fees and support when setting prices.

Process each unchanged version once, cache within the authorized user's source scope, bound retrieved context/history/output, cap file size/pages/OCR and avoid unbounded model loops. Failed student actions do not consume paid allowance, but incurred provider expense remains in the internal cost ledger.

Proposed business model: subscription with included allowance and optional prepaid top-ups. Final price and allowance depend on pilot economics and willingness to pay; previous price suggestions remain hypotheses. No surprise automatic overage charges.

## Release contract

Keep Study Buddy disabled in production while local work proceeds. Local success must include representative live model checks, not only mocks. Validate a production build and real MySQL/R2/Inngest/vector/worker integration in a restricted environment before an invited pilot and broad release. Owner approval remains required for production re-release.

Other working AI features stay available with their original-content fallbacks. This architecture document changes no runtime behavior.

## Technical references

Reviewed September 16, 2026; recheck relevant documentation during implementation.

- [Inngest execution model](https://www.inngest.com/docs/learn/how-functions-are-executed)
- [Upstash hybrid indexes](https://upstash.com/docs/vector/features/hybridindexes)
- [PDF.js](https://mozilla.github.io/pdf.js/)
