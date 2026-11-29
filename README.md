# StudyOnTime

[![Checks](https://github.com/calmwa/StudyOnTime/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/calmwa/StudyOnTime/actions/workflows/checks.yml)

StudyOnTime brings assignment tracking, course materials and AI-assisted study into one workspace. The project explores how an end-to-end data platform can support useful tutoring while preserving student ownership, source provenance and explicit choices.

**Current status:** M2 learning-evidence engineering is complete locally. Human teaching review, live institution/hosted acceptance and retention decisions remain open. Adaptive tutoring, evaluated mastery and measured learning gains are future work. See the [review guide](docs/REVIEWER_GUIDE.md) for a short tour and the exact verification scope.

The [dependency review](docs/review/DEPENDENCY-REVIEW-20261129.md) records compatible security updates and remaining transitive advisories. This is a review candidate with open release gates.

## What is implemented

- **Assignment workspace:** owned Canvas courses/assignments, deadlines and grades; saved conversations, checklists, selected materials and original PDF pages.
- **Cited tutoring:** optional public web research with supplementary class context, concise answers or a student-selected detailed lesson, and distinct web/PDF/assignment references. Course evidence remains authoritative for instructor requirements.
- **Learning evidence:** reviewed practice, retrospective reasoning/help reports, explicit preferences, inspectable memory controls, and separately opted-in current assignment grade/feedback observations. Corrections/removal change future eligible context without rewriting official Canvas records.
- **Data and operations:** authenticated ingestion, versioned private documents, background preparation/retrieval, bounded AI usage, account isolation, export and deletion paths. Hosted operations and provider erasure still require separate acceptance.

These features have local implementation and controlled tests. Feature flags and external-service configuration determine what is available on a particular deployment. Current practice indicators are provisional; they do not establish mastery.

## Architecture

```mermaid
flowchart LR
    Canvas[Canvas APIs] --> Ingest[Authenticated ingestion]
    Upload[Selected course documents] --> Ingest
    Ingest --> SQL[(Owned records and source versions)]
    Ingest --> Objects[(Private originals)]
    Objects --> Workers[Background extraction and indexing]
    Workers --> Retrieval[Page-aware retrieval]
    SQL --> Context[Bounded private context]
    Web[Optional public topic research] --> Tutor[AI explanation]
    Retrieval --> Tutor
    Context --> Tutor
    SQL --> App[Assignment workspace]
    Tutor --> App
```

Next.js/React/TypeScript provide the application; Prisma/MySQL stores hosted records; SQLite supports isolated local development. Private S3-compatible storage holds originals. Inngest handles background preparation, with optional embeddings/vector retrieval. The concept graph uses existing relational records. [Architecture and trust boundaries](docs/STUDYONTIME_ARCHITECTURE.md).

## Try the local demo

Use **Node 22.23.2** from [.nvmrc](.nvmrc), then:

```bash
npm ci
npm run dev:local
```

Open `http://127.0.0.1:3001`. This path uses fictional local data and SQLite, with hosted credentials disabled. Optional AI uses local Ollama; unavailable AI preserves the original tracking/content views. A local demo does not exercise live Canvas, Clerk, hosted workers or paid model quality. Configure external services only through the [deployment overview](docs/operations/DEPLOYMENT.md).

## Verify the project

```bash
npx playwright install chromium
npm run engineering:checkpoint
```

The checkpoint runs isolated types/lint/unit/SQLite checks, direct compilation, active-feature browser tests and a separate release-off browser case. For Docker-based adapter validation, run these **separately**:

```bash
npm run check:legacy:mysql
npm run check:canvas:mysql
npm run check:study:mysql
```

Use `npm run check:ci:build` for compilation alone. **`npm run build` includes hosted configuration/database hooks** and is not the ordinary review command. Never point test launchers at an account database. [Verification method and limitations](docs/REVIEWER_GUIDE.md#verification).

## Start reviewing

| Interest | Entry point |
| --- | --- |
| Product, professor or demo review | [Reviewer guide](docs/REVIEWER_GUIDE.md) |
| Data flow and ownership | [Architecture](docs/STUDYONTIME_ARCHITECTURE.md) |
| Learning evidence and AI boundaries | [Evidence contract](docs/features/learning-evidence/STUDENT_LEARNING_EVIDENCE_CONTRACT.md) and [tutoring design](docs/AI_TUTORING_DESIGN.md) |
| Current results and remaining work | [Progress](docs/DEVELOPMENT_PROGRESS.md), [M2 closeout](docs/review/M2-ENGINEERING-CLOSEOUT.md) and [backlog](docs/DEVELOPMENT_BACKLOG.md) |
| Engineering tradeoffs | [Technical decisions](docs/TECHNICAL_DECISIONS.md) |
| Setup and contribution | [Contributing](CONTRIBUTING.md) and [documentation index](docs/README.md) |

## Repository layout

| Folder | Contents |
| --- | --- |
| [app/](app/) | Pages, layouts and authenticated API routes |
| [components/](components/) | Assignment workspace, tutor and evidence controls |
| [lib/](lib/) | Academic records, ingestion, retrieval, AI and ownership rules |
| [prisma/](prisma/) | Hosted MySQL schema, ordered migrations and adapter guidance |
| [tests/](tests/) | Unit, integration and browser checks with controlled data |
| [scripts/](scripts/) | Local development, isolated verification and operational tools |
| [docs/](docs/) | Current guidance, feature contracts, review evidence and a separate archive |
| [tooling/](tooling/) | Pinned developer tools and offline evaluation fixtures |
| [presentation/](presentation/) | Earlier editable class-preview slides |

The [codebase map](docs/engineering/CODEBASE-MAP.md) explains where to start inside each source folder. Framework configuration stays at the root so the documented commands continue to work.

## Publishing and the live site

**This is the public review repository.** Read-only Vercel inspection on November 29, 2026 found no project connected to `calmwa/StudyOnTime` in the checked team. The live project is connected to the separate `calmwa/canvas-update` repository, production branch `main`. Publishing here runs GitHub checks and does not update the live site under that configuration. Pushing to the live repository's production branch can deploy it. [Verified repository/deployment boundaries](docs/operations/DEPLOYMENT.md#repository-publication-and-live-deployment).

StudyOnTime is an independent student project and is not affiliated with or endorsed by Instructure or a university.
