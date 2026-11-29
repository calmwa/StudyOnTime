# Codebase map

StudyOnTime is one application. Routes handle authentication and request validation; domain services enforce owned state and lifecycle rules; the interface composes the assignment workspace. The [architecture](../STUDYONTIME_ARCHITECTURE.md) explains trust boundaries and the [reviewer guide](../REVIEWER_GUIDE.md) suggests review questions.

## Application and data

| Location | Responsibility | Useful starting point |
| --- | --- | --- |
| [app/](../../app/) | Server pages/layouts and HTTP API boundaries | [API routes](../../app/api/), [Canvas sync](../../app/api/canvas/sync/route.ts) |
| [components/](../../components/) | Student interactions, source panels and evidence controls | [Study workspace](../../components/StudyWorkspace.tsx), [memory](../../components/StudentMemoryPanel.tsx), [academic evidence](../../components/AcademicEvidencePanel.tsx) |
| [lib/](../../lib/) | Owned records, ingestion, AI/retrieval, scoring and lifecycle | [Canvas](../../lib/canvas.ts), [retrieval](../../lib/study-retrieval.ts), [learner projection](../../lib/student-learning-context.ts), [private prompt](../../lib/student-learning-prompt.ts) |
| [prisma/](../../prisma/) | Hosted schema, adapter setup and additive migration history | [Schema](../../prisma/schema.prisma), [ordered migrations](../../prisma/migrations/) |
| [proxy.ts](../../proxy.ts) | Request/auth entry behavior | [Server auth helpers](../../lib/auth.ts) |

## Verification and tooling

| Location | Responsibility |
| --- | --- |
| [tests/](../../tests/) | Unit contracts and tooling regressions |
| [tests/integration/](../../tests/integration/) | Actual handlers/adapters with synthetic owned data and controlled external responses |
| [tests/browser/](../../tests/browser/) | Maintained Playwright student workflows, responsive states and automated accessibility |
| [scripts/](../../scripts/) | Local launchers, isolated checks, disposable migrations and operational utilities; commands are named in [package.json](../../package.json) |
| [tooling/](../../tooling/) and [.codex/](../../.codex/) | Pinned development/browser tools and offline fixtures; not new runtime services |
| [.github/](../../.github/) | PR template and four-job isolated CI; no deployment workflow |
| [docs/](../README.md) and [presentation/](../../presentation/) | Current guidance, deeper contracts, historical evidence and the earlier preview deck |

Representative checks include [academic evidence](../../tests/integration/academic-evidence.test.ts), [practice lifecycle](../../tests/integration/practice-lifecycle.test.ts), [held tutor/context changes](../../tests/integration/student-learning-tutoring.test.ts) and [account/worker deletion](../../tests/integration/account-worker-lifecycle.test.ts).

Framework/configuration files remain at the root, where Next.js and the existing commands expect them. Source folders already follow their framework/domain roles; documentation cleanup does not move application modules or change imports. Local databases, account credentials, course files, installed skills and diagnostics stay outside Git.

Use [Contributing](../../CONTRIBUTING.md) and [CI isolation](CI-ISOLATION-AND-TIMING.md) for safe commands. `npm run build` includes hosted hooks; use the isolated compilation command during review.
