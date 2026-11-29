# StudyOnTime reviewer guide

This is the entry point for a professor, engineer or product reviewer evaluating the current source. It describes local implementation, not a production release. The [November 29 handoff](planning/GITHUB-REVIEW-HANDOFF-20261129.md) records the publication scope and fresh checks.

## A short product tour

1. Run the fictional [local demo](../README.md#try-the-local-demo). Inspect assignments, deadlines, original instructions and the grade simulator. Tracking remains useful when AI is unavailable.
2. Open an assignment workspace. Inspect the selected source scope, checklist, saved conversation and PDF reader. Long sections use collapsed controls; the mobile layout separates views into tabs.
3. Review the tutoring controls: concise answer versus detailed lesson, class-only versus optional public research, preferences and current evidence inspection. A provider-backed answer requires deliberate configuration; the offline demo does not prove live teaching quality.
4. Read the practice and feedback tests below. They exercise original-source observations, explicit tutoring consent, corrected/removed records and changed-source rejection with controlled responses. A new demo account has no real Canvas feedback or approved practice catalog automatically provisioned.

## What to assess in the code

| Area | Read first | Main question |
| --- | --- | --- |
| Acquisition and preparation | [Canvas client](../lib/canvas.ts), [imports](../lib/study-imports.ts), [workers](../lib/inngest/study-functions.ts) | Are source ownership, versions, bounded reads and retry/recovery preserved? |
| Storage and lifecycle | [schema](../prisma/schema.prisma), [academic evidence](../lib/academic-evidence.ts), [practice controls](../lib/knowledge-practice-controls.ts) | Do updates/removal preserve provenance and prevent stale writes or cross-account effects? |
| Retrieval and AI | [retrieval](../lib/study-retrieval.ts), [research](../lib/study-research.ts), [private context](../lib/student-learning-prompt.ts) | Are public research topics separated from private learner data, and citations grounded in current permitted sources? |
| Authentication | [proxy](../proxy.ts), [auth](../lib/auth.ts) | Does the server derive identity and enforce ownership/origin checks? |
| Reviewed scoring | [assessment](../lib/knowledge-mirror-assessment.ts), [attempts](../lib/knowledge-mirror-practice.ts) | Are rules deterministic and current, and corrections immutable rather than official-grade edits? |
| Student experience | [workspace](../components/StudyWorkspace.tsx), [memory](../components/StudentMemoryPanel.tsx), [feedback](../components/AcademicEvidencePanel.tsx) | Can students inspect sources/choices, recover from failure and continue without AI? |

Representative actual-handler fixtures are [academic evidence](../tests/integration/academic-evidence.test.ts), [practice lifecycle](../tests/integration/practice-lifecycle.test.ts), [held tutor/context changes](../tests/integration/student-learning-tutoring.test.ts) and [account/worker deletion](../tests/integration/account-worker-lifecycle.test.ts). [Browser evidence controls](../tests/browser/m2-learning-evidence.spec.ts) cover responsive interactions, retries and automated accessibility.

## Verification

The maintained [CI workflow](../.github/workflows/checks.yml) separates code/SQLite, direct compilation, disposable MySQL and browser jobs. Use the commands in the [README](../README.md#verify-the-project). Tests use temporary data, synthetic users and controlled external responses. Database modes create their own loopback-only MySQL containers and apply the complete migration history; they must run separately. The study mode also checks synthetic restore of an account/session and migration history.

The [M2 closeout](planning/M2-ENGINEERING-CLOSEOUT.md#verification-record) records the November 27 local baseline: 189 unit passes, 128 integration passes/four explicit database-mode skips, 75 active browser passes/one release-off case and separate study/Canvas MySQL acceptance. Fresh November 29 results belong to the [publication handoff](planning/GITHUB-REVIEW-HANDOFF-20261129.md), and GitHub checks must be read against their exact commit SHA. A previous local pass or cancelled workflow is not a new hosted pass.

Historical engineering documents contain owner-local diagnostic paths and worksheets. Those files are deliberately excluded from this repository; the paths describe retained local evidence, not downloads supplied to reviewers. Public tests and actual GitHub run links provide reproducible review evidence. No private school material, real answer-key packet, account database or live credential is needed to run the maintained checks.

## Migrations and service boundaries

This update publishes additive course-session/checklist, practice-work, preference/memory and academic-evidence/control migrations. Review the ordered [migration history](../prisma/migrations/). SQLite supports local fixtures; production uses MySQL. Publishing these files does not apply them to a hosted database. `npm run build` includes deployment-oriented hooks; use the isolated compilation command for review.

Private originals, SQL metadata and optional vectors have different lifecycles. SQL cascade tests and a synthetic restore do not prove provider/backup erasure. Inngest fixture execution does not establish hosted event delivery/signatures. [Lifecycle evidence](planning/ACCOUNT-LIFECYCLE-EVIDENCE.md) and [evaluation/release gates](EVALUATION_PLAN.md) retain those gaps.

## Current limitations and next work

- M2 local evidence plumbing is implemented. Real institution visibility, exact hosted sign-in/source/worker journeys, human teaching/citation review, manual accessibility and provider/backup/identity/retention acceptance remain open.
- [Dependency maintenance and remaining advisories](planning/DEPENDENCY-REVIEW-20261129.md) are documented separately. Patched direct/framework packages do not remove the SDK/schema compatibility release gate.
- Current practice indicators and reported assistance are provisional. The app has no evaluated mastery, certified independent performance, delayed-retention results or measured learning gains.
- M3 teaching-action selection, supported misconception hypotheses, targeted feedback study, assignment briefings and pre-submission review remain planned. M4 personalization, M5 student evaluation and M6 launch follow their dependencies.
- Extraction/retrieval and context/export windows are deliberately bounded. Neither the source nor controlled tests demonstrate production throughput or scalability targets.

Use the [backlog](DEVELOPMENT_BACKLOG.md) for acceptance criteria and [technical decisions](TECHNICAL_DECISIONS.md) for tradeoffs. Useful review feedback identifies a concrete trigger, expected behavior, supporting source/test and practical impact.
