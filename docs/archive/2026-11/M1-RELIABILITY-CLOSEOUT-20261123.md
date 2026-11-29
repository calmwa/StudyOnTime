# Local reliability closeout — November 23, 2026

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

This is the next engineering slice requested by the owner. It continues SOT-M1-005 and the controlled M2 tutoring acceptance; it does not complete the whole M1/M2 milestones or approve release.

## Bounded plan

**Outcome:** trustworthy local verification deadlines and a directly exercised Canvas → source → practice/profile → personalized tutor → confirmed planner workflow, with separate persistent-course mutation/deletion coverage. Preserve actual failures and distinguish infrastructure from application results.

**Confirmed harness cause:** `scripts/check-ci.cjs` classifies a phase using only whether its timer callback executed. A delayed callback can lose the race to child close and report a passing phase beyond its deadline. Existing logs show lint at 175,954ms against 120,000ms and active browsers at 736,450ms against 600,000ms, both with `timedOut:false`. This establishes an incorrect harness outcome, not the cause of every elapsed gap or an app defect.

**Changes/files:** make stage close compare monotonic elapsed time with the configured deadline; retain timer-dispatch information, CPU and bounded event-loop-delay diagnostics without commands, environment values or private data. Add deterministic callback-order tests and a real disposable-child smoke check. Extend `tests/integration/showcase-practice.test.ts` to use the same newly scored evidence in a subsequent real tutor-handler turn before planner confirmation. Extend `tests/integration/student-learning-tutoring.test.ts` with held persistent-course evidence/account changes. Update dated evidence and remaining gates.

**Reuse:** existing source/dependency snapshots, private trace retention, server-owned context projection, reviewed synthetic fixture rubrics, usage reconciliation and explicit planner confirmation. No application feature, service, runtime dependency, database schema or migration is proposed. Test-only runtime hooks cannot be selected through the CLI or application routes.

**Acceptance:** reproduce the late-success/undispatched-timer race, then reject it without increasing a deadline; preserve timely success, nonzero/error outcomes, owned child cleanup and content-free diagnostics. Verify the same-record profile-to-tutor loop and persistent-course stale/deleted response rejection without quota resets. Run appropriate focused/full isolated checks and one current active/release-off browser matrix. Inspect exact power/trace evidence before explaining historical interruptions. A passing rerun alone does not prove a cause or hosted performance.

**Docker boundary:** one explicit-local five-second daemon probe on November 23 timed out. New MySQL migrations/tests/restore and the old generated test container's absence remain unverified. Do not restart the daemon or delete unrelated containers. Engineering can run the guarded suite after recovery; this infrastructure gate must remain open if the daemon does not respond.

**Constraints:** preserve the preexisting dirty checkout. No account environment loads, paid/model/school requests, production configuration changes, Git commit/push, deployment or external data mutations. Human content/teaching review, assistive-technology evaluation, retention decisions and exact hosted acceptance stay distinct from local controlled acceptance.

## Results

**Local engineering changes and controlled acceptance pass. The fresh MySQL gate remains blocked; M1/M2 and production release are still open.**

- The deadline regression was red with four passes/two failures: a zero exit after the deadline and an exact-boundary exit were accepted while the callback had not fired. The corrected monotonic comparison passes all six new checks; combined with the six existing isolation checks, 12/12 pass. Phase reports now distinguish watchdog dispatch from actual expiry and include bounded numeric diagnostics. Harness CPU excludes its child processes.
- The one-command controlled rehearsal passes 2/2 in 3.956s. The practice scenario uses three controlled tutor calls, one controlled extraction, five synthetic persisted attempts, 13 authored score vectors, four provisional profile states and one confirmed/replayed task. The new post-practice tutor turn receives the actual same-record practice basis and current source/page, excludes private keys/record IDs, saves no internal learner snapshot and does not mutate scored evidence. Human-reviewed count stays zero; direct worker invocation is not transport evidence.
- The tutoring fixture passes 11/11 on SQLite, including new actual-course practice/difficulty/rubric changes during held synthesis and simultaneous held assignment/course calls across account DELETE. Changed evidence returns 409 without advancing saved course state and retains actual usage as conflict. Deleted users/course sessions/usage remain deleted. No application fix, scoring change or new quota reset was needed.
- Final isolated code checks: **170 unit passes, 88 integration passes/four explicit database skips**, route types, TypeScript and full lint pass, with 18 existing warnings/zero errors. Setup copy took 18.143s; type checking 8.145s, lint 9.210s, units 2.250s and integrations 33.608s. These are controlled harness timings, not product latency.
- One full active browser run: **61/61 pass**, zero retries/skips, phase 96.609s within its unchanged 600-second limit and 45-second per-case limit. Separate release-off run: **1/1 pass**, phase 13.453s; original-content fallbacks and hidden Study Buddy remain verified. Temporary idle-sleep prevention lasts only for each command. No permanent power setting or test timeout changed. Direct Next compilation was not repeated for test/harness-only changes; the November 19 compile remains separately dated evidence.

## Timing cause and limits

Four retained November 19 trace spans of 151.923/121.002/269.250/127.168 seconds align with exact OS Sleep→DarkWake intervals of 152/123/271/128 seconds. Every action starts within 2.5s after Sleep and ends within 1.2s after DarkWake, using one-second OS timestamps. These power interruptions account for the dominant elapsed gaps in those four local traces. An initial word-prefix parse incorrectly treated `Wake Requests` as a wake category; exact-column parsing corrected it before the final conclusion. Only static event categories/timestamps are retained privately.

This evidence does not explain the older 86-second rehearsal or all source-copy/compiler totals, establish handler CPU, demonstrate an application speedup, or measure hosted P95. Original broad 58-pass/three-timeout and focused six-pass/one-timeout runs remain retained. The new green run supplies current controlled browser acceptance without erasing them.

## Remaining gates and next action

The November 23 Docker info probe timed out after five seconds, and a distinct local-socket HTTP `_ping` timed out after three. Desktop/backend processes and the socket exist, but there is no daemon response. No new migration, MySQL application test or restore ran. Presence/cleanup of `study-mysql-6d4d3578-4221-45f4-ae78-b8ebe7f92626` is still unverified. No daemon restart or unrelated container action was attempted.

Recover Docker Desktop after considering other local container work. Once the engine responds, engineering can verify/remove only that generated container and run the registered isolated study MySQL suite, including source/context/tutoring/lifecycle fixtures and restore. Use the [existing user steps](../../review/M1-M2-USER-ACTIONS.md); do not supply an account database. Actual GitHub execution requires an approved publication of the reviewed candidate, and exact staging acceptance needs its separate authorization. Human content/teaching/accessibility, provider/identity/backup retention and orphan reconciliation remain open.

The next bounded capability is **SOT-M2-003: worked steps and explicit assisted/independent/unknown evidence**, reusing current practice records and correction contracts. This local closeout does not implement that feature or the adaptive teaching loop.

## Artifacts and constraints

Private baseline, red/green logs, final code/browser/release-off logs, focused rehearsal/course checks, corrected power/trace correlation and result record are under `.local-test/reliability-closeout-20261123/`. Docker evidence is in its `docker-BA1w7O/` subdirectory plus `docker-ping.json`. The initial course-fixture gate mismatch is retained in `course-held-AApzUN/sqlite.log`; final actual-course acceptance is `course-held-xErE9g/sqlite.log`.

No application runtime, schema, dependency, working-account record, production configuration, commit, push or deployment changed. Existing pending human-review files and the preexisting dirty working tree are preserved. A temporary test-process power assertion is the only power-related action; no raw OS log or user content was placed in repository documentation.
