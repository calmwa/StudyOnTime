# StudyOnTime: from “what’s due?” to “I know how to start”

Companion to the [integrated master roadmap](../STUDYONTIME_MASTER_PLAN.md). This guide develops the Start, Resume, Recover experience and its discovery experiments. The master roadmap governs milestone dependencies and release gates; time windows and usability thresholds here are proposals, not delivery promises or achieved results.

## The bet

The primary surface is the assignment dashboard: do the work, read the class source, ask for cited help, and resume in one place. Test that continuity before optimizing which task to recommend. Keep Knowledge Mirror behind the workspace as optional support, not another dashboard the student must learn.

Start with students taking several Canvas courses who have short, interrupted windows to study. The first problem to test is not “I need another explanation.” It is “I have 25 minutes, three things due, and I don’t know which piece I can actually finish.” Build the service they open at the start of that window and trust enough to reopen after an interruption. Validate this audience; don't assume all students work this way.

**Signature experience: Start, Resume, Recover.** On Monday a student picks 25 minutes. The app proposes reading the lab method and outlining the required variables, links the instructor’s page, and explains why that beats starting Friday’s quiz. The time estimate is labeled as an estimate; the student can pick something else. On Tuesday, Resume opens the same page and their own unfinished outline, not an empty chat. If the lab deadline has changed, Recover shows the current instructor date, what part of the student's plan it affects, and a suggested adjustment. Nothing moves without confirmation. If the source is unavailable or the sync is partial, show that instead of pretending the plan is current.

The possible advantage is continuity: assignment, source, place, work and next step survive across visits. A dashboard alone cannot deliver that experience; an articulate tutor that forgets the work cannot either. The long-term goal is both less coordination work and less dependence on the tutor.

## Use the assets differently

| Existing local asset | Proposed role |
|---|---|
| Canvas sync, TodayTasks, NextBestActionCard, timeline, heatmap | One editable Today view. Rank with explainable rules first: deadline, available time, prior progress and student choice. Show the reason and alternatives. Put the rest of the dashboard one level deeper. |
| Assignment details, checklist, PDF reader, private conversation, planner confirmation | One assignment workspace. Open with the deliverable, original requirements and a first step; put help beside the source, not behind a separate product choice. Keep direct explanations available. |
| Saved study records, selected sources, private memory controls | A lightweight session bookmark: last deliberate action, current source and next intended step. Keep personal notes separate from instructor facts. Allow edit, deletion and starting over. A bookmark need not be sent to a model. |
| Reviewed practice, work reports, provisional profile | A quiet “try one without help” option after a session. Show the specific attempt supporting a recommendation. Keep the graph available for exploration, not mandatory onboarding. |
| Existing imports, worker recovery and support/ops surfaces | Make missing material, stale sync and unavailable AI understandable. Offer original content, a retry or a useful next action; let support diagnose the failure without reading private notes by default. |

Existing assets are grounded in the [local architecture](../STUDYONTIME_ARCHITECTURE.md), [recorded progress](../DEVELOPMENT_PROGRESS.md) and the `components/` tree. The combined interactions above are proposals, not shipped claims.

## Roadmap: invest in the next stage only when the preceding bet survives

