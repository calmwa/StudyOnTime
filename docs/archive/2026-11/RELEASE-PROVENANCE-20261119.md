# Release provenance and exact-target readiness — November 19, 2026

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

Read-only metadata audit for SOT-M1-002/005. This does not approve publishing, deployment, configuration, paid evaluation, human question/key review or a release. No hosted application/database records, environment settings, Git refs or deployment aliases were changed.

## Observed revisions and targets

| Surface | Fresh observation | Implication |
| --- | --- | --- |
| Active local checkout | Branch `wip/study-buddy-background-imports`, HEAD `c96d7e7c7b2ded52eaf138d8e7ab7102c0bfa72d`; working tree is dirty | HEAD alone does not identify the tested working files. Current source must be reviewed/frozen before claiming an exact release revision. |
| Public repository main | `calmwa/StudyOnTime` main = `d98d87e0f567fcc3c90f964279630674ac2edaa7` | The public default branch is a separate older snapshot, not the current working checkout. |
| Published review branch | `showcase/stabilization-2026-11-16` = `fcae34e0d88407ee9d8ef5e8690930a2e31627d7` | This prior approved publication does not include later local work. No new push occurred. |
| Staging project | `studyontime-staging`, no Git repository link in project metadata | Public-branch pushes do not establish a staging deployment. Staging remains separate from the live project. |
| Selected staging Preview | `dpl_GhsSjhZwnCTr1p2YzyEeKEq5jxwu`, READY, [immutable deployment URL](https://studyontime-staging-9ymxpcfxc-calmwa.vercel.app); created November 13, 2026 | Metadata reports `c96d7e7...`, the development branch and `gitDirty:1`, while `gitSource` is null. It is an uploaded dirty snapshot; the commit label cannot prove it matches current tested bytes. It predates the later local profile/retention/rehearsal/CI work. |
| Live production project | `canvas-update`, Git link `calmwa/canvas-update`, production branch `main` | This is a different repository/project from the public review branch. Keep this live target out of a staging-only publication action. |
| Selected live production | `dpl_9PuHj7BhNih9ZXyWKtjFqfVw6XGB`, READY, commit `0805bb4357b84a9131db3cdd47a9f2bc47091828`, branch main; aliases include `studyontime.com` and `www.studyontime.com` | Fresh metadata is consistent with the previously recorded unchanged live deployment. READY is deployment status, not a fresh application-quality or authorization check. |

The staging project also has a historical canceled deployment marked target production; it is not the live `canvas-update` project. The current selected staging target above is Preview. Project names and target metadata must both be checked rather than treating any deployment labeled production as the student-facing site.

## Concrete local/public mismatch

The complete public review-branch Git tree was retrieved with `truncated:false`. These files exist locally but are absent from that published tree:

- `lib/study-source-catalog.ts`
- `lib/knowledge-mirror-profile.ts`
- `scripts/check-ci.cjs`
- `scripts/check-showcase.cjs`
- `tests/integration/showcase-practice.test.ts`
- `docs/DEVELOPMENT_PROGRESS.md`

The public review branch's `.github/workflows/checks.yml` blob is `ae1fee556363d3d2f2fb00d462f5a19ef6439db5`. The observed local file hashes to Git blob `86e42c4ca0fc60cf4cb4f27dd0c06f63af127250`. This is a point-in-time comparison while local work continues; it is not a commit or a frozen candidate manifest.

Therefore, local test passes must not be described as CI or hosted passes for the public branch or staging URL. The shared staging commit label and local HEAD are insufficient because both include uncommitted source snapshots from different times.

## GitHub CI observation

The review branch has one returned workflow run: [Checks #43930546684](https://github.com/calmwa/StudyOnTime/actions/runs/43930546684), event `push`, exact SHA `fcae34e0d88407ee9d8ef5e8690930a2e31627d7`, created November 16, 2026, status completed, conclusion **cancelled**. No successful run for the current local changes is established. Commit status entries were empty, and the branch's pull-request query returned no PRs. Cancellation is not evidence of an application failure or a successful CI gate; no cancellation cause is inferred.

The connector returned 404 for the private/live repository's main-branch API read, so its current GitHub branch ref was not independently established. The production deployment's source SHA above is verified through Vercel deployment metadata; it must not be presented as a fresh direct GitHub branch read.

## Access method, scope and limits

GitHub branch/tree/workflow/PR/status reads used the connected GitHub tools. Vercel MCP metadata calls returned scope 403. The tool's documented same-endpoint GET fallback succeeded through the existing authenticated Vercel CLI with the known team explicitly selected; no login, SSO authorization change, token retrieval or bypass was attempted. Only project/deployment identifiers, states, source refs, dates and aliases were retained. No environment value/decryption endpoint, deployment log containing secrets, private course content or signed access link was requested.

Project details, selected deployment details and a bounded recent history were read: five staging records (history has another page) and all three returned live-project records. This verifies the named selected/latest records, not every historical deployment. No fresh sign-in, two-account HTTP journey, source download/revocation, hosted worker delivery/signature/cron, database migration/status, real model answer, accessibility, load or deletion test was performed. Earlier completed setup remains historical evidence rather than a prerequisite assumed missing.

Redacted metadata artifacts are kept under ignored `.local-test/release-readiness-20261119/`. No credentials, environment values, student records or raw secret-bearing responses are retained in this report.

## Concrete next release preparation

1. Complete the current local engineering checks and independently review the pending question/source/key packet. Preserve synthetic fixture evidence as synthetic; do not mark it human-reviewed from software success.
2. Assemble an intentional public-safe candidate diff from the tested work, preserving dependency/branding/security choices and excluding private configuration/artifacts. Freeze its source manifest. Obtain applicable authorization before creating a commit/push; the earlier November 16 approval covered that earlier publication only.
3. Run the revised CI workflow on the exact candidate SHA and retain an actual successful run URL. A canceled old run and local checks do not satisfy this gate. A draft PR can make the reviewed delta concrete; none currently exists for the old review branch.
4. Prepare a staging-only deployment plan naming `studyontime-staging`, the exact source manifest/SHA and current Preview settings. Obtain applicable authorization before deploying or changing hosted configuration. Do not target `canvas-update`, promote an alias or change the live branch.
5. After the approved staging deployment, pin its immutable deployment URL and source identity, then perform the authorized sign-in/two-account/private-source/update/withdrawal/worker/lifecycle/manual checks and bounded human-reviewed teaching evaluation. Only then assess the remaining release gates. No current authorization for paid/provider or real-account mutation is inferred here.

The earlier 86-second rehearsal timing anomaly remains unproven in cause. This audit did not rerun timing or use deployment READY status to explain it. See [CI isolation and timing](../../engineering/CI-ISOLATION-AND-TIMING.md), [progress](../../DEVELOPMENT_PROGRESS.md), [backlog](../../DEVELOPMENT_BACKLOG.md) and [evaluation](../../EVALUATION_PLAN.md).
