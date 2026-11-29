# M1/M2 — what is done, what you need to do

November 19, 2026. This is a concrete handoff, not a declaration that M1/M2 or production release is complete. The [milestone planner](../STUDYONTIME_MASTER_PLAN.md), [closeout](../archive/2026-11/M1-CLOSEOUT-AND-M2-START.md) and [tutoring integration](../features/learning-evidence/M2-TUTOR-CONTEXT-INTEGRATION.md) retain the implementation and evidence boundaries.

## What engineering can handle

The initial student-context projection and private tutor adapter, scope/currentness/privacy tests, usage accounting, MySQL test registration and documentation are engineering work. You do not need to edit application code, seed student attempts, configure a second database, train a student model or redo existing staging/course/owner setup. Final dated results belong in [the check log](../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md).

The connected persistent assignment/course tutor can use relevant provisional reviewed-practice signals and explicit difficulty under its existing selected sources. The new summary omits private keys/raw answers and structured record identifiers; it is supplied only to final private synthesis, with no learner snapshots in saved/client fields. Public search/topic planning receive none of it. The ephemeral dashboard panel still has no new Knowledge Mirror context because it lacks an explicit learner source-selection contract. No independent learning-quality claim follows from controlled tests.

## 1. Recover local Docker for the remaining MySQL checks

**What I tried:** Docker Desktop/backend processes and the local socket exist, but an explicit local-socket server-info request and one exact-container cleanup request both timed out after five seconds. No MySQL migrations/tests executed. I did not restart Docker because that can interrupt unrelated local containers. Evidence: `.local-test/docker-m1-m2-IdTSFx/`.

1. Open Docker Desktop from Applications. Check whether its engine finishes starting or remains stalled.
2. If it is stalled, save any work using other local containers and decide whether to restart Docker Desktop. This is a local machine recovery step, not a production configuration change.
3. In Terminal, enter this checkout and activate the supported Node version. If your shell uses nvm:

   ```sh
   cd '/Users/essey/projects/canvas update'
   nvm use
   node --version
   docker info --format '{{.ServerVersion}}'
   ```

   `.nvmrc` requests Node 22.23.2; the project supports Node >=22.13 and <23. If nvm is not installed, use your existing Node manager to select that version; installing a different manager is not required. If Docker still hangs, press Ctrl+C and address the engine before continuing.

4. Once Docker responds, remove only the leftover generated test container:

   ```sh
   docker rm --force --volumes study-mysql-6d4d3578-4221-45f4-ae78-b8ebe7f92626
   ```

   “No such container” means it is already absent. Do not remove unrelated containers or volumes.

5. Run the guarded disposable study suite:

   ```sh
   npm run check:study:mysql
   ```

   It creates its own generated-credential loopback database and includes the new lifecycle/context/tutoring fixtures once registered. Do not supply a working account database URL or use `npm run build` to run it. Preserve the result and verify fixture cleanup. Canvas and legacy MySQL modes are separate commands if their fresh acceptance is needed.

6. Send the success/failure summary, or simply tell me Docker is healthy and I can run the tests. You do not need to diagnose SQL or rerun the same failed setup repeatedly.

## 2. Make the six real human demo-review decisions

I already checked the source hash/pages/quotations and proposed arithmetic using supplementary AI-assisted analysis. I cannot turn that into an independent human review or invent your decisions.

1. Open the fictional source PDF (owner-local artifact; excluded from Git), assignment (owner-local artifact; excluded from Git) and student questions (owner-local artifact; excluded from Git). Work through the six items before consulting the proposed key.
2. Open the proposed answers (owner-local artifact; excluded from Git). Check assumptions, physical page support, units, accepted input notation, criterion weights and concept mapping.
3. Fill the six-item response worksheet (owner-local artifact; excluded from Git), or reply with reviewer name plus one accept/revise/reject decision and rationale for each item. That vocabulary is a manual review convention; no existing machine parser/approval enum consumes it.
4. I can record your actual responses in a protected new review copy, compute completed-review counts, resolve revisions and prepare the next source-bound owner preview. You do not need to edit JSON counters. A completed review includes an actual revise/reject decision, not only accepted items.

The original `review.json` remains `humanReviewed:0`, `approval:"pending"`, `releaseApproved:false` until real decisions arrive. Content review is separate from authenticated app owner approval and release approval. Several answers are worked in the source; this is a guided software demo, not an independent learning/retention test.

## 3. Review the existing two-course tutoring cases for product acceptance

