# CI isolation, coverage and showcase timing

> Current verification: all four jobs passed for the November 29 runtime snapshot in [Checks #6](https://github.com/calmwa/StudyOnTime/actions/runs/46293216440). The dated failure/timing record below retains its original scope; use [current progress](../DEVELOPMENT_PROGRESS.md) for present status.

November 18, 2026. SOT-M1-005; master M1 remains open. No hosted configuration, release flag, deployment, commit or push is authorized by this work.

## November 23 reliability follow-up

The [local closeout](../archive/2026-11/M1-RELIABILITY-CLOSEOUT-20261123.md) supersedes latest-status interpretations of the dated results below. `runStage` now checks actual monotonic elapsed time at child completion, preventing late successful exits from passing when the watchdog callback was delayed. It reports callback-fired and deadline-exceeded separately, elapsed/limit/overrun, maximum observed timer delay and **harness-process-only** CPU. Neither commands, environment values nor raw errors enter those phase diagnostics. Six new tests include the delayed-callback race, exact boundary, termination/error cleanup and an actual offline child. The existing isolation safeguards remain.

Four retained November 19 browser stalls align with recorded local Sleep→DarkWake interruptions and Playwright wall clocks: trace spans of 151.9/121.0/269.2/127.2 seconds align with OS intervals of 152/123/271/128 seconds. Exact-category parsing excludes `Wake Requests`; it is not a wake event. The protected report preserves only static timestamps/categories, not raw power logs or app/reason details. The older 86-second rehearsal remains unassigned. Do not describe these local interruptions as hosted tutor latency or an application performance improvement.

The new validation uses the same Node 22, test deadlines, one browser worker and zero retries. A temporary `caffeinate -i` assertion lasts only while each verification command runs; persistent power settings are unchanged, and it is not a guarantee against every forced sleep condition. Source-copy setup remains synchronous and outside phase deadlines. Use the maintained isolated runner rather than the old private `browser-slice.cjs` for acceptance. New MySQL acceptance still requires a responding local Docker daemon; no working account database is a substitute.

## Bounded implementation plan

- **Objective:** run intended auth/feature/database/release checks under controlled configurations, without account env files or deployment hooks; expose stage timings for the variable showcase runtime.
- **Confirmed gaps:** CI sets only the legacy MySQL flag while study/Canvas fixtures require different guarded modes. The authentication inventory returns 404 instead of expected 401 when Knowledge Mirror is disabled; explicit active flags make it pass. Browser feature/owner cases are skipped without active settings; release-off behavior requires a separate run. `npm run build` includes deployment-oriented hooks (currently gated to production), so compilation should use the direct installed CLI.
- **Files/reuse:** `.github/workflows/checks.yml`; new `scripts/check-ci.cjs`; existing disposable MySQL harness/legacy workflow fixture; package aliases; test-only showcase timing helper and both rehearsal fixtures; focused safety tests and progress/evaluation/decision/check-log records. Reuse current local browser config, migration history, controlled routes and existing MySQL/Canvas suites.
- **Changes:** fresh source/dependency snapshots without env/account/generated data; explicit active and release-off modes; direct route-type/build commands; bounded test concurrency; three serial disposable DB modes; static-label elapsed/process-CPU spans for imports, upload, tutoring, extraction, practice, planner, withdrawal and cleanup.
- **Migration/dependencies:** no schema, app service or dependency change. Existing migrations run only in generated-credential loopback disposable databases. Source/build/type/browser checks do not run migration hooks.
- **Security:** strip inherited service settings/preloads for children; no dotenv loading in legacy fixture; refuse non-disposable legacy DB targets. Preserve synthetic owner/evidence labels, budgets and app permission checks. Cleanup owned temporary work/process groups; never copy `.env`, account data or caches.
- **Acceptance/tests:** reproduce missing-flag auth failure then pass active inventory; unsafe legacy target/env-loader guards and actual disposable legacy run; existing Canvas/study DB checks; isolated unit/integration/types/lint/direct compilation; all intended active browser cases plus separate release-off case; snapshot/env/mode safety tests; at least one staged rehearsal report. Retain failures and timing variability; passing runs alone do not prove a latency cause or hosted performance.

## Timing interpretation

`SHOWCASE_TIMING` diagnostics contain only static scenario/stage labels, status, monotonic elapsed and process user/system CPU milliseconds. CPU excludes compiler child processes and can exceed elapsed because of multithreaded work. Missing/low CPU does not prove host suspension. Do not infer a performance improvement or change timeouts based on one favorable run.

Initial instrumented run passed in 5.315s: practice 2.798s (PDF upload/extraction 1.573s, imports 0.950s); coursework 1.891s (PDF 1.033s, imports 0.766s). The earlier 86-second delay did not recur and its cause remains unproven. Actual GitHub runner execution and exact hosted latency remain unverified until observed.

## Implemented verification commands

Use Node 22.23.2 from `.nvmrc` and the installed dependencies. These commands accept no account, service or hosted-target options:

```sh
npm run check:ci                 # route types, TypeScript, lint, units, SQLite integration
npm run check:ci:build           # client generation and direct Next compilation
npm run check:ci:browser         # active-feature/fixture-owner browser matrix
npm run check:ci:release-off     # separate fresh release-off browser case
npm run check:legacy:mysql       # disposable legacy onboarding/export/deletion/jobs
npm run check:canvas:mysql       # disposable Canvas/schema-recovery/selection
npm run check:study:mysql        # disposable study/knowledge/budgets and restore
```

`check-ci.cjs` copies a bounded source allowlist and dependencies into a fresh temporary directory, excluding env/account/cache/generated data and source symlinks. It drops inherited credentials, database URLs, preloads, proxy/worker/deployment flags; uses explicit offline/test services and feature modes; generates route types before standalone type checking; and invokes installed CLIs without `npm run build` or migration hooks. SQLite/unit concurrency is explicitly two processes. This is a resource/fixture boundary, not a measured explanation of prior stalls.

Build uses a dummy loopback database and generates Prisma client without connecting/migrating. Browser modes use independent snapshots and synthetic owner settings. Child process groups are stopped on failure/timeout and temporary snapshots removed. Browser failure reports are copied, without symlinks or unrelated files, into a unique private `.local-test/ci-<mode>-failure-*` directory before cleanup; no artifact publishing is performed.

The workflow now has independent code/SQLite, compilation, disposable-MySQL and browser jobs with read-only repository permissions. Legacy/study/Canvas fixtures run in separate serial disposable database modes. The legacy fixture no longer loads a project env file and refuses anything except the generated loopback `/study_budget_test` database before app imports. Do not bypass the launcher by pointing it at an account database.

## November 18 verification

- Final isolated checks: **159 unit tests; 66 integration passes with four explicit database opt-in skips; TypeScript and full lint passed**. Lint retains 18 existing warnings and zero errors. The active auth inventory checks 74 handlers and 40 mutation boundaries.
- Direct isolated Next **16.3.4** compile passed; installed and lockfile versions match. Existing PDF `module.createRequire` build warnings remain. No production migration/deployment hook was invoked.
- Disposable MySQL: **one legacy, two Canvas and 19 study tests passed**, plus deploy/repeat/status and study synthetic restore. Containers/volumes were removed.
- Browsers: **58 active-feature cases and one separate release-off case passed**, zero skipped. The initial active sweep had 56 passes/two stale demo cases focusing a hidden simulator slider. The tests now explicitly open Grade Simulator and assert its expanded state; neither assertions nor timeouts were weakened. Initial stdout is retained; that run preceded automatic failure-trace preservation.
- Five isolation safety tests verify env substitution, bounded source copying, direct no-deploy plans, invalid selectors and private exclusive report capture. Two timing tests verify failure reporting/privacy and static labels.
- The earlier missing-feature auth failure (404 versus 401) is reproduced and addressed by the active mode. Real GitHub runner execution, independent human review and hosted educational/operational release gates remain unverified; no commit/push/deployment occurred.

Final isolated SQLite phase took 30.57s with bounded concurrency. Its rehearsal scenarios took about 1.04s/0.95s in the first isolated run; the dedicated instrumented rehearsal took 5.315s including both tests. These do not prove the cause of the earlier 86-second stall or a hosted response-time improvement. Keep the stage trace for a future recurrence rather than increasing timeouts.
