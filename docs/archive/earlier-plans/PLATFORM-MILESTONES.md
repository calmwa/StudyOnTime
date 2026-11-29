# Academic Copilot platform milestones

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

Created October 9, 2026. This P0–P8 platform delivery plan retains its historical numbering and acceptance gates. The owner's current M1–M6 roadmap, updated November 19 with all eight AI workflows, is in [the master milestone planner](../../STUDYONTIME_MASTER_PLAN.md), with [actionable tickets](../../DEVELOPMENT_BACKLOG.md) and [simple completed/demo/product status](../../product/DEMO-AND-PRODUCT-STATUS.md). The older baseline below is dated evidence, not current implementation status. Neither plan authorizes deployment, production enablement or paid access.

Read with [the platform structure decision](../../product/PLATFORM-STRUCTURE-DECISION.md), [approved Study Buddy direction](../../product/STUDY-BUDDY-PRODUCT-DIRECTION.md), and [recorded implementation evidence](../2026-11/STUDY-BUDDY-LOCAL-CHECKS.md).

## Product outcome

One connection to a student's courses supports two experiences:

- **Keep Up:** know what is due, understand grades and workload, plan realistic study time, and track completion.
- **Study Buddy:** open a prepared assignment or course study session with relevant material, useful starting actions, source-grounded help, and saved progress.

These names describe product areas, not separate applications or finalized branding. Students should not reconnect Canvas, re-enter assignment instructions, create a second planner, or repeatedly upload material already accessible through their enabled course imports. Automatic preparation must remain visible, editable, permission-aware, and bounded in cost.

## Current baseline

Repository review and existing check log, October 9. Historical service checks are not fresh checks of those services.

| Capability | Current evidence | Remaining limitation |
| --- | --- | --- |
| Keep Up | Canvas sync, assignment/grade views, task scheduling, completion, focus sessions and announcement workflows exist; five real courses were previously checked | Broad-release operational and grading edge cases remain; protect these workflows during Study Buddy changes |
| Assignment study workspace | Local instructions, saved chat, editable sources, exact PDF-page viewer and saved notes | One conversation per assignment; no course-only persistent study workspace |
| Prepared starting point | Local instruction extract, eligible suggested source defaults and three one-click questions | Source suggestions use lexical assignment matching; no durable assignment/module-to-material map |
| Study recommendations | Local dashboard ranks deadlines, today's linked tasks and recorded activity; direct workspace links | Client computation over dashboard data; no course-sequence or topic-understanding signals |
| Material preparation | Opt-in import, source lifecycle, local worker and indexing/retry controls implemented | Current import preview is text PDFs up to 4 MB; hosted pipeline and real-school file behavior require validation |
| Retrieval and tutoring | Lexical/semantic paths and quotation validation implemented; synthetic retrieval diagnostic previously passed 39/40 answerable top-three cases and 10/10 unrelated cases | Live tutoring follow-ups, quotations and arithmetic failed; synthetic retrieval counts do not establish tutoring quality |
| Cost controls | Persistent usage, admissions, recovery and monetary reservations implemented with SQLite/disposable MySQL checks | Controls track internal expense; billing, refunds and commercial entitlements are not implemented |
| Staging | September 30 log records 14 applied migrations and staging database/storage smoke checks | Preview deployment, browser sign-in and hosted worker registration/execution remain unverified in that record |

Do not label any whole milestone complete solely because part of its implementation exists. Record closure against the gates below.

## Milestone sequence

Use **P0–P8** for this platform plan. The existing Study Buddy plan's **0–5** numbers remain intact for historical traceability.

