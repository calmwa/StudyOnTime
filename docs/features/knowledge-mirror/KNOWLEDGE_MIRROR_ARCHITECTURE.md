# Knowledge Mirror architecture

Audit: October 21, 2026. StudyOnTime is the requested product name; the checkout/package still uses Academic Copilot / `canvas-coursepilot`. This work extends that application without a rename or replacement. Phase labels below refer to Knowledge Mirror, not platform P0–P8.

## Existing architecture and evidence

| Boundary | Actual repository integration | Capability and limits |
| --- | --- | --- |
| UI/runtime | `app/`, `components/Dashboard.tsx`, `components/StudyWorkspace.tsx`, `package.json` | Next 16.3.4, React 18.3, TypeScript; dashboard/assignment workspace exist. No Knowledge Mirror UI or graph library installed. |
| Identity | `proxy.ts`, `lib/auth.ts` | Clerk session bridge into verified application sessions; routes resolve the tenant server-side. SQLite tests use signed fixture sessions. |
| Persistence | `prisma/schema.prisma`, `lib/prisma.ts`, `lib/db.ts` | MySQL via Prisma/MariaDB adapter; SQLite local/test parity. New additive migrations require disposable MySQL proof before a separately authorized hosted rollout. |
| Canvas | `lib/canvas.ts`, `lib/canvas-prisma-snapshot.ts`, `lib/assignment-file-links.ts` | Atomic assignment snapshots; explicit assignment-file links. Module/page relationship ingestion remains unimplemented. |
| Materials | `lib/study-imports.ts`, `lib/document-extract.ts`, `lib/storage.ts` | Opt-in imports/private S3 originals, text-PDF page extraction; current preview bounds apply. No universal OCR/PPTX comprehension. |
| Authorization | `lib/study-document-access.ts`, `lib/study-workspace.ts`, `app/api/study/source/route.ts` | Owned, course-scoped eligible documents, current versions and private source viewer. Imports depend on current connection/domain and enabled import. |
| Retrieval/tutoring | `lib/study-retrieval.ts`, `lib/study-semantic.ts`, `lib/study-answer.ts`, `app/api/study/workspace/route.ts` | Lexical/optional Vector retrieval, saved assignment chat, quotation validation. Recorded live follow-up/arithmetic failures remain unresolved; no new quality pass is implied. |
| Providers/budgets | `lib/ai.ts`, `lib/request-budget.ts`, `lib/study-usage.ts`, `lib/study-cost.ts` | OpenAI/Gemini/Ollama adapter, structured-output option, shared request/attempt and conservative monetary reservations. Reservations are not student billing. |
| Jobs | `lib/inngest/client.ts`, `lib/inngest/study-functions.ts`, `app/api/inngest/route.ts` | Durable import/index/reconciliation functions with signature checking; hosted execution remains separately unverified. |
| Tests/release | `tests/`, `scripts/check-study-mysql.cjs`, `docs/archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md` | Unit, isolated SQLite, disposable MySQL and browser workflows. `npm run build` contains database/deployment hooks; compilation-only checks invoke Next directly. |

The working tree contains substantial existing uncommitted P1/P2/import/cost work. Preserve it. Historical local/service checks are not fresh hosted verification. The new owner request authorizes developing Knowledge Mirror earlier than the previous P8 personalization sequence; it does not authorize release, billing, collaboration, or abandoning assignment-first workflows.

## Phase 1 decision (foundation implemented; see validation in the plan)

Use relational concepts, aliases, relationship candidates, extraction runs, evidence and learning events in the existing database. Do not add a graph database, Python service, alternate identity store or infrastructure. Exact normalized concept names have stable student/course-scoped IDs. Alias collisions are uncertain identity, not permission to silently merge different concepts.

A manual authenticated extraction request selects an existing owned document ID. Resolve its current eligible page text on the server; bind the run to source hash, selected-passage manifest, pipeline version and configured provider/model. Persist a bounded job before event delivery; failed delivery remains queued for reconciliation. Worker leases fence concurrent/stale attempts; retries are finite. No page load starts generation. Automatic Canvas import hooks belong to Phase 2.

