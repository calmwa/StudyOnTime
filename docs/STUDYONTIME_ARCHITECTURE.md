# StudyOnTime implementation architecture

Updated November 29, 2026 for the public review source. This describes local implementation and trust boundaries; [current progress](DEVELOPMENT_PROGRESS.md) separates software checks from hosted, human and educational acceptance. Earlier detailed notes remain in the [architecture snapshot](archive/2026-11/STUDYONTIME_ARCHITECTURE-20261129.md).

## Stack and deployment

One Next.js App Router application uses React/TypeScript and Tailwind. The review candidate pins Next/eslint-config-next 16.4.5, React ^18.3.1 and Node >=22.13 <23; verification uses Node 22.23.2/npm 10.9.8. [Dependency maintenance and remaining advisories](review/DEPENDENCY-REVIEW-20261129.md).

`app/` contains pages and authenticated routes, `components/` the interface, and `lib/` domain/services. Prisma/MySQL stores hosted records; `better-sqlite3` supports isolated local development. Private S3-compatible storage holds originals. Inngest provides background preparation/extraction/indexing; owned leased jobs support Canvas sync. Optional embeddings/vector retrieval augment the existing retrieval path. The course concept graph uses relational records.

[CI](../.github/workflows/checks.yml) separates code/SQLite, direct compilation, disposable MySQL and browsers; all four jobs have commit-specific GitHub evidence. Isolated checks copy bounded source/dependencies, clear inherited service settings and retain private failure logs. [CI isolation](engineering/CI-ISOLATION-AND-TIMING.md).

The public repository and live deployment are separate. Read-only November 29 inspection found no Vercel project connected to `calmwa/StudyOnTime` in the checked team. The live project tracks `calmwa/canvas-update`, branch `main`; staging has no Git link. [Deployment boundaries](operations/DEPLOYMENT.md#repository-publication-and-live-deployment).

`npm run build` invokes hosted-configuration and database hooks before Prisma/Next. Review compilation uses `npm run check:ci:build` with isolated dummy/local settings. Publishing migration files does not apply them to hosted databases.

## Canonical academic foundation

An authenticated `User` owns `Course` records and their assignments, categories, tasks, conversations, checklists and study sessions. Settings hold the encrypted Canvas connection and selected-course choices. Announcements and notifications support tracking independently of tutoring. Task completion, time spent, simulated grades and Canvas submission/grade state remain distinct facts.

[Canvas ingestion](../lib/canvas.ts) validates hosts, rejects redirects and bounds pagination/time. The [sync route](../app/api/canvas/sync/route.ts) preserves owned scope, prior data on failures and partial HTTP 207 outcomes. Snapshot/connection provenance and current source checks prevent stale or changed-connection writes.

[Academic evidence](../lib/academic-evidence.ts) deliberately refreshes only the current student's opened assignment through a bounded request. It validates ownership, successful course-snapshot provenance and connection identity, then stores a bounded whitelist of grade/comments/rubric observations. It does not ingest answer bodies, answer keys or attachments, or alter Canvas read state. Removal and separate default-off tutor consent are explicit. This is locally tested behavior, not proof of institution availability.

## Materials, preparation and retrieval

Opt-in imports and material records track source preparation. Documents retain metadata, hash/version and private-object references; derived chunks/index state are separate from originals. Workers prepare extraction and optional embeddings, and reconcile interrupted/stale work through current-state checks.

[Retrieval](../lib/study-retrieval.ts) applies owned course/source scope and current versions. PDF references identify original physical pages. An explicitly empty selection remains empty. Source withdrawal or replacement invalidates stale derived context and in-flight generation. Extraction is not evidence of student understanding.

## AI and Study Buddy

[Public topic research](../lib/study-research.ts) can support general explanations, with class material supplementary for teaching and authoritative for instructor requirements. Web, class/PDF and assignment references have distinct provenance. The student chooses concise help or a detailed lesson; original content remains useful when AI is unavailable.

[Shared learning context](../lib/student-learning-context.ts) deterministically selects bounded current evidence from owned records. The [private renderer](../lib/student-learning-prompt.ts) sends a semantic whitelist only at persistent final synthesis. The injected learner projection is excluded from public search/topic planning. Current choices, consent, source versions and evidence revisions are checked again before persistence; stale held generations are rejected without inventing usage outcomes.

Code enforces identity, permissions, budgets, currentness and persistence. AI can explain and propose teaching; it cannot approve assessment items, alter official grades, establish mastery or write planner tasks without the existing confirmation. M3 teaching actions/hypotheses and M4 personalization remain planned. [Tutoring design](AI_TUTORING_DESIGN.md).

## Knowledge Mirror and practice

Concept/source links, reviewed assessment items, immutable scored attempts and provisional per-concept profiles reuse the existing relational foundation. Scoring and eligibility are deterministic, with accepted source/version bindings. Self-study generation and lesson checks are separate from reviewed scored practice.

Practice-work revisions record retrospective steps, explicit help reports and eligible earlier same-course attempts without rewriting scores. Corrections create replacement scored attempts; supersession/removal controls survive purging to prevent replay. Current history/profile/context excludes controlled originals; a separate source-authorized bounded archive supports inspection/removal/export. MySQL serializes owned writers; SQLite uses immediate transactions. [M2 lifecycle contract](review/M2-ENGINEERING-CLOSEOUT.md).

No grade, question, study time, model confidence or single wrong answer establishes a misconception or mastery. Independent/delayed assessment and educational review remain requirements, not results.

## Identity, lifecycle and operations

Server-derived identity, ownership, course isolation, origin checks and source access checks govern private routes. Account export/deletion, cascading records and worker/generation fences are covered by controlled lifecycle fixtures. Private originals, SQL, vectors, providers and backups have different lifecycles; SQL cascade/restore checks do not prove provider or identity erasure. [Lifecycle evidence](operations/ACCOUNT-LIFECYCLE-EVIDENCE.md).

M2 adds explicit academic-evidence consent and practice supersession/removal controls through additive ordered MySQL migrations and corresponding SQLite support. Exact schema, retention semantics, source fences and remaining policy decisions belong to the [evidence contract](features/learning-evidence/STUDENT_LEARNING_EVIDENCE_CONTRACT.md) and [closeout](review/M2-ENGINEERING-CLOSEOUT.md).

## Explicit preferences and developer guidance

Owned study preferences provide bounded defaults with current-request precedence and private final-synthesis composition. Reset, export/deletion and held-revision conflicts preserve explicit choices. Installed developer skills/browser tools are optional engineering guidance, separate from the student's runtime. [Preferences and tooling record](engineering/DEVELOPER-TOOLS-AND-STUDY-PREFERENCES.md).

## Student memory controls

An inspectable task-relevant preview exposes current support/provenance, an explicit course goal and reversible concept exclusions. Optional work/help and opened-assignment academic evidence have independent default-off choices. Exclusions filter private teaching context while preserving canonical scores, instructor facts and selected sources. Compare-and-swap, reset and revalidation protect concurrent/held edits. [Memory controls](features/learning-evidence/STUDENT-MEMORY-CONTROLS.md).
