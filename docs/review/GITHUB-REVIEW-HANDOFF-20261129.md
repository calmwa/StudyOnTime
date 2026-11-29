# GitHub review handoff — November 29, 2026

The owner requested organized GitHub publication for industry and professor review. This authorizes the review commits/push described here; it does not authorize production configuration, a live deployment, hosted database migrations or a merge into the live repository.

## Bounded publication plan

1. Use the established public review repository, `calmwa/StudyOnTime`, and a new `review/m2-learning-evidence-20261129` branch from its current main. Preserve the active development checkout and existing public presentation/documentation. Do not push to the private/live `calmwa/canvas-update` remote, rewrite history or change repository visibility.
2. Assemble a public-safe source snapshot of the current app, tests, migrations, developer tooling and engineering contracts. Exclude account environment/data, credentials, uploads, private diagnostics, nested repository copies, vendored agent packages and research PDFs. Inspect the actual candidate tree rather than relying on ignore rules alone.
3. Add a concise reviewer entry point: current purpose/capabilities, architecture, reproducible local demo/check commands, source reading order, limitations, migration boundaries and contribution/review guidance. Preserve implemented-versus-proposed and local-versus-hosted distinctions. Fresh audit findings additionally justify [bounded compatible dependency maintenance](DEPENDENCY-REVIEW-20261129.md); no new feature, service, pricing, mastery claim or major-version migration is part of this handoff.
4. Group commits by foundation/workspace, research/UI, learning evidence, developer CI and reviewer documentation, keeping tests with their related changes where practical. Keep the final commit tree equal to the reviewed candidate manifest.
5. Verify the exact public candidate with the maintained isolated checkpoint and relevant disposable MySQL modes. Check links, whitespace, sensitive-path/content findings and local-source parity. Fresh install/CI evidence must be distinguished from earlier November 27 results. Preserve failures and use unchanged limits/retries.
6. Push the review branch and open a pull request with the concrete behavior, migration and validation details. Observe actual GitHub checks for that SHA; do not describe queued/cancelled checks as passing. Do not request individual reviewers or send messages without an explicit instruction.

## Acceptance and implications

Affected files are the existing app/schema/tests/tooling/docs plus README, documentation index, reviewer/contributor guidance, PR template and publication ignore rules. Additive app migrations are published for review and applied only to disposable databases during verification. Production build hooks are excluded from compilation checks. The review branch is code publication, not a release or hosted migration.

No additional skill is necessary for this task. The installed project workflow, frontend/testing guidance and connected GitHub tools cover it. OpenAI's optional `security-best-practices` skill is relevant to a separately requested framework security review, not a prerequisite or substitute for the publication audit. Its official source and directory listing were checked November 29; it was not installed.

## Execution record