Provider output is untrusted. Require strict runtime validation, bounded counts/strings, supported relation types, valid endpoints and exact supporting quotations in identified source passages. Require concept names or aliases to occur in their supporting quotations. Validate relation quotations against both endpoints. Label all extracted semantic relationships unreviewed; an exact quote does not prove a prerequisite assertion. Model confidence is a self-report, not calibrated probability. No output creates understanding/mastery evidence.

Provider inputs contain bounded evidence and no tokens, student records, other chats or protected application settings. Reuse `generateAIResponse` and its schema option. Missing provider configuration returns explicit unavailability; do not substitute fabricated rule-based concepts. Local provider use must be explicitly configured. Shared text-attempt limits and existing cost reservations also cover extraction, including failures.

Graph reads require an owned, visible course and filter every evidence item through current source ownership, version, access and quotation availability. Orphan concepts/edges are hidden. Return a bounded graph with truncation metadata and internal authorized source links; no signed URLs. These reads never call providers. Export includes owned records; user/course/source deletion cascades through runs/evidence/events. Retraction of a source can remove its private evidence: immutable means no ordinary event rewriting, not exemption from deletion/privacy obligations.

## Evolution and later integrations

Learning status is a replaceable pure projection over immutable timestamped evidence. Material availability is not student exposure. Questions, explanations, practice, verified correct/incorrect assessments and explicit student feedback remain distinct kinds. Only verified assessments can establish `demonstrated`; asking more questions is not a weakness or mastery score. Phase 1 creates material-availability events only; no API accepts client assertions of assessment correctness. Corrections/retractions should be appended with origin and supersession references in the later tracking phase.

Phase 3 must add stable message/attempt identity before using the current JSON conversation array for events. Preserve role attribution; assistant text is not student knowledge. Optional graph context can guide diagnostic questions but factual tutoring still requires authorized course passages/citations. Phase 5 recommendations must expose evidence and uncertainty and may use only reviewed prerequisite relations. No grade/task/time counter becomes mastery.

Phase 4 will select a maintained React/Next-compatible graph renderer after checking current releases and licenses, with lazy loading and an equally capable accessible list view. Do not install visualization dependencies for the backend foundation. Synthetic fixture data stays labeled and out of real accounts. Phase 6 may evaluate tracing models, temporal graph reasoning and isolated scalable workers; Kubernetes and group sharing are not initial dependencies.

## Inspiration and tradeoffs

