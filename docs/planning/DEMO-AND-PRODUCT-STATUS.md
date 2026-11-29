# StudyOnTime — completed, demo and product

Updated November 27, 2026. Status describes the local working version. Current local changes are not all published or deployed. Master M1 remains open. Full dependencies/acceptance are in the [milestone planner](../STUDYONTIME_MASTER_PLAN.md), [backlog](../DEVELOPMENT_BACKLOG.md) and [latest local reliability closeout](M1-RELIABILITY-CLOSEOUT-20261123.md).

## Already implemented and tested locally

- Canvas course, assignment, grade/status and deadline synchronization with partial-failure/retry handling.
- Assignment/course study workspaces, selected class sources, saved conversations and original PDF-page citations.
- Source-grounded explanations, optional web research/detailed lessons and generated self-study quizzes. Controlled tests establish integration; actual teaching quality still needs independent review.
- Knowledge Mirror concept graph, reviewed practice scoring, provisional strengths/areas to review, limited/unassessed states and explicit difficulty reports.
- Editable checklists, planner previews and explicitly confirmed tasks.
- Retrospective practice work/help revisions, explicit response defaults, and [student-controlled memory](STUDENT-MEMORY-CONTROLS.md): current evidence preview, course goals, reversible teaching-context exclusions/reset/export/deletion. Scoring remains canonical; this is local capability, not independent teaching-quality acceptance.
- Ownership/access checks, source/version fencing, usage controls and local verification tooling. Wider hosted/lifecycle acceptance is unfinished.

These are completed implementation slices, not completed M1–M6 milestones or a fully released adaptive product. Generated self-study quizzes and lesson checks are not automatically scored Knowledge Mirror evidence.

## Can be used for the demo

**Prepared assignment → class source → cited explanation → reviewed-practice fixture → strengths/review profile → confirmed planner task.**

The one-command controlled rehearsal exercises this journey using fictional sources, controlled Canvas/AI responses and synthetic practice records. November 23 adds a later tutor turn using the very same API-produced practice/profile before planner preview/confirm/replay. It checks relevant semantic context, supporting source/page and private-data boundaries, along with source withdrawal and all four provisional states. A controlled response does not demonstrate actual teaching quality, automatic diagnosis or the complete different-item adaptive practice loop.

Before presenting a reviewed/live showcase: complete the six draft question/key human decisions (currently zero), rehearse the actual selected demo revision/target and explicitly label any fictional/controlled material. A hosted demonstration additionally needs the approved exact source revision/deployment and relevant sign-in/private-source/worker checks. An approved fallback using prepared synthetic data should remain available. See [the demo runbook](SHOWCASE-PRACTICE-REHEARSAL.md) and [release handoff](RELEASE-HANDOFF-20261119.md).

## Concepts still to implement

M2 local engineering now includes selected-source practice/difficulty, explicit preferences/goals/exclusions, separately opted-in current work/help and opened-assignment Canvas grade/feedback cues in private final explanations. Original academic observations have deliberate refresh/inspection/removal; scored practice has immutable corrections, an archive, payload purge and replay protection. Current source/control changes invalidate held answers with usage retained. Structured private identifiers/keys/raw answers stay out of the final semantic learner message, public planning/search gains no private input, and no extra model call is introduced. The ephemeral dashboard retains its existing general help. [M2 closeout](M2-ENGINEERING-CLOSEOUT.md) records local checks, lifecycle/retention semantics and the remaining independent human/hosted/policy gates. M3 adaptation, hypothesis production and verified learning gains remain unavailable; the [human/target guide](M1-M2-USER-ACTIONS.md) retains those external steps.

| Added idea | Milestone | Current status |
| --- | --- | --- |
| Automatic assignment briefing | M3 after M2 | Planned; overview/templates/suggestions already exist |
| Check my work and targeted recovery | M2 → M3 | Current work/help can inform chosen private tutoring; scored records can be corrected/removed. Full diagnostic recovery and adaptive loop remain missing |
| Review before submission | M3 | Planned; draft-to-requirement AI review missing |
| Instructor feedback into a study session | M2 → M3 | Own-assignment comments/posted score/rubric observation and optional private cue implemented locally; targeted interpretation and reviewed study/practice follow-up remain planned |
| Exam preparation and delayed practice | M4 | Planned; reviewed practice/planner exist, complete coach missing |
| Course changes and their impact | M3 after M2 | Planned; version/redaction controls exist, impact guidance missing |
| Connections across explicitly selected courses | M4 | Planned; explicit dual-course context/evaluated bridges missing |
| Student-controlled editable memory | M2, consumed in M3 | Implemented locally as a bounded preview/goals/preferences/exclusions workflow; unsupported hypotheses and broader human/hosted acceptance remain open |

All eight are tracked in the full roadmap. None is marked complete merely because related building blocks exist.

## Needed for an actual student product

- **M1 reliability:** verify real Canvas/source/worker behavior, current authentication and two-account isolation, deletion/reconciliation/retention, manual accessibility and the exact published revision/CI/deployment.
- **M2/M3 personalization:** deliver the shared evidence/context contract and accepted tutoring workflows; students can inspect/correct relevant memory and source choices. Keep official facts, scores and tentative AI interpretations distinct.
- **M5 evaluation:** independently review answers/citations/calculations and test actual student workflows, different unassisted/delayed questions, reliability, cost, latency and expected load. A correct assisted demo answer is not learning-gain evidence.
- **M6 operations:** finish independent onboarding, clear supported limits, privacy/deletion behavior, monitoring, support and approved gradual rollout/rollback. Billing/entitlements need separate validation if paid access is included.

A restricted first product can release an explicitly accepted smaller feature set. The full vision includes all eight workflows; unfinished extensions remain tracked and unavailable until accepted. Roadmap approval does not authorize production changes, paid runs, commits, pushes or deployments.