The public candidate is assembled and locally verified. The publication target is [calmwa/StudyOnTime](https://github.com/calmwa/StudyOnTime), branch [`review/m2-learning-evidence-20261129`](https://github.com/calmwa/StudyOnTime/tree/review/m2-learning-evidence-20261129), based on public main `d98d87e0f567fcc3c90f964279630674ac2edaa7`. The private development checkout and live repository are preserved separately. The branch contains the current work plus the public adaptations below; it is not a claim that the development checkout, public main and deployed site have identical bytes.

This document is frozen with the candidate. Publication confirmation, the final head SHA and actual GitHub Actions results belong to the pull request's description/Checks tab and the owner-local final record, rather than rewriting a tested commit to cite its own future workflow run.

## Commit reading order

| Group | Purpose |
| --- | --- |
| Data/services | Current owned study context, research, learning evidence, academic observations, lifecycle controls and additive schema support |
| Student interface | Assignment/course workspaces, original sources, detailed lessons, thinking states and collapsed evidence/preferences/practice controls |
| Engineering tools/CI | Isolated code/build/browser/database checks and pinned optional developer tooling |
| Tests | Actual handlers, ownership/currentness, correction/removal, worker/account lifecycle and responsive/calendar cases |
| Dependency maintenance | Compatible Next/sharp/Effect and transitive fixes, with remaining advisories explicitly retained |
| Reviewer documentation | README, architecture/status/evidence contracts, review guide, contribution/PR guidance, changelog and publication hygiene |

The complete series is the review unit; final-head checks establish acceptance, not an assertion that every intermediate commit has separately run the entire matrix.

## Fresh November 29 verification

| Check | Result |
| --- | --- |
| Fresh install | `npm ci` succeeds with Node 22.23.2/npm 10.9.8 and the published lockfile; deprecation/audit warnings remain recorded |
| Focused calendar regression | Types/full lint and 7 browser cases pass after making the empty-current-week and actual-assignment-week assumptions explicit |
| Full isolated checkpoint | All nine stages pass: types, full lint, **189 units; 128 integration passes/four explicit database-mode skips; Prisma generation/direct compilation; 75 active browser cases and one release-off case** |
| Separate disposable MySQL | **Legacy 1/1, Canvas 2/2, study 81/81** pass on separate generated loopback-only databases; migration deploy/repeat/status and study synthetic account/session/history restore pass, with resources cleaned |
| Dependency inventory | Next/eslint 16.4.5, sharp 0.35.6, scoped Effect 3.22.1 and top-level Zod 4.6.7 installed. Final audit: **0 critical, 2 high, 5 moderate affected entries**; [remaining paths and required follow-up](DEPENDENCY-REVIEW-20261129.md) |
| Publication hygiene | Candidate paths/content, configured-secret comparisons, fictional identities, private-artifact links, relative links, YAML and whitespace checked; code/config hashes frozen outside Git |

Initial checkpoint evidence is retained: 189 units, 128 integrations and compilation passed, while **72/75 browsers** passed and three failed because they assumed the next due assignment must be in today's week. November 29 is a Sunday; the actual current week had no matching item. The overview regression now explicitly covers an empty current week and selects a populated week, while the public demo follows the calendar to the named assignment. No timeout, retry, scoring rule, source permission or assertion was weakened. The focused and final full runs pass on the patched candidate. Existing lint/PDF compilation warnings and package deprecations remain visible.

All school/model/vector responses are controlled fixtures; SQL/storage use disposable synthetic data. These checks do not establish real Canvas visibility, hosted worker transport, human teaching/citation quality, real-device accessibility, learning gains, provider erasure or production load behavior. GitHub CI is separate evidence and must be read against the exact PR head/merge source. No working account database, paid model or live school request was used.

## Public source adaptations and exclusions

- Preserve the public project's existing StudyOnTime branding/metadata and fictional demo identity instead of reintroducing a university email from older development seed code.
- Exclude nested repository copies, installed/vendored agent packages, research PDFs, private operational notes, all account environment/data, uploads and diagnostic artifacts. Preserve the previously published class-preview presentation.
- Replace private worksheet/operational links with explicit owner-local labels and repair stale relative documentation links. Historical inline diagnostic paths are references to retained private evidence, not shipped artifacts.
- Use PR/main/manual CI triggers with read-only contents permission and a PR/ref concurrency group. The same full jobs and limits remain; feature-branch push plus PR does not duplicate the entire suite. A newer run can supersede an older run in the same group.
- The compatible dependency fixes are part of this review branch; they do not apply packages, migrations or settings to a running deployment.

## Remaining acceptance

SOT-M1-008 dependency compatibility/security acceptance, independent source/question/teaching review, exact hosted/auth/source/worker journeys, manual accessibility, durable cross-store deletion and provider/backup/identity/retention evidence remain release gates. M2 local engineering stays complete; M3 adaptive teaching is not implemented by this publication. The user authorized GitHub review publication, not a main-branch merge, production enablement or deployment. The optional security skill was researched but not installed.

Detailed private records use the `github-review-*20261129*` prefix under the owner's ignored local artifacts, including the final source/commit/PR/check record. They are deliberately absent from the public repository.

## Subsequent documentation organization

The owner requested a coherent default-branch review surface after the original candidate publication. [Topic organization and acceptance](../engineering/REPOSITORY-ORGANIZATION.md) preserves the runtime snapshot while moving deeper documents, shortening current guidance and retaining dated failures in an archive. [Current progress](../DEVELOPMENT_PROGRESS.md) links the verified original runtime CI; the PR Checks tab owns subsequent commit-specific results. Fresh read-only [deployment inspection](../operations/DEPLOYMENT.md#repository-publication-and-live-deployment) distinguishes public source publication from the separate live repository. This follow-on does not deploy or close release gates.