1. Reuse `.local-test/study-quality-review-20261112-r2/`; its private `cases.json`, `QUESTIONS.md`, `RESPONSE-REVIEW.md` and source/graph review files already exist. Keep this material outside Git. Do not regenerate the dataset because labels are missing.
2. A suitable human reviewer should read each case and its actual material. You can reply in plain text with case number, reviewer, expected answer, source/page expectations and rationale; I can encode those real decisions into a protected new copy. If you prefer editing JSON, the fields are `review.reviewer`, `review.expectedAnswer`, `review.expectedCitations` and `review.notes`, with `review.status:"reviewed"` only after real review. This is a manual convention, not an app import command. A reviewed empty citation list `[]` can be appropriate for abstention/hypothetical arithmetic; `null` still means no reference was supplied.
3. Choose actual pairs of conflicting passages for the two cases whose reference has `needsReviewerPassages:true`; identify source versions and physical pages. Check concept mappings and the one candidate relationship's type/direction separately from quotation matching.
4. Define and label quick-answer, detailed-lesson and follow-up expectations before freezing the protocol. The current 50 candidates are 20 conceptual, 10 source-location, 8 course-requirement, 6 missing-evidence, 4 hypothetical-calculation and 2 conflict cases. There are no explicit follow-up cases in that manifest; do not call its mix the completed original follow-up/multipart evaluation protocol.
5. Send the reviewed packet location/summary and any disagreements. I can validate references/coverage/versions and prepare the bounded actual-model evaluation. There is no existing runner that consumes these 50 tutor cases; `check:knowledge-mirror:practice-evaluation` is a different rubric dataset and is not the command for them.
6. Before any paid run, choose a maximum total spend and the intended evaluated modes. I will prepare a concrete run plan/runner, account for all calls including failures, and obtain applicable approval before execution. Do not paste service credentials into the review packet or conversation.

These cases remain pending and unexecuted until independently reviewed and actually evaluated. Human labels cannot be supplied by another unreviewed model's answer.

## 4. Decide the product's remaining retention behavior

Read [the prepared retention inventory and policy choices](../operations/M1-RETENTION-DECISIONS.md). It separates current application behavior, unknown provider/account facts, missing cleanup engineering and owner policy decisions.

1. “Delete data” currently removes application data while retaining the authentication login. That existing behavior remains in place without a new decision. Tell me only if you want a separate account/login-deletion feature; it needs its own workflow.
2. Review the inventory's four proposed first-release positions. Approve or amend the new policy choices, including whether a minimal content-free deletion receipt is acceptable and the recovery-versus-retention tradeoff. Existing restrictions on per-student training remain in force; public provider defaults do not verify this account's controls.
3. I will return verified available log/worker/backup settings and their recovery tradeoffs before asking for final numeric durations, then implement/test the chosen lifecycle/correction behavior. You do not need to research providers, write deletion code, manually clean private objects/vectors or invent provider erasure promises.

## 5. Approve and review the exact demo/product target when ready

1. The current working code is not all published or deployed. I will prepare the exact candidate diff/source manifest and a staging-only publication plan before requesting permission. You only need to review that concrete result, not perform Git or deployment work yourself.
2. Any approval must name the intended review branch and staging project `studyontime-staging`; the live `canvas-update` project/production aliases/configuration remain outside that action. No new commit, push, migration, configuration change or deployment is authorized by this guide.
3. After an approved deployment, use its pinned preview URL and sign in yourself if the authentication flow needs your interaction. Engineering can then run the authorized two-account/private-source/source-change/worker/deletion checks. Existing staging owner/course setup and previously installed packages do not need to be repeated by default.
4. Perform the human accessibility journey on that exact revision: navigate using Tab/Shift+Tab/Enter/Escape; open assignment instructions and a citation; return to Chat and reopen it; add a review draft; inspect practice/profile; preview/confirm a task. Try narrow mobile layout and enlarged text, then repeat with a screen reader. Record what you could not reach/understand, with browser/OS/viewport/screen-reader details.
5. Send pass/fail observations and specific problems. Automated focus/browser checks are already useful evidence, but I cannot manufacture your assistive-technology usability observations or treat an old hosted revision as acceptance for new code.

The latest local browser sweep also has unresolved timing: 58/61 passed with three timeouts, then a focused seven-case run recovered those three but timed out in a different case after a 127-second API GET returned 200. Traces contain long request/action gaps, not a reproduced failed source/focus assertion, and do not establish their cause. Engineering retained them and stopped retries without raising timeouts. Once the local engine/environment is recovered or a concrete candidate is approved, engineering will use stable candidate CI/hosted checks or targeted timing instrumentation; you do not need to change test code to force a pass.

## What remains engineering work in M2

Official numeric grade context, authorized instructor-feedback ingestion, worked steps/assistance/independence, detailed correction/exclusion/persistence, goals/preferences and the editable-memory interface still have separate backlog tickets. You are not being asked to implement these. The new private teaching context is a scoped M2 integration, not a claim that all M2 or the eight complete AI workflows are done. See [the backlog](../DEVELOPMENT_BACKLOG.md) and [simple status](../product/DEMO-AND-PRODUCT-STATUS.md).
