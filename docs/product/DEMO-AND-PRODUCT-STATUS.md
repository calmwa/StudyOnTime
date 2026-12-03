# StudyOnTime: local capabilities, demo and product

This describes repository behavior and its limits. The [M2 closeout](../review/M2-ENGINEERING-CLOSEOUT.md) records the historical local evidence baseline.

## Implemented and tested locally

- Owned Canvas course/assignment/deadline/grade-status synchronization, partial failures and retry handling.
- Assignment/course workspaces, saved source scope and conversations, original PDF-page references, checklists and confirmed planner tasks.
- Cited explanations with optional public topic research, supplementary class context, student-selected detailed lessons and separate generated self-study quizzes.
- Concept/source graph, reviewed deterministic practice scoring, provisional strengths/review indicators and explicit difficulty reports.
- Current private learner context, retrospective work/help revisions, response preferences, course goals and inspectable/reversible teaching-context exclusions.
- Deliberately refreshed own-assignment grade/feedback observations with provenance checks, removal and separate default-off tutoring consent.
- Immutable scored-practice replacements, supersession/removal controls, source-authorized original archive, export and deletion mechanics.
- Ownership/source/version fences, bounded usage, offline checks and separately disposable MySQL acceptance.

These are implemented local slices. Feature flags and external-service configuration control each deployment. Generated self-study/lesson checks are distinct from reviewed scored practice; no practice indicator establishes mastery.

## What a controlled demo can show

A fictional local course can show assignment tracking, selected class material, and the available study workspace controls. Optional AI or external services require separate credentials/configuration; local fixtures do not validate live teaching quality.

The public source has passing commit-specific [GitHub checks](https://github.com/calmwa/StudyOnTime/actions/workflows/checks.yml). The [reviewer guide](../REVIEWER_GUIDE.md) gives a short code tour and the local startup command. A controlled answer or a green test suite is not live-service or educational-effectiveness evidence.

## What remains before the broader product

| Milestone | Remaining work |
| --- | --- |
| M1 acceptance | Independent teaching/source/key review, manual accessibility, exact hosted/institution auth/source/worker behavior, lifecycle/retention decisions and supported dependency updates |
| M2 sign-off | Human, hosted and policy acceptance of the completed local evidence foundation |
| M3 tutoring | Validated teaching actions, supported misconception hypotheses, adaptive feedback, assignment briefings, pre-submission checks and source-change guidance |
| M4 personalization | Targeted/delayed reviewed practice, exam coaching and explicitly chosen cross-course connections with accepted evidence semantics |
| M5 evaluation | Authorized student sessions, successful independent performance/retention and measured quality, accessibility, latency and cost |
| M6 launch | Accepted scope, onboarding, support, monitoring, privacy/lifecycle acceptance and authorized rollout/rollback |

Several adaptive workflows remain proposed, including assignment briefings, targeted recovery, pre-submission review, feedback-to-study guidance, exam preparation, and cross-course connections. Publication does not complete those features, enable them in a hosted environment, or deploy the live application.
