# Public-safe practice review and local showcase rehearsal

Updated November 18, 2026; preparation began November 17. SOT-M1-004 under master M1 foundation/reliability. This prepares reviewable fictional material and a controlled software rehearsal. Human content/key review, actual-model quality and hosted acceptance remain separate gates.

## Implementation plan

- **Objective:** make the complete coursework → cited tutoring → reviewed practice → provisional profile → confirmed planner journey repeatable without a school account, provider charge or real student evidence.
- **Files/reuse:** original draft data in `tests/fixtures/showcase-practice.ts`; offline preparation CLI; isolated `check:showcase` launcher; authenticated integration rehearsal; existing PDF fixture, Canvas/upload/workspace/source/extraction/review/practice/graph/handoff/checklist/task handlers. Add package commands and update progress/evaluation/backlog/check log.
- **Changes:** export a five-page original fictional source, student questions, separate worked answer-review sheet and pending-review manifest; test actual owner preview/approval and practice APIs in a temporary synthetic account; assert all four profile categories plus replay/source withdrawal and planner confirmation.
- **Migration/dependencies:** none. Do not add app data models, new AI calls or services. The launcher strips inherited service settings and uses a temporary working/storage directory and SQLite.
- **Security/provenance:** preparation creates a new private directory physically beneath `.local-test`, refuses overwrites/path escapes and never loads account env or touches an application database. The exported drafts have no user/course/rubric approval IDs. Only the disposable test constructs a synthetic fixture approval; this is not a human review. Keep source/version/owner boundaries and explicit source/planner choices intact.
- **Acceptance/tests:** exact authored PDF pages/quotes, six distinct drafts and independent expected score vectors; output disclosure/hash/modes and overwrite/symlink refusal; one-command offline integration with score/key hiding, 3 distinct successes, wrong/incomplete/unassessed separation, idempotent retry, no unintended generation, actual PDF bytes, owner isolation and source withdrawal. Run focused/full relevant units/integrations, types/lint and report limits. Human review remains pending even after software passes.

## Content and expected demonstration

All values are hypothetical. One fictional mechanics assignment uses four concepts: Unit consistency, Axial stress, Axial strain and Force equilibrium. Six draft items include three distinct unit conversions, a stress calculation, a two-part strain item and a different stress follow-up. The initial mechanical rehearsal attempts only the first five: three correct unit items → provisional practice strength; wrong stress → review; partly answered strain → building evidence; equilibrium with no attempt → not assessed. The sixth item is available for later human-reviewed follow-up and does not certify independent retention.

The question keys/worked arithmetic and synthetic answer vectors are proposed expectations, not human-approved gold labels. A wrong final stress result does not establish a particular misconception. Presenter/team, university contact and presentation date remain placeholders.

## Commands and produced files

Use the supported Node from `.nvmrc` (22.23.2). Preparation accepts only a new output directory under `.local-test`; nested parents must already exist. It refuses overwrite, traversal and physical symlink escapes.

```sh
npm run prepare:showcase -- --out-dir .local-test/showcase-review-NEW
npm run check:showcase
```

Preparation creates seven private files: `source.pdf`, `assignment.md`, student `questions.md`, separate `answer-review.md`, `drafts.json`, `review.json` and `REHEARSAL.md`. The source is original/public-safe, but answer keys are separated for independent review. The manifest binds its SHA-256 and physical pages and retains `synthetic:true`, `humanReviewed:0`, `approval:pending`, zero application writes/provider calls and no release approval. Directory mode is 0700 and files are 0600.

The no-argument rehearsal launcher accepts no target, account, database URL or provider configuration. It strips inherited service settings and Node preload options for the child, uses a temporary working/storage/SQLite directory, and resolves only the existing checkout's dependencies and tsconfig. Both the original combined workflow and new practice/profile journey run through real handlers with controlled services. Temporary data is removed. The child’s dependency search path lets the existing cwd-based PDF worker resolver work without using the application working directory for uploads.

Successful output includes a synthetic diagnostic with 13 checked mechanical vectors, five fixture attempts, one concept per profile category, one confirmed task and zero live provider calls. Reviewer and student fixtures are separate so five preview/approve pairs fit the existing request budget without resets or production-policy changes. The sixth draft is checked mechanically but not provisioned/attempted in the initial journey.

## Human review and release boundary

Review source accuracy, simplified assumptions, wording, units, score rules, concept alignment, physical page/quotation and whether the profile descriptions are fair. Record reviewer, decision and notes separately for each item. Do not provision unreviewed draft files into a real account. Preparation does not create approved `practice-package-v1` files; actual target-specific binding/owner preview/approval follows the existing [practice review](../features/knowledge-mirror/KNOWLEDGE_MIRROR_OWNER_REVIEW.md) workflow after human review and applicable authorization.

First solve the student handout from the PDF without consulting the reviewer sheet; then inspect the proposed answers and record actual reviewer decisions in `review.json`. These files do not provision anything, and the controlled software command uses versioned fixtures rather than edited review files. Numeric/mixed drafts require deliberate current source/assignment/concept binding through the existing package authoring and owner-preview workflow; the older choice-only binding CLI does not automatically convert them.

The software rehearsal uses controlled Canvas/model responses and deliberately synthetic fixture attempts in temporary storage. It invokes the stored extraction worker directly; local Inngest transport has a separate diagnostic. Success is integration evidence, not real Canvas availability, actual tutoring correctness, observed student learning or production release approval.

## November 17–18 executed evidence

The prepared local bundle is `.local-test/showcase-review-20261117/`: five physical source pages, six draft questions, 13 vectors and zero human approvals. The fresh command passed both combined workflow cases. The extended case verifies actual authenticated preview/approval/catalog/submission/history APIs, private key hiding, replay, all four profile categories, provisional-only progress, actual original PDF bytes, cross-user denial, preserved empty selections, planner preview/confirm/replay and source-withdrawal fencing. Two preparation tests passed output hash/page/quote/content/mode checks and refusal of overwrite/path/symlink escape without services or application writes.

Full units: 152 passed. Full integration inventory: 64 passed, four explicit opt-in skips, zero failures. Type checking, focused ESLint and whitespace checks passed. No browser, MySQL or production-build rerun was needed for these fixture/tooling-only changes; the previous November 17 runtime checks remain separately dated evidence.

Timing remains an open harness observation: the direct controlled command completed in 3.87 seconds, while the final npm invocation took 88.91 seconds with the original workflow case accounting for 86.70 seconds; the new practice case stayed around two seconds. The full integration suite took 140.24 seconds. No cause or latency improvement is established. These include test startup/environment effects and are not hosted tutor response benchmarks. Investigate stage timings under SOT-M1-005 before treating command-duration stability as accepted.

Retained initial failures: the temporary cwd initially could not resolve the PDF worker (422); the launcher now supplies the explicit checkout dependency search path. The next run rejected overlong fixture quotations against the existing 160-character compact-extraction policy; shortened the authored quotations while preserving source rules/units. No application validator was relaxed. Independent preparation-test harness guards initially blocked tsx compiler/Unix IPC; the final guard allows only its local temporary IPC and still blocks service networking. See [the check log](../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md) and [progress](../DEVELOPMENT_PROGRESS.md).
