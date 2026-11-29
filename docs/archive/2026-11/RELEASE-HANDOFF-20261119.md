# Release acceptance handoff — November 19, 2026

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

Master M1 remains open. This is a concrete review/evidence packet, not release approval. The current local working tree, published review branch, staging deployment and production deployment must not be treated as the same revision.

## Work completed in this review cycle

- Traced and documented [current question generation and tutoring](../../product/QUESTION-GENERATION-AND-TUTORING.md), including generated quiz versus reviewed practice, template starters, optional lesson checks and the missing profile-to-tutor adaptive loop.
- Independently checked the fictional showcase source/keys with offline AI-assisted review and exact arithmetic. Six drafts, six numeric keys and 13 authored vector expectations agree with the source; no objective content correction was required. This is not a human approval. See the [review checklist](../../review/SHOWCASE-REVIEW-CHECKLIST.md).
- Located the existing two-course evaluation packet instead of regenerating it. Its 50 candidates remain pending, without independently human-reviewed expected answers or recorded case attempts. The worked showcase examples are guided demo content, not held-out transfer/retention evidence.
- Rechecked seven existing lifecycle suites in an isolated local environment: 21 passes, zero failures/skips. The [lifecycle evidence matrix](../../operations/ACCOUNT-LIFECYCLE-EVIDENCE.md) identifies exactly what those checks cover and what remains untested.
- Collected fresh read-only [release provenance](RELEASE-PROVENANCE-20261119.md). The remote branches/deployments do not contain the complete reviewed local work. The new workflow has not run on GitHub. No external mutation or paid evaluation was performed.

## Required acceptance actions

| Gate | Ready to review | Required completion evidence |
| --- | --- | --- |
| SOT-M1-004 fictional question review | `.local-test/showcase-review-20261117/`: source PDF, student handout, separate proposed key, pending manifest; supplementary AI-assisted review | A human solves from the source first, then records reviewer identity and a decision/reason for every item. Keep `humanReviewed: 0` until actual decisions arrive. Subsequent app owner approval and current target binding remain distinct. |
| SOT-M1-003 two-course tutoring | `.local-test/study-quality-review-20261112-r2/`: 50 existing candidates and review files | Independently reviewed expected answers/citations/abstention/formula/unit/follow-up cases; freeze sources/questions/model/prompt versions before any paid comparison. Select actual conflicting passages where required. Retain every failed/rejected/retried result and actual or unknown cost. |
| SOT-M1-002/005 exact target and CI | Read-only provenance report plus locally verified isolated checks | Prepare/review the exact publication payload and target, obtain applicable commit/push/deployment authorization, then observe the resulting GitHub run and exact-target sign-in/two-account/source/worker checks. Current hosted readiness is not established by old deployment labels. |
| SOT-M1-006 lifecycle | Fresh local evidence matrix and prior disposable MySQL results, separately dated | Exercise each delayed worker across account deletion; settle identity-provider deletion/reconciliation and provider/object/vector/backup retention policy and evidence; verify account A deletion preserves B on the approved hosted revision. Existing orphan-object/reconciliation gaps remain open. |
| SOT-M1-007 accessibility/large course | Prior automated keyboard, desktop/mobile, graph and source-viewer cases; review sequence below | A named human records environment, input method, result and remaining failures on the intended target. Browser assertions are not screen-reader acceptance. |

The unexplained historical timing stall is still open. Existing phase diagnostics are ready if it recurs; additional successful reruns would not establish a cause. Do not change timeouts or label lower totals a product performance improvement without evidence.

## Manual accessibility and usability sequence

Record target URL/revision, browser/OS, viewport/zoom, assistive technology, reviewer/date, pass/fail and an issue reference per row. Keep private account details/screenshots outside Git.

1. Enter from welcome/sign-in and reach a course/assignment using only the keyboard. Check visible focus, navigation order and a useful route announcement.
2. Open the assignment workspace at desktop and narrow mobile widths, including enlarged text. Switch panels, expand instructions and confirm typed drafts/source choices survive ordinary navigation. Check that content and required controls remain reachable without horizontal page overflow.
3. Open a citation from the conversation and a suggested source from the source panel. Check physical page, visible source version/name, original PDF access, keyboard focus after the mobile panel switch, page-text access and a useful unavailable-source message.
4. Read a long response and a failed/retried request using a screen reader. Check busy/error/status announcements, disclosure names and whether the student can find the answer and recover without losing work.
5. Open practice, read labels/options/units, submit an incorrect answer, retry after a controlled failure, inspect history, and follow a profile concept into study. Check that provisional/unassessed/skipped/self-report meanings are understandable without relying only on color.
6. Inspect a large graph in list and graph views. Check keyboard concept selection/focus, bounded paging/expansion, evidence links and responsiveness. Test source withdrawal/failure recovery and verify old evidence is no longer presented as available.
7. Preview and explicitly confirm a planner action. Check date/minutes/confirmation labels, keyboard completion and replay behavior; no task should appear merely from reading a proposal.

## Development Summary

**Current milestone:** Master M1, open. SOT-M1-002/003/004/005/006/007 acceptance remains scoped and incomplete.

**Task completed:** Safe source explanation, offline supplementary question/key review, fresh local lifecycle slice and read-only release-provenance audit; concrete human/hosted acceptance handoff.

**Files changed:** New capability guide, showcase review checklist, lifecycle evidence matrix, release provenance and this handoff; planning index/progress/backlog/evaluation/check-log references. Existing runtime work is preserved.

**Implementation details:** No runtime behavior was changed. Existing source code, review packets, fixtures and service metadata were inspected; no generated answer was promoted to independent ground truth.

**Tests executed:** Seven existing lifecycle integration suites with clean copied sources/dependencies, temporary SQLite/local storage and mocked services, Node 22.23.2; offline source-hash/page/quotation and exact arithmetic checks; relative-document links and whitespace checks.

**Tests passed/failed:** Lifecycle 21 passed, zero failed/skipped. Source hash and 10 source quotations matched; six numeric keys and 13 vector expectations agreed. No new full-suite/build/browser/MySQL run is claimed; November 18 results retain their own date and scope.

**Security or architectural considerations:** No production configuration, app/schema/dependency change, provider/school write, paid request, commit, push or deployment. Read-only remote metadata does not grant future mutation permission. Private review details remain ignored.

**Known remaining issues:** Independent human labels, exact-target hosted acceptance, unpublished revision, actual new CI execution, manual accessibility, worker/delete interleavings, orphan reconciliation/provider/identity/backup retention and the historical timing cause remain open.

**Documentation updated:** Source-backed capability explanation and linked review/lifecycle/provenance/handoff records; master progress/backlog/evaluation and dated check log retain the remaining gates.

**Next recommended task:** Obtain actual independent question decisions and resolve the lifecycle acceptance/policy gaps; prepare a reviewed publication payload for applicable authorization before any remote code/configuration change. Do not start major adaptive runtime work while M1 gates remain open.
