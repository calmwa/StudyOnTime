# StudyOnTime: project-wide development and upkeep with Hermes

## Product strategy: one student journey, not three feature queues

**Product promise:** a student can find what is due, understand what the assignment asks, get help grounded in the right material, and decide what to do next. Over time, success means solving a different problem with less help—not simply opening the app more often. Keep Up, Study Buddy and Knowledge Mirror are successive parts of this journey. If AI is off or unavailable, the student must still see assignments, deadlines, original materials and their plan.

**Starting position:** the current checkout has a controlled end-to-end rehearsal and locally tested features; that is not a validated beta. Foundation/reliability (M1) remains open while bounded M2 evidence work proceeds. Use the [master roadmap](../STUDYONTIME_MASTER_PLAN.md) for dependencies and [current progress](../DEVELOPMENT_PROGRESS.md) for status. This proposal changes neither. The pilot below is one way to test the development method, not the project's main objective.

| Investment | Where Hermes helps | What earns the next investment |
|---|---|---|
| **M1: Trust the core journey** | Trace one assignment from Canvas through the dashboard, selected source, private tutor and confirmed planner task. Turn known failures into reproducible synthetic cases. Prepare packets for people who can unblock acceptance. | Reconcile a partial sync without losing or duplicating work; return the student to the correct PDF page; keep original content usable if AI fails. Obtain separate human content/accessibility, retention/lifecycle and authorized exact-target evidence. |
| **M2: Trust the learning record** | Map where each fact came from, how it changes, who can see it and how it is removed. Generate negative cases across those boundaries; reuse existing course, source, attempt and planner records. | A student can inspect and correct what the tutor uses. Changing or withdrawing a source cannot silently preserve stale advice as current. A grade, a help request and an AI hypothesis stay different things. |
| **M3–M4: Prove one teaching loop** | Help build and instrument one loop: attempt → appropriate hint or explanation → different reviewed question → independent attempt. Prepare blinded comparison packets against the existing tutor. | Human educators validate questions and scoring; authorized student evidence distinguishes assisted success from independent and delayed performance. Treat mastery, exam coaching and cross-course recommendations as hypotheses until supported. |
| **M5–M6: Beta, launch and operate only the supported scope** | Group reported failures by student journey, prepare candidate regression tests, summarize cost and latency, and draft support and rollback instructions. | The owner names the enabled features, acceptable limits and rollback trigger. Rehearse onboarding, accessibility, account deletion, service failure and rollback on the authorized target. No auto-release or silent scope expansion. |

## Operating model

**Run two tracks, not a fleet:** one engineering change that improves a student outcome, and one acceptance blocker that needs a person or an approved environment. Hermes can prepare both in parallel; one writer owns the code. Queue new features behind those tracks unless there is a security, data-integrity or essential-workflow defect. For small changes use a single agent; use a second perspective when the risk or independent reasoning justifies it. Development agents do not become new production services.

**Decision rights:** Hermes investigates, implements scoped local changes, verifies and drafts evidence. The maintainer sets scope and owns the diff. Independent reviewers judge teaching and accessibility. The owner approves retention, spend, hosted actions and rollout. Agents must surface a blocked decision rather than manufacture evidence or repeat tests until green.

**Operating rhythm:** At the start of each week, select the most important failure a student could encounter and the oldest release blocker someone can move. At the end, rehearse the same core journey, rotate one failure condition, record what changed and link the evidence from the existing backlog. At each milestone review, decide explicitly: proceed, repeat, narrow scope or stop. Do not create a parallel status dashboard unless maintaining the existing records proves inadequate.

**Keep four measures separate:** (1) delivery: time to accepted change, human review time and reopened defects; (2) reliability: successful journeys out of attempted journeys, with failure and recovery reasons; (3) teaching: human-reviewed accuracy and different-item independent performance versus baseline; (4) operations: cost per completed session including failed calls, latency and support burden. Label each result synthetic, human-reviewed, beta or hosted. Missing data is unknown, not zero. Faster code delivery alone is not a reason to expand product scope.

**First project-level decision:** nominate the narrow assignment-to-next-action journey as the candidate first release, identify which parts are backed only by fixtures, and assign the next missing proof to an owner. Start human review of the six pending practice drafts in parallel with the bounded local investigation below. Defer new exam, cross-course and predictive features; revisit after the core journey and learning evidence justify them.

## Worked example: a small-team Hermes pilot

Proposal, not release approval. Goal: shorten the time from a well-defined ticket to a reviewed, locally verified change without shifting work to the human reviewer. Use the [existing backlog](../DEVELOPMENT_BACKLOG.md) and [engineering workflow](LEAN-ENGINEERING-WORKFLOW.md); do not introduce a second board, CI system or standing fleet of agents.

