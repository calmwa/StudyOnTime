# StudyOnTime development progress

Updated November 29, 2026. This describes the public review source, not the deployed application. Detailed earlier cycles and failures are preserved in the [historical progress snapshot](archive/2026-11/DEVELOPMENT_PROGRESS-20261129.md).

[Canvas participation repair](engineering/SOT-CANVAS-001.md) is isolated for review. Production revision and institution-specific payload coverage remain unverified.

## Current milestone and cycle

**M2 local engineering is complete. M1 release acceptance remains open.** Full milestone sign-off still requires independent teaching review, exact hosted/institution workflows, manual accessibility, lifecycle/retention policy and dependency acceptance. M3 adaptive teaching actions and later milestones are planned.

The [M2 closeout](review/M2-ENGINEERING-CLOSEOUT.md) is the canonical feature/lifecycle contract. The [publication handoff](review/GITHUB-REVIEW-HANDOFF-20261129.md) records the November 29 verification and compatible dependency maintenance. Publication history and grouped commits are available in [PR #1](https://github.com/calmwa/StudyOnTime/pull/1).

The review cleanup organizes detailed documents by product, feature, engineering, operations, review and archive. Current core context paths remain stable. Application code, package versions, migrations, tests and deployment configuration are unchanged by the cleanup. [Scope and acceptance](engineering/REPOSITORY-ORGANIZATION.md).

## Capability audit

| Area | Implemented locally | Limits |
| --- | --- | --- |
| Assignment workspace | Owned Canvas course/assignment sync, instructions, deadlines, saved sessions/checklists, selected files and PDF pages | Actual institution access, exact hosted auth and source lifecycle need acceptance |
| Study Buddy | Cited explanations, optional public topic research, supplementary class context and student-selected detailed lessons | Real-model quality and human teaching/source review remain open; instructor facts need course evidence |
| Learning evidence | Reviewed scoring, immutable practice correction/removal, retrospective work/help, goals/preferences and inspectable exclusions | Provisional evidence; no evaluated mastery, independent transfer or delayed learning claims |
| Grade/feedback observations | Explicit refresh of the student's own opened assignment, provenance checks, bounded fields and separate default-off tutoring consent | No answer bodies/keys/attachments feed; scores alone never diagnose misconceptions |
| Private tutoring context | Bounded current context at persistent final synthesis; consent, ownership and revision fences | Public planning/search receives no private learner evidence; no implemented M3 adaptive loop |
| Data platform | SQL/source versions, private originals, background preparation, retrieval, usage controls, export/deletion mechanics | Provider/backup/identity erasure, hosted workers and production-scale load require separate evidence |
| Independent tracking | Original content, tasks and saved work remain useful without AI | A local fixture does not demonstrate live external-service availability |

## Verification baseline and unresolved issues

The November 29 runtime snapshot passed the full isolated checkpoint with supported Node 22.23.2/npm 10.9.8: route types/TypeScript, lint (18 existing warnings, zero errors), **189 units, 128 integrations with four explicit database opt-ins skipped, direct Prisma/Next compilation, 75 active browser cases and one separate release-off case**.

Separate disposable MySQL modes passed legacy (one), Canvas (two) and study (81) checks, complete migration deploy/repeat/status, and a synthetic account/session/history restore. They use disposable local data, not an account database.

All four GitHub jobs passed on runtime snapshot `db04eb48556e7322e9970b8a5bf53d8511717312`: [Checks #6](https://github.com/calmwa/StudyOnTime/actions/runs/46293216440). Read [current GitHub checks](https://github.com/calmwa/StudyOnTime/actions/workflows/checks.yml) against their commit SHA for subsequent documentation-only publication.

The handoff retains an earlier browser run with three failures caused by date-sensitive fixture expectations, the targeted correction, and the later clean full checkpoint. Earlier timing interruptions, failed refinements and unsupported runtime attempts remain in the archived logs and feature records. They were not converted to passes or hidden by retries.

Compatible updates removed critical audit entries. The publication audit still records **two high and five moderate propagated entries**; supported SDK/schema and Google-auth dependency updates remain release gate SOT-M1-008. [Dependency review](review/DEPENDENCY-REVIEW-20261129.md).

These are controlled software checks. No new real-school request, paid model evaluation, human teaching acceptance, production-scale performance result or student learning outcome is claimed.

## Current blockers and next tasks

1. Complete independent question/source/key review and manual accessibility on the intended target.
2. Close SOT-M1-008 with supported dependency paths and relevant compatibility tests.
3. Verify exact hosted authentication, source/worker delivery, account isolation and lifecycle behavior with authorization; decide retention/provider/backup/identity policy.
4. Design SOT-M3-001 by extending the existing planner over current M2 evidence; preserve uncertainty, direct-help choice, deterministic permissions/scoring and source fences.

The [backlog](DEVELOPMENT_BACKLOG.md) owns acceptance criteria and dependencies. The [human/hosted actions](review/M1-M2-USER-ACTIONS.md) distinguish owner decisions from engineering work. M4 personalization, M5 evaluation and M6 launch remain later work.

## Technical debt and release state

Keep the transparent provisional profile; questions, time and AI confidence do not establish mastery. No new service, graph database or per-student trained model is required for the next design slice. Source publication is not production approval.

Read-only Vercel inspection on November 29 confirmed the public repository has no connected project in the checked team. The live project tracks the separate `calmwa/canvas-update` repository's `main`; staging has no Git link. [Publishing versus deployment](operations/DEPLOYMENT.md#repository-publication-and-live-deployment).