| Stage | Deliverable | Decision before expanding |
|---|---|---|
| **1. Find the real point of friction (weeks 1–2)** | Recruit 6–8 consenting students with varied schedules, access needs and course formats. Ask each to recreate their last interrupted study session using redacted or fictional materials. Compare the current experience with a clickable Today → Start → Resume prototype. Include at least one text-heavy and one problem-based assignment. | Do they start a valid task with less searching, without being coached? Can they tell a requirement from a suggestion? If finding materials is the larger obstacle, fix source access first; if prioritization adds no value, don't build a ranking engine. |
| **2. Ship one excellent session (roughly weeks 3–6)** | Reuse the existing dashboard and assignment workspace for a thin slice: choose one course, see the current source, pick a realistic step, work, save a bookmark, resume on a later visit. Offer a prepared example before requesting a Canvas connection. Make keyboard, phone and non-AI paths first-class. | Proposed usability gate: at least 8 of 10 representative participants independently start and resume the right task in a two-visit test. Record all failures and timing against today's flow. Wrong-account content or invented instructor requirements block progression regardless of averages. |
| **3. Earn the second week (roughly weeks 7–12)** | Pilot with a small opt-in cohort after hosted isolation, deletion, accessibility and support checks. Add a weekly reset: unfinished work, changed deadlines, limited time, and what to drop. Start with an in-app change digest; add opt-in reminders only if participants ask. Include a direct way to report “this recommendation was wrong.” | Compare voluntary second-week use and useful sessions with the starting baseline, not notification opens. Interview non-returners. If people return only when prompted, improve the session before adding channels. Pause recruiting on unresolved data-loss or privacy incidents. |
| **4. Earn the right to teach (following term)** | Choose one course with authorized sources and independently reviewed practice. Compare ordinary source-backed help with attempt → hint or explanation → different reviewed problem → optional delayed check. Offer a “take this question to office hours” handoff containing only what the student previews and chooses to share. | Compare independent performance against the ordinary tutor; record assistance, non-completion and uncertainty. An educator reviews content and scoring. If there is no convincing advantage, keep the planning/workspace service and do not sell a mastery claim. |
| **5. Grow where the evidence points (after repeat use)** | Choose **one** expansion: more courses if coverage is the blocker; a tutoring-center pilot if students want human handoff; or better document accessibility if course materials exclude students. Build a reusable, reviewed course starter pack only with permission. | Each expansion needs a named audience, acquisition channel, support owner, content rights, cost ceiling and reason to stop. No campus-wide rollout or second LMS until the team can onboard, support, and recover the first cohort reliably. |

## Make it a service worth sustaining

- **Distribution and business:** Start student-first through opt-in course or tutoring-center pilots. Offer a demo without connecting an account. Test willingness to pay only with repeat users, against a concrete benefit such as reliable semester planning or reviewed practice. Compare student-paid and center-sponsored pilots before choosing a business model. Never paywall access to originals, memory controls, export or deletion; never sell individual learning profiles. No price point is assumed.
- **Technical investment:** Keep the existing app and canonical records. Before adding schemas, check whether existing tasks, workspace state and source versions support resumability. Deterministic code owns dates, permissions and writes; models draft explanations. Spend on a model when the student asks for help, not to redraw Today. Prioritize missing-format support only after measuring how often it actually blocks a course. A dependency, new service or expensive model must beat the simpler baseline.
- **Support and trust:** Assign a human owner for sync failures, wrong advice and privacy incidents. Provide source-level error reports with consent, an obvious fallback, and a way to retract stale guidance. Run the core journey with AI unavailable, a revoked file and a changed deadline. Test hosted isolation and recovery on the actual approved target before admitting real student data. Set provider budget limits and a rollback trigger before opening a cohort.
- **Development agents:** Use them to trace records, draft fixtures and turn support patterns into regression cases. One writer owns each slice; an independent reviewer checks consequential changes. Keep student interviews, content approval, accessibility acceptance and release decisions with people. Faster code is not the product metric.

## Scorecard and trade-offs

**Primary product measure:** weekly students who return to an actual assignment and report making progress on a step they chose. A voluntary one-tap report is a proxy, not proof of submission or learning. Publish the response rate and the eligible cohort alongside it; don't quietly drop people who couldn't connect Canvas. Compare new versus returning users and inspect failure reasons.

**Companion measures:** time from opening to meaningful work; successful later resumption; independent performance on a different reviewed item; stale or incorrect recommendations; support time and total operating cost per useful session. Collect counts and timings rather than raw notes or answers by default. Establish baselines before setting broad launch thresholds.

**Deliberately defer:** grade prediction, automatic submission, streaks, public leaderboards, an all-purpose chatbot, a large subject catalog, a second LMS and a teacher surveillance dashboard. Do not rewrite the stack or create a new learner database for this proposal. If the service only succeeds at organizing work, that can still be a valuable product; do not conceal that with an unsupported learning claim.

## First ten working days

1. **Product owner:** define the initial cohort, the comparison workflow and a privacy-safe observation guide. List what would change the product bet.
2. **Design/engineering:** construct a clickable two-visit prototype from existing surfaces, including no AI, wrong recommendation, partial sync and missing-source states. No real account required.
3. **Research lead:** observe sessions; record where students hesitate, what they choose instead, and whether they resume correctly. Do not turn a small usability sample into a market-size claim.
4. **Team decision:** choose one of three outputs: build Start/Resume; fix the source/onboarding bottleneck first; or reject the time-boxed-session premise. Name one owner, one success signal and one explicit non-goal. Only then turn the winning option into implementation tickets.