| ID | Student-visible result | Starting status | Dependency | Earlier Study Buddy milestone |
| --- | --- | --- | --- | --- |
| P0 | Existing tracking remains dependable while the platform evolves | Baseline exists; evidence consolidation pending | None | 0 and cross-cutting regressions |
| P1 | Both experiences use the same current course and assignment facts | First shared context/status slice locally verified October 19; broader consumers/freshness gates pending | P0 | 1 and data contracts |
| P2 | Assignments know which course materials belong with them | Explicit assignment-file associations locally verified October 19; module/page associations and broader gates pending | P1 | 2 |
| P3 | Accessible material is prepared automatically before a session | Local PDF path exists; hosted proof pending | P1; P2 for linked discovery | 2 |
| P4 | Student opens the right prepared study session in one action | Local starting brief/recommendations exist; integration pending | P1–P3 | 1 and 3 |
| P5 | Help is useful, cited and reliable on real coursework | Implementation exists; quality gate failing | P2–P4 | 3 |
| P6 | Study steps become reviewed, durable progress in Keep Up | Notes/tasks exist separately; checklist handoff pending | P4; P5 for generated plans | 4 |
| P7 | A restricted pilot proves convenience, reliability and costs | Pending; staging partially ready | P0–P6 | Invited portion of 5 |
| P8 | Learning personalization and paid access expand from evidence | Deferred | P7 plus independent gates | Commercial portion of 5 and later personalization |

P3 hosting preparation can proceed while P2 relationship work is underway. P5's fixed evaluation dataset should be assembled during P0 and expanded during P2, not postponed until all features are built. This allows independent work without treating dependent release gates as optional.

## P0 — Freeze the baseline and define measurable convenience

**Outcome:** new Study Buddy work does not destabilize assignment tracking, and improvements can be measured against a real student workflow.

Deliverables:

- Record the current Keep Up and Study Buddy behaviors, feature switches, preview bounds and unresolved failures in one milestone evidence entry.
- Create a reviewable checkpoint of existing changes without including private environment files or course content. Separate later slices so regressions and rollback are traceable.
- Select two authorized courses with assignments, text PDFs, a revised source, inaccessible material, missing instructions and quantitative examples. Keep private evaluation content outside Git.
- Capture the manual baseline: opening an assignment, finding material, locating an explanation, opening a citation and resuming later. Record clicks, uploads, context re-entry and elapsed time separately.
- Preserve regression coverage for Canvas setup/sync, task persistence, grades, completion, AI-summary original-content fallbacks and the Study Buddy release-off state.

**Acceptance:** the baseline and fixed fixtures are documented; existing failures are named; changed paths have repeatable checks; no core workflow depends on Study Buddy availability.

**Scope boundary:** no rewrite, new hosted service or new billing work. This document itself does not create a checkpoint commit.

## P1 — Establish shared academic context

**Outcome:** course identity, assignment instructions, deadlines and progress agree wherever students see them.

Reuse `Course`, `Assignment`, `AssignmentCategory`, `StudyTask`, `Announcement`, user settings and existing authorization. Introduce a server-side context composition layer over canonical records, rather than another academic database or calls from one API route to another.

Deliverables:

- Define compact course and assignment context projections with provenance, last successful sync, current assignment status, deadline, visible instructions, linked activity and available material state.
- Extract reusable eligibility/status rules for recommendations, scheduler and assignment views. Cover submitted, graded, excused and locally completed work; keep grade inclusion separate from study eligibility.
- Distinguish planned effort, logged effort, task completion, local assignment completion and Canvas submission. They must never collapse into one progress percentage.
- Define context revision/freshness handling for changed instructions, deadlines, school connection, course visibility and source access. A hidden course is absent from general recommendations; explicit workspace access policy must be specified and consistently enforced.
- Keep UI transport types separate from canonical context types. Resolve ownership and factual context on the server before model calls or planner writes.
- Bound new context reads and avoid copying all course tasks/chunks into every response. Existing broad dashboard reads require incremental improvement, not an unrelated rewrite.

**Acceptance:** identical fixtures produce consistent status across both experiences; two-account tests reject cross-user context; changed assignments refresh without losing safe saved work; missing or stale values stay visibly unknown; equivalent MySQL and isolated SQLite behavior is verified for changes.

**First slice:** shared assignment status/eligibility and a compact context builder used by the study workspace. Expand consumers only after its contract is proven.