## First ticket: SOT-M2-004, authorized Canvas feedback

Start with a question, not an importer: which student-visible feedback can we identify, attribute, version and withdraw without guessing from a grade? The first deliverable is a source-to-field map and synthetic test cases, not a production integration. If no authorized reference establishes the meaning of a field, mark it unknown and name the evidence needed. Synthetic examples test proposed behavior; they do not prove Canvas exposes a field.

| Stage | Owner and work | Exit criterion |
|---|---|---|
| Scope | Hermes lead inventories relevant modified **and untracked** paths, reads the ticket, names allowed files, non-goals, checks and budget. Preserve existing edits; do not stash, reset or assume a fresh worktree contains them. | A short brief identifies the starting state and the specific decision this slice can settle. |
| Investigate in parallel, if authorized | One read-only agent traces existing Canvas sync and reuse points. A second independently drafts cases for visible, missing, denied, edited, withdrawn, foreign-course and repeated feedback. Supply only approved code excerpts or a sanitized read-only snapshot; exclude credentials, private records and logs. | One file/symbol map and one expected-outcome table. The lead reconciles disagreement against evidence, not a vote. |
| Implement only the accepted scope | One writer owns the change. For behavior changes, show a failing regression first, then make the smallest change. Keep the investigation separate from persistence, live ingestion and tutoring. | Fixtures establish that missing/denied feedback stays unknown, a retry does not duplicate evidence, and a grade is not treated as an instructor comment. Unsupported cases remain explicit. |
| Review and verify | A fresh reviewer gets the task contract, scoped diff including new files, and test evidence—not the author's rationale. Ask which requirement can fail even when tests pass. The lead checks findings against code and owns the final verdict. | Every acceptance case has evidence or is listed as blocked. New privacy, correctness or ownership failures stop the slice. After two unsuccessful fix cycles, return the narrow failure for a human decision. |
| Hand off | Record findings once, link from the existing progress/backlog, distinguish local from human and hosted evidence. | A maintainer can reproduce the result and decide whether a separate importer ticket is justified. |

## Checks and boundaries

- Use `npm run engineering:focus -- TEST_FILES` during iteration (replace the placeholder with the relevant test paths). Run `npm run engineering:checkpoint` once the implementation settles; rerun affected checks after material changes. For a map-only document, verify source references instead of running a full build. Run the applicable disposable MySQL mode separately when admission or persistence changes. Keep heavy jobs serial, deadlines unchanged, browser retries at zero, and failed evidence intact.
- No new service, real school request, paid app-model evaluation, account database, commit, push or deployment under the pilot. Approve any subagent use and its budget before dispatch. If read-only access cannot be enforced, give the reviewer sanitized text only, without repository tools. Never put real student feedback in a delegation prompt.
- In parallel with engineering, Hermes may prepare the six pending practice drafts and blank decision sheets for a human reviewer. Do not prefill verdicts. Humans judge answer keys, teaching quality and accessibility; owners decide retention policy and release approval. No agent consensus can substitute for those decisions.

## Two-week pilot and ongoing upkeep

1. **Week one:** Pick comparable recent tickets and record available baseline elapsed time, human review minutes, rework and defects. If timing is unavailable, time a single-agent slice first. Run the feedback investigation; record time spent briefing and reconciling agents, not just coding time.
2. **Week two:** Repeat on a comparably sized local slice. Log ticket size/type, brief-to-accepted elapsed time, reviewer minutes, reopened defects, skipped/failed checks, and actual agent cost if available. Track human waiting separately. Do not infer token savings from shorter output.
3. **Decision:** Proposed pilot target: at least 20% less median elapsed time for comparable work, no increase in human review time or reopened defects, and no weakened or skipped required checks. Treat a small sample as directional. If evidence is inconclusive, extend the comparison; if coordination costs exceed savings, use a single agent plus targeted review. Stop immediately on a privacy boundary failure.
4. **Weekly upkeep:** Have Hermes draft a read-only summary of one stale blocker, one recurring failure and the next human decision, citing the existing records. Manually try it before scheduling anything. Keep successful procedures in the project workflow; keep raw logs and private data out of Git. For trivial edits, skip delegation entirely.

**Pilot kickoff brief:** “Investigate SOT-M2-004 locally. Return a source-to-field map with file references, an expected-outcome table, unknowns, and the smallest next decision. No importer, credentials, network calls to a school, or changes to tutoring. Stop if authorized reference evidence is missing.”