Reviewed the public entrypoints of [book-to-skill](https://github.com/virgiliojr94/book-to-skill) (document-to-reference tooling) and [buzz](https://github.com/block/buzz) (communication platform). They are background references, not dependencies or evidence of learning-model correctness. No code is imported. Source-linked extraction and attribution are useful design themes; the prototype/research history supplied by the owner is not verified production evidence from those repositories.

Relational provenance favors auditability and privacy over sophisticated graph traversal. Exact normalization is conservative and can miss synonyms; uncertain aliases should be reviewed instead of aggressively merged. Bounded extraction can miss concepts outside the sampled passages; responses must disclose coverage. Hosted worker delivery, real-course extraction precision and later visualization quality require separate gates.

## Phase 3 saved-interaction projection

Study Buddy saves server-authored stable message identities, timestamps, follow-up parent IDs and selected source versions in its canonical assignment conversation. A nonfatal post-save hook projects explicit student concept mentions into unverified source-backed events. The saved revision is a durable retry source, with a transactional tracking checkpoint and deterministic event IDs. Existing signed five-minute reconciliation processes up to 20 pending conversations, with no paid generation. Assistant text, source availability and repeated questions never establish mastery or weakness. Legacy messages without timestamps are not backfilled as activity; evidence extracted later does not retroactively establish exposure. Explicit views, practice, corrections and verified assessment producers remain unimplemented.

## Phase 4 course explorer

`/knowledge-mirror` is authenticated and gated by both Knowledge Mirror and Study Buddy availability. It composes the existing course list and current authorized graph projection. The default HTML list and optional native SVG diagram share 40-node pagination and an evidence/history inspector; there is no AI fan-out on page load. The diagram uses deterministic placement and stays bounded rather than introducing an external graph engine.

`GET /api/knowledge-mirror/handoff` resolves assignment/concept IDs into an authorized draft and current source suggestions. The existing assignment study workspace displays the handoff and requires explicit choices to fill a question or add a source; saved scope is preserved and submission remains an explicit Study Buddy action. No graph-generated prerequisite claim enters the tutor prompt. Course changes clear inspector state; graph refresh clears stale projections; source/handoff endpoints revalidate access and versions independently.

## Phase 5 evidence-backed review

Explicit difficulty reports and clear actions append unverified source-bound learning events through an authenticated, same-origin, idempotent and separately rate-limited endpoint. Server transactions serialize timestamps per concept. They do not establish mastery, replace assessments or delete prior history. The progress projection is `evidence-v2`.

Assignment review reads canonical assignment status/deadlines, current source-backed graph events and existing instructor source links. A bounded pure policy requires meaningful negative evidence plus explicit assignment association; questions alone do not qualify. Every suggestion contains its reason, signal provenance and current source/page evidence. Workspace suggestions reuse the existing explicit concept handoff and tolerate read failures without blocking chat. All semantic edges remain unreviewed and are excluded from recommendation policy. No AI call, embedding, additional academic database or prerequisite inference is introduced.

## Phase 6 local evaluation boundary

The offline extraction evaluator is a development tool, not an application route or student-facing recommendation producer. It reads bounded local JSON, validates supplied source manifests/gold labels and scores supplied outputs through the production extraction validator. It never fetches account data, loads credentials or calls a provider. Reports separate semantic correctness, source/page attribution, identity errors, abstention and complete-attempt accounting, with unknown values preserved. Private input text and raw predictions are omitted from report bodies; derived reports remain private artifacts. See [evaluation protocol](KNOWLEDGE_MIRROR_EVALUATION.md). Temporal tracing, retrieval experiments, real-course quality, infrastructure throughput and independent privacy review remain open; no additional scaled service is deployed.

## Phase 8 extraction recovery

A read-only bounded status projection resolves up to ten owned current source manifests, separates stale history from current extraction, checks evidence artifact availability and reports expired leases/remaining attempts. Assignment Sources exposes explicit queue requests and eligible retries while GET/polling remains non-generating. Manual queue preflight checks provider, worker and operating-cost configuration; the existing worker retains atomic usage admission and the three-attempt ceiling. Status reads do not mutate/recover leases or grant a fresh attempt budget. Source changes and batch failures clear the prior UI projection; saved source selections are preserved.

## Phase 9 extended source coverage

Explicit v2 window requests coexist with unchanged v1 course automation. The same signed worker processes both by resolving its stored pipeline/window manifest, with no client-generated extraction facts. Coverage GET plans bounded current windows without queueing. A document/window-manifest token makes delayed completed requests reusable and rejects stale source/provider settings; it cannot advance or skip windows silently. Each window consumes existing shared usage/cost admission and has a finite independent three-attempt ceiling. Graph output remains bounded and source-checked, so processed text does not imply every concept is displayed or understood.

The assignment Sources inspector discloses one-window-at-a-time requests and first-window reprocessing. Complete coverage means only all eligible stored text within the explicit bounds; source images, omitted/overlong chunks, larger documents and unreviewed semantic accuracy remain separate limitations. No new service, automatic paid scope expansion or hosted enablement is introduced.

Phase 10 adds explicit relationship feedback in the inspector through the gated, origin-checked `/api/knowledge-mirror/relationship-feedback` POST. The server resolves submitted evidence against the current owned graph and applies the existing knowledge mutation budget. Writes recheck source access and version, and serialize per relationship on MySQL. Reporting incurs no provider call. The bounded graph projection includes feedback history for account export. Feedback does not feed progress or prerequisite personalization.

Phase 11 adds a shared pure client/server correction-preview policy. The existing feedback POST accepts a finite proposal action, resolves the current relation and evidence on the server, and runs structural checks before the existing append-only writer. No client-supplied endpoint IDs, arbitrary relationship types, assessment assertions, or graph mutations are accepted. Visible prerequisite-cycle checks include inverse `depends_on`; partial graphs reject proposals while retaining ordinary reports. Structural validation does not establish source support or authorize prerequisite personalization.