**October 19 evidence:** the first slice is locally verified with SQLite, disposable MySQL, workspace/recommendation browser flows and release-off fallbacks; see the dated entry in [the check log](../2026-11/STUDY-BUDDY-LOCAL-CHECKS.md). Explicit owned access to hidden-course assignments is allowed for review, while general recommendations omit hidden courses. P1 remains in progress: broader consumer adoption, connection/per-course freshness and historical answer invalidation are not closed. P0 checkpoint/real-course fixtures also remain open.

## P2 — Map coursework to its materials

**Outcome:** students no longer hunt through the full course library to decide what belongs with an assignment.

Deliverables:

- Preserve accessible file references from assignment instructions and authorized Canvas modules/pages where available. Module ingestion is new work; the current file-list import does not establish a course sequence.
- Add owned assignment-to-source associations with relationship origin, upstream reference, version/access eligibility, update timestamp and optional student correction.
- Prefer explicit instructor links, then module association, then evaluated semantic/lexical suggestions. Module order alone does not prove that an assignment requires a particular lecture.
- Keep module position, release dates and known completion signals separate. Do not infer "the class is on week 6" from the calendar or file name.
- Let students correct suggestions and preserve those choices; source scope changes remain visible. Never silently replace a saved selection.
- Reconcile links when instructions, modules or files change. Incomplete/denied listings do not establish deletion; inaccessible sources become ineligible immediately when known.

**Acceptance:** a linked lecture is found without uploading or manually searching; irrelevant and foreign-course material is excluded; conflicting relationships are explainable; changed/revoked files stop appearing; explicit links and inferred suggestions remain distinguishable in fixtures and UI.

**First slice and next coding priority:** extract validated Canvas file references from an owned assignment, persist associations, and rank those sources ahead of current lexical suggestions. Reuse existing file discovery and storage. Follow with module associations after that end-to-end path passes.

**October 19 evidence:** the explicit-link first slice is locally verified with equivalent SQLite/disposable MySQL sync, reconciliation, source-version/access, rollback and account-lifecycle fixtures, plus browser labels/saved-scope checks. Associations populate on successful assignment sync; workspace reads stay read-only. Only currently eligible imported PDFs become linked suggestions. See [the check log](../2026-11/STUDY-BUDDY-LOCAL-CHECKS.md) for bounds and validation. Module/page ingestion, relationship-level correction controls, evaluated inferred relationships and real-course acceptance remain open; P2 is in progress.

## P3 — Prove automatic background preparation

**Outcome:** enabled courses prepare accessible material without asking students to download and re-upload it.

Deliverables:

- Validate a restricted staging preview, real sign-in, owned source access and all expected Inngest functions/signatures/reconciliation schedules.
- Exercise discovery → download → extraction → page records → indexing → source viewer using an authorized real course. Collect run IDs/outcomes without credentials or private content in logs.
- Prove unchanged resync, updated file, revoked access, denied download, transient failure, retry, cancellation and interrupted execution. Validate MySQL/R2/index consistency and cleanup.
- Show usable states and extraction coverage. A downloaded file is not necessarily extracted, indexed, or usable for every type of question.
- Prioritize linked material for upcoming work within bounded course/job budgets. Opt-in, source permissions and operating caps still apply; opening the dashboard cannot launch unbounded imports.
- Establish measured size/page/concurrency limits. Keep the first pilot explicitly text-PDF based unless PPTX rendering or bounded OCR is separately implemented and validated.

**Acceptance:** real imported PDFs are usable in the hosted workspace; unchanged content does not duplicate processing or charges; failure recovery is finite; revoked material is excluded even during cleanup; measured preparation times and coverage are recorded.

**Scope boundary:** PPTX, large decks and image-heavy material remain visible unsupported states until their own extraction/viewer tests pass. Do not block a useful text-PDF pilot solely to support every format, or advertise formats that it does not support.

## P4 — Deliver the prepared study experience

