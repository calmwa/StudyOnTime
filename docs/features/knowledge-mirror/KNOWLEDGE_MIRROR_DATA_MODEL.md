# Knowledge Mirror data model

October 21, 2026. Implemented Phase 1 foundation contract; implementation status and validation are recorded in the implementation plan. Reuse existing User, Course, Document, DocumentChunk, StudyConversation, Assignment and StudyUsage identities.

## Foundation entities

| Entity | Identity / constraints | Role |
| --- | --- | --- |
| KnowledgeConcept | Stable SHA-256 of tenant/course/normalized canonical name; unique owner/course/name key | Course-scoped concept name; no mastery field. |
| KnowledgeAlias | Stable owner/course/normalized alias key, assigned to one concept | Exact normalized aliases; ambiguous collisions reject the extraction instead of silently merging identities. |
| KnowledgeRelation | Stable owner/course/from/to/type; owned endpoint foreign keys | Directed typed candidate: prerequisite_of, part_of, related_to, applied_in, depends_on. `related_to` endpoints use canonical ordering to deduplicate a symmetric relation. All Phase 1 candidates remain unreviewed. |
| KnowledgeExtractionRun | Deterministic source-version/manifest/pipeline/provider/model key; user/course/document foreign keys | Durable queued/running/succeeded/failed work; attempt count, expected result count, lease token/deadline and sanitized failure code. No full provider response stored. |
| KnowledgeEvidence | Stable run/subject key; concept or relation FK; run FK; chunk FK | Exact supporting quotation, original page, model-reported confidence. Source/version attribution is inherited from the run. |
| KnowledgeLearningEvent | Stable run/concept/kind key; concept/run/evidence FKs | Immutable source-backed event time and kind; Phase 1 writes `material_available` only. |

Every table is tenant and course scoped. API and worker ownership checks supplement foreign keys: independent foreign keys alone do not prove same-owner/same-course membership. SQL writes are parameterized through the existing Prisma transaction adapter and equivalent SQLite transactions. IDs are deterministic; unique constraints and fenced transactional publication prevent duplicate graphs/events under replay or concurrent delivery.

Normalization uses Unicode NFKC, trimmed/collapsed whitespace and locale-independent lowercasing. Preserve mathematical punctuation: `C`, `C++`, and `C#` are not interchangeable. Do not infer synonym/prerequisite equivalence from vector similarity. Canonical names/aliases are bounded, and aliases conflicting with another canonical identity reject the result. Extraction pipeline version changes produce new runs/evidence without rewriting historical events.

## Source and lifecycle model

A run references one actual Document and its file hash plus digest of bounded selected chunks. Evidence references an actual DocumentChunk and page. Quoted source text is the minimum retained evidence, not a duplicate textbook. Successful publication rechecks current source/hash/passage text and lease ownership inside the graph transaction. Deleted or revoked evidence cannot remain visible through a concept/edge/history cache.

User/course/document deletion cascades to runs, evidence and learning events. Chunk deletion cascades to its evidence and dependent events. Concepts and relation identities can survive a source deletion but are omitted from graph responses without eligible supporting evidence. Account export contains only the authenticated owner's records and must filter private evidence with the same source rules as graph reads.

No cross-student/global concept catalog or shared graph is introduced. A future collaboration model needs explicit membership/consent and separate shared publication records, not a relaxed tenant filter.

## Projections and future extensions

StudentConceptProgress is initially a pure, versioned projection rather than another mutable table. Return status plus reasons and supporting event IDs. A future cache must key by model version and evidence revision and be disposable/rebuildable. No arbitrary mastery percentage is stored.

Graph version/history initially derives from source-bound extraction versions and immutable events. Later add source types for user notes, student messages, practice attempts, explicit self-feedback and documented prerequisites with real stable IDs and source-specific authorization. Do not attach events to unstable conversation-array indices or let client IDs establish ownership/assessment correctness.

Recommended later fields include event `supersedesId`, reviewer/verification origin on assessments and prerequisite assertions, and explicit contradiction/retraction records. Do not infer a contradiction from two semantically similar sentences. Keep self-report, scored practice, instructor assessment and model proposals separate.

## Phase 2 automation consent

`KnowledgeAutomation` (`knowledge_automation`) stores one owned course preference: connected-school domain, enabled state, monotonically increasing consent revision, bounded-scan cursor and scan timestamp. Account/course deletion cascades. Extraction runs have nullable `automatic_revision` and `automatic_domain`; null identifies manual requests. Automatic publication requires the exact current enabled revision and school connection. Disabling automation retains previously published evidence; existing source-access revocation still applies independently.

