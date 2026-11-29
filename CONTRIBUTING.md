# Contributing and reviewing

Start with the [reviewer guide](docs/REVIEWER_GUIDE.md), [architecture](docs/STUDYONTIME_ARCHITECTURE.md) and [prioritized backlog](docs/DEVELOPMENT_BACKLOG.md). Root [AGENTS.md](AGENTS.md) contains project-specific engineering constraints. Master milestones M1–M6 are separate from older platform/showcase phase numbers.

The [documentation index](docs/README.md) separates current guidance from archived plans. Use the [codebase map](docs/engineering/CODEBASE-MAP.md) to find the relevant service and existing test. Keep relative links correct when relocating documents.

## Local workflow

Use Node 22.23.2, run `npm ci`, and use `npm run dev:local` for fictional local data. No school account or provider credential is required for the isolated checks.

For a targeted change, use existing tests and the focused runner:

```bash
npm run engineering:focus -- tests/academic-evidence-contract.test.ts
```

This runs relevant isolated checks and is explicitly partial. After substantive implementation settles, run `npm run engineering:checkpoint`; schema/adapter changes also require the relevant separate disposable MySQL modes documented in the README. Preserve the existing deadlines, zero browser retries and failure evidence. Read the installed Next.js guides before framework changes.

## Pull requests

Describe the concrete problem and resulting behavior, relevant schema/security implications, tests actually run and remaining limitations. Keep changes bounded and group commits by purpose. Label controlled fixtures, live-model evaluation and hosted evidence separately. Update the current progress/backlog and consequential decisions when their contracts change.

Use fictional fixtures. Keep credentials, environment files, real course/student material, uploads, local databases and diagnostic artifacts out of Git. A document hash or test count is not a learning-quality result. AI can propose teaching; code enforces permissions, scoring, eligibility, budgets and persistence. Preserve explicit empty selections, original-content fallbacks and independent non-AI tracking.

Git publication does not authorize production configuration, migrations against a hosted account database, deployment, paid evaluation or unreviewed practice-package installation. Review those actions against the current task authorization and the existing release runbooks.