**Outcome:** a student can choose a suggested session and begin useful work without reconstructing class context.

Deliverables:

- Retain two clear product destinations: Keep Up for tracking and planning, Study Buddy for studying. Link assignment cards, today's tasks and recommendations into the same contextual workspace.
- Use P1/P2 context to show why a session is recommended, its actual instructions, source readiness and a concise starting action.
- Extend the current deterministic brief and one-click questions with validated assignment/material associations. Avoid a paid generation simply to load the page.
- Preserve selected sources, conversation and current step on resume. Defaults apply only to genuinely new sessions; a saved empty selection remains intentional.
- Add a course-only review session that reuses the same material/context infrastructure. This requires a deliberate conversation-schema change because the current conversation requires an assignment.
- Offer useful empty states for disconnected Canvas, unsynced instructions, pending imports and unavailable sources. Use one clear next action and keep original assignment content accessible.
- Validate keyboard, mobile tabs, screen-reader labels, long titles and slow/offline behavior.

**Acceptance:** from a recommendation, one navigation action opens the correct assignment with its context and eligible sources; a starter question needs no typed prompt; refresh resumes saved scope; course changes never mix conversations; no mandatory new upload is required when imported material is ready.

Measure selection corrections, additional uploads and first useful cited response separately. The one-action navigation target is not a guarantee that every course has enough accessible evidence.

## P5 — Make tutoring dependable on real coursework

**Outcome:** the student receives help whose sources, requirements, explanations and calculations can be checked.

Deliverables:

- Evaluate a fixed, human-reviewed set of at least 50 questions across two courses: factual/source-location, multipart assignments, follow-ups/examples and missing/conflicting evidence. Preserve failures; do not select only successful retries.
- Check quotation fidelity, claim support, exact source version/page, follow-up scope, instruction fidelity and useful abstention independently.
- Implement a bounded verification path for quantitative examples and units, or explicitly constrain supported quantitative behavior until it is dependable. Exact quotation checks alone do not verify arithmetic.
- Acknowledge missing diagrams, equations or OCR coverage. Never fill inaccessible course evidence with plausible invented details.
- Keep short answers, source navigation, saved notes and existing follow-up actions. Fresh source access is checked before persisted/displayed outputs are reused.
- Record latency and cost, including failed/rejected attempts and unknown usage, rather than reporting successful generation only.

**Acceptance:** all displayed citation identifiers resolve correctly; no invented assignment requirements are accepted; curated missing-evidence cases abstain appropriately; quantitative cases pass reviewed calculation/unit checks. Use the earlier 90% useful, supported-answer target as a proposed pilot target, not permission to ship critical known failures in the remaining cases. Review every failure and narrow the supported scope when necessary.

**Current blocker:** the latest recorded live tutoring run failed. P5 remains open regardless of passing mocked regressions or retrieval benchmarks.

## P6 — Close the study-to-progress loop

**Outcome:** useful study work becomes a manageable plan and durable progress in the existing tracking service.

Deliverables:

- Add an editable assignment checklist that distinguishes instructor requirements from suggested review steps, with provenance and saved state.
- Use existing assignment-linked `StudyTask` records for scheduling and focus activity. Keep checklist steps distinct from dated study blocks; one step can have several sessions without duplicating the requirement.
- Show a plan preview with proposed dates, time estimates and capacity conflicts. Students approve before planner writes; changing a checklist does not silently reschedule their calendar.
- Validate ownership, dates and capacity deterministically. Use an idempotency key so retries cannot duplicate steps/tasks.
- Update recommendation activity after checklist/task changes. Keep local completion distinct from Canvas submission and keep completed study sessions distinct from demonstrated understanding.
- Preserve original notes/task flows and deletion/export behavior across both areas.

**Acceptance:** a reviewed study step saves once, appears in Keep Up under the correct assignment, survives refresh and can launch a focus session; task completion returns to Study Buddy consistently; repeated confirmation creates no duplicate plan; missing time/requirements are shown rather than guessed.

