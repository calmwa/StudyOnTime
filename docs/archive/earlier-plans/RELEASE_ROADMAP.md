Current verified changes and remaining release blockers: ISSUE_LOG.md (private operational note; excluded from this review). Required account setup: EXTERNAL_ACTIONS.md (private operational note; excluded from this review).

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

September 10: five real Canvas courses and grade totals verified; points-based grades, excused work, what-if failures, announcement errors and real-data layout issues fixed. The original heatmap remains; its assignment list scrolls horizontally. Details and next priorities: LIVE_DATA_REVIEW.md (private operational note; excluded from this review).

# Release roadmap

Current platform sequence: [milestones P0–P8](PLATFORM-MILESTONES.md). The [platform structure decision](../../product/PLATFORM-STRUCTURE-DECISION.md) records the assignment-tracking and Study Buddy services sharing one academic foundation. Use the milestone baseline and latest check log for current evidence; older status notes below remain historical. Production release approval remains separate from planning.

Study Buddy implementation sequence: [milestones, dependencies, and acceptance checks](../../features/study-buddy/STUDY-BUDDY-IMPLEMENTATION-PLAN.md).

Study Buddy product direction and workflow priorities: [approved assignment-first plan](../../product/STUDY-BUDDY-PRODUCT-DIRECTION.md). Use this as the reference for future Study Buddy work; implementation and release status remain separate.

Academic Copilot helps students turn Canvas assignments and course material into a realistic study routine. The next release should prove that daily workflow before adding more services or opening registration widely.

## Current local milestone

- Section navigation works with hover, clicks, keyboard activation, and mobile layouts.
- Tasks and focus sessions persist; failed task saves remain visible and retryable.
- Local uploads retain originals; citations, quizzes, and offline fallbacks work without a hosted AI provider.
- Local browser tests run with isolated configuration and data. Hosted settings remain separate.
- Clerk account controls and step-by-step external setup instructions are available.

## Before an invited pilot

1. Run the opt-in MySQL workflow tests against a dedicated test database. Check schema migrations and restore behavior there.
2. Test Clerk development login and logout with two users, then repeat tenant isolation through the browser. Verify real Canvas sync and private storage with disposable accounts.
3. Finish API usage limits and AI usage accounting before exposing paid model endpoints to open registration. Specify upload, request, and per-user storage quotas; apply shared enforcement across server instances.
4. Add bounded pagination/search to large course, task, document, and retrieval reads. Current lexical retrieval loads up to 10,000 chunks into the application process.
5. Measure sync duration for several real courses. The current worker processes one queued job per invocation; enable a scheduler only with enough capacity and visibility into queue depth, stale leases, and failures.
6. Add service health/error monitoring without recording tokens, document text, or signed URLs. Verify backup retention, restore, and deletion reconciliation.
7. Complete accessibility checks for all modals (focus management and keyboard dismissal), fix remaining React lint warnings, and exercise slow/offline connections and long course titles on phones.

## Before broad public launch

- Replace manual Canvas token entry with an approved OAuth flow where institutions support it; retain a clear compatibility path for supported schools.
- Verify production Clerk/domain settings, MySQL TLS and connection capacity, private object storage, migrations, and a rollback procedure in staging.
- Make account lifecycle behavior explicit: application-data deletion currently leaves the Clerk identity; provider-side account deletion has no application cleanup webhook yet.
- Review subscription/entitlement behavior only when a pricing model is decided. Existing billing tables do not represent a working payment system.
- Run load tests against agreed user/concurrency targets and define operating costs, support, and incident ownership before removing pilot limits.

## Product ideas after the core workflow is proven

| Idea | Student benefit | Dependency |
| --- | --- | --- |
| Weekly study review | Compare planned and logged effort and choose next week's priorities | Reliable task history and date handling |
| Exam preparation view | Group relevant notes, deadlines, and practice questions by upcoming exam | Explicit exam-to-material links |
| Calendar export | Put study blocks alongside existing commitments | Stable task identifiers and timezone handling |
| Optional semantic retrieval | Find relevant passages even when question wording differs | Evaluation dataset, background indexing, and measured retrieval benefit |
| Assistant task actions | Turn a study conversation into a proposed schedule | Validated tools, preview/confirmation, and the same tenant checks as manual actions |

These are planned items, not claims of implemented behavior. Lexical retrieval and deterministic scheduling remain useful defaults while the product is tested locally.
