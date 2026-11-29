# Public repository organization

November 29, 2026. Scope: make the current public StudyOnTime source easy to review through its default repository link, while preserving application behavior and the separate live deployment.

## Bounded plan and acceptance

- Improve the root overview, reviewer path and source-folder descriptions.
- Move 61 detailed documents into product, features, engineering, operations, review and historical archive folders; retain stable core context paths used by engineering tools.
- Replace cumulative current progress/evaluation/architecture pages with concise current guidance; preserve their preceding versions and failures in dated historical snapshots.
- Rebase and verify relative Markdown links, including links from repository instructions and contributor guidance.
- Preserve application, tests, package/lockfile, migrations, deployment configuration and asset hashes. No dependency, schema, hosted-data or production-setting change belongs to this cleanup.
- Run supported-runtime context checks and the full isolated checkpoint; verify commit-specific GitHub checks before default-branch publication.

## Review surface and deployment

The root [README](../../README.md), [reviewer guide](../REVIEWER_GUIDE.md), [documentation index](../README.md) and [source map](CODEBASE-MAP.md) are the primary entry points. The archive is explicitly historical; feature-specific phase numbers and dated results do not override current M1–M6 status.

Read-only Vercel inspection confirmed the live project tracks the separate `calmwa/canvas-update` repository's `main`, with no project connected to the public repository in the checked team. [Deployment evidence and caveats](../operations/DEPLOYMENT.md#repository-publication-and-live-deployment). The cleanup publishes no private material, credentials, diagnostics or local account data.

## Verification record

The [publication handoff](../review/GITHUB-REVIEW-HANDOFF-20261129.md) records the original full runtime and database checks. Documentation-only acceptance passed offline relative-link/anchor validation across 92 Markdown files, unchanged hashes for all 495 non-Markdown files, context-tool routing and a fresh full isolated checkpoint. The checkpoint passed types, lint, 189 units, 128 integrations/four database opt-in skips, direct compilation, 75 active browsers and one separate release-off case. The existing lint/PDF warnings remain. No new test policy, retry or deadline change was introduced. GitHub's [workflow history](https://github.com/calmwa/StudyOnTime/actions/workflows/checks.yml) supplies the exact publication commit results. Detailed local records are private and excluded from Git.

M2 remains locally complete; dependency, human, hosted, accessibility and retention release gates remain open. Cleaning and publishing source does not close them or enable M3 behavior.