## Phase 3 interaction provenance

Study conversation message JSON now carries optional `id`, `createdAt`, `replyToId` and server-authored interaction metadata (action plus selected source IDs/hashes). Legacy IDs are deterministic; legacy timestamps are absent. Source selection and note saving retain message identities. `knowledge_tracked_revision` checkpoints projection of saved conversation revisions.

Learning events optionally reference `conversation_id` (cascade on deletion), `message_id` and `origin_kind` (`study_question`, `study_explain`, `study_example`). Existing material-availability events leave these null. Event identity hashes conversation/message/concept/kind, independent of retry count. New tracking events are unverified, source-backed and append-only; no endpoint accepts client correctness or mastery. Checkpoint and event inserts share one transaction. Evidence/account/course deletion retains the existing cascade semantics. Corrections and assessed practice attempts have no producer yet.

## Phase 5 self-report events

No new table is required. Existing learning events append `self_report_struggling` or `self_report_resolved`, with `origin_kind=self_report`, null conversation/message IDs, current concept/run/evidence ownership and `verified=false`. The event ID hashes actor plus client UUID retry identity; reusing it for another action/concept conflicts. Timestamps are server-assigned and serialized per concept. Source/account/course deletion retains existing cascade behavior. Clearing appends history rather than deleting or modifying earlier events, and cannot clear incorrect verified assessment evidence.

Review suggestions are bounded read-time projections, not copied academic facts. They reference the source event and current evidence. The self-report clear changes progress projection version to `evidence-v2`; status still requires the existing assessment standard for demonstrated understanding. No assessment or human prerequisite-review producer is added.

## Phase 9 text-window manifests

`KnowledgeExtractionRun.windowIndex` (`window_index`, nullable integer) distinguishes legacy v1 (`null`) from explicit v2 windows (0–31). A v2 manifest hashes its index and ordered current chunk IDs/pages/text; the run identity additionally includes the distinct pipeline, source hash and provider/model. Each window has its own existing finite attempt/lease/result artifacts; no parent job automatically creates subsequent windows or resets failed ones. All existing run/evidence/event FKs and deletion cascades apply.

Coverage is a bounded read-time projection over current manifests and retained artifacts. A server-derived token identifies a specific source/window/provider manifest; it is a concurrency/replay selector, not an authorization credential. Every request still authenticates ownership and source permission. Tokens do not carry source text or provider keys. Completed-token replay returns that run, while source/settings changes invalidate the token. At most 32 windows, eight chunks and 1,800 characters/chunk are available; extra chunks/characters or bounded-history overflow prevent a full stored-text coverage claim. Publication retains exact page/chunk/version checks, including byte-sensitive MySQL prefix comparisons.

## Relationship feedback

`knowledge_relation_feedback` stores actor/course/relationship/evidence IDs, a bounded reason (`direction`, `type`, `unsupported`, `clear`), and an ordered timestamp. Reports are append-only; deterministic actor/request IDs support retries. Foreign keys cascade account, course, relationship, and evidence deletion. Graph reads/export include only feedback attached to currently accessible evidence and visible edges, bounded to 600 records with truncation reported. Source withdrawal hides its feedback. Clearing is a student action, never verification of an edge or evidence of understanding.

Phase 11 reuses `knowledge_relation_feedback.kind` for bounded `propose_reverse` and `propose_<supported relation type>` actions. The evidence and relation identify the original candidate; reversing/type substitution is deterministic and never updates the canonical relation. The same actor-scoped retry identity cannot be reused for another proposal. Proposal history remains available through the bounded current-source graph/export projection; `clear` withdraws the student's current concern without erasing records or certifying the relation.

## Reviewed practice persistence (Phase 13)

`knowledge_practice_rubrics` binds an immutable server definition and its item/rubric versions to an owner, course, assignment and one concept-evidence record. Only server-provisioned reviewed definitions are eligible; no student request can create/review an answer key. `knowledge_practice_attempts` retains submitted responses, provisional scored results, canonical fingerprint and timestamp under a stable actor/request identity. Foreign keys cascade account/course/assignment/evidence/rubric lifecycle deletion. Current-source history and export omit withdrawn/inaccessible/changed definitions and never expose rubric keys. A per-rubric lock plus global attempt primary key resolves concurrent same-ID submissions, including competing rubric keys. Attempts do not enter learning-event or mastery projections.