## P7 — Validate the whole platform in a restricted pilot

**Outcome:** real students complete the shared tracking/study journey with fewer setup steps and sustainable operating costs.

Deliverables:

- Close the hosted prerequisites and real-course lifecycle gates from P3, the tutoring gates from P5, and the progress handoff from P6.
- Run genuine two-user browser isolation, private source access, provider-outage and feature-off/fallback checks. Confirm tracking remains usable when Study Buddy is unavailable.
- Exercise database backups/restore, source/account deletion, worker failure monitoring, usage reconciliation and rollback. Keep telemetry free of document text and secrets.
- Define capped invite count, concurrency expectations, operator ownership and actual operating budgets before the pilot. Measure load against that chosen scope.
- Collect manual steps avoided, time to first useful explanation, repeat sessions, source corrections, citation usefulness and full variable cost per active student/session.
- Review accumulated evidence with the owner before any production re-enable. A staging switch or a passed build is not release approval.

**Acceptance:** the owner has reviewed a written pilot-readiness report, unresolved risks and supported formats; agreed checks pass; operational ownership and rollback exist. Pilot success requires observed convenience and repeat use, not feature count.

## P8 — Expand deliberately after evidence

Two independent proposals can proceed after P7; neither requires the other to be implemented first.

**Learning personalization:** reviewed practice, student topic feedback, weak-topic review, spaced practice and exam preparation. Store topic evidence separately from tasks/grades, allow correction, and evaluate recommendations before presenting mastery claims. Course sequence remains evidence-based.

**Commercial access:** pricing/allowance selection from measured usage; checkout; verified idempotent webhooks; server-enforced entitlements; explicit top-up purchases; payment-failure/cancellation behavior; saved-work retention/export policies. Keep internal reservations distinct from student billing and refunds. All prior price figures remain hypotheses.

**Acceptance:** each proposal has its own value, correctness, privacy, cost and operational evidence. No unlimited usage promise or surprise overage. Neither payment success nor a personalization demo substitutes for P5 tutoring quality.

## How to execute and record milestones

Each implementation slice must identify the student step it removes, records/services reused, additive contracts, acceptance fixtures and cost bounds. Implement the smallest complete flow, check the changed paths, and record evidence before expanding scope. Additive schema changes need equivalent local support and independently tested MySQL migration behavior; documentation does not authorize applying them to production.

Use this record for every sign-off:

| Field | Required entry |
| --- | --- |
| Milestone and slice | P-ID, concrete student outcome and removed manual step |
| State | Planned, in progress, locally verified, staging verified, pilot verified, or deferred |
| Changes | Canonical records reused; schema/API/service changes; reviewable commit or change reference |
| Evidence | Fixture set, commands, environment, run date and pass/failure results |
| Limits | Mocked versus live behavior; supported formats; unknown costs; unresolved failures |
| Release | Feature-switch state, deployment state and explicit owner approval if applicable |
| Next action | One implementable slice or specific external prerequisite |

Milestone completion requires all stated acceptance evidence. No percentage-complete estimate or delivery date is implied by this plan.

## November 12–13 implementation update

See the [dated completion-work assessment](../2026-11/REMAINING-APP-WORK-20261112.md) and latest [check log](../2026-11/STUDY-BUDDY-LOCAL-CHECKS.md), which supersede older implementation-absence notes above without closing whole milestones. Course-only saved study is implemented (P4); manual editable checklists and reviewed transactional planner handoff are implemented (P6). Bounded module/page co-occurrence mapping extends P2 with unconfirmed-context labels. P5 now has exact basic arithmetic and declared-calculation checks, recent-topic research reuse and a private fifty-case unreviewed two-course packet. P7 has operator-account aggregates and a synthetic backup/restore drill. Human tutoring/graph identity decisions, authoritative graph correction application, complete real-school lifecycle/worker proof, production account/deletion integration, provider backup policy and pilot sign-off remain open. No production release follows from this update.
