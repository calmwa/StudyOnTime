# StudyOnTime

StudyOnTime is a class project exploring an end-to-end cloud data platform for context-aware academic support. It brings Canvas course and assignment information together with accessible course documents in an assignment-centered study workspace.

The application connects to Canvas APIs, stores academic records and source metadata in a relational database, and supports private object storage for original documents. Asynchronous workflows import and process course materials, including text extraction and page-aware segmentation for PDFs. Retrieval-augmented study conversations can answer questions from selected course sources and link citations back to document pages. Authentication, tenant-scoped access checks, source-version tracking, retry and recovery workflows, and bounded AI usage are built into the platform.

This repository contains the application, database schema and migrations, workflow code, and automated tests. External services and feature flags are required for some capabilities; the presence of code does not mean every service is deployed or enabled. Evaluation is planned. The checked-in evaluation fixtures are fictional and do not establish model quality or results on authorized course materials.

StudyOnTime is an independent student project and is not affiliated with or endorsed by Instructure or any university.

## Requirements

- Node.js 22.13 or later in the 22.x line
- npm

## Local setup

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and set only the values needed for the features you want to run. Keep real credentials out of Git.
3. Start the development server with `npm run dev` and open `http://localhost:3000`.

Some features require external services and credentials. The local demo and hosted configuration have different requirements; see [deployment documentation](docs/DEPLOYMENT.md) before configuring a deployment. Never use real student records in a public demo.

## Project layout

| Path | Contents |
| --- | --- |
| `app/` | Next.js routes and API endpoints |
| `components/` | User interface components |
| `lib/` | Application services and domain logic |
| `prisma/` | Database schema, migrations, and certificate setup notes |
| `scripts/` | Development, migration, and service-check commands |
| `tests/` | Unit, integration, and browser tests |
| `presentation/` | Editable project preview slides |
| `docs/` | Public technical documentation |

## Class project preview

Download the [editable StudyOnTime project preview](presentation/StudyOnTime_Project_Preview.pptx). Replace the `[Your Name]` placeholder on slide 1 before presenting.

## Useful commands

- `npm run dev` — start the development server
- `npm run lint` — lint the source
- `npm run typecheck` — check TypeScript types
- `npm test` — run unit tests
- `npm run test:integration` — run integration tests
- `npm run prisma:validate` — validate the Prisma schema

Some integration, browser, database, and deployment checks need local services or environment variables. Review the relevant script and documentation before running them.

## Documentation

See [the documentation index](docs/README.md) for the architecture, data model, evaluation notes, deployment overview, and feature documentation.

## Showcase stabilization branch

See [the stabilization notes](docs/SHOWCASE-STABILIZATION.md) for the current course-study workflows, controlled validation and remaining educational/hosted gates. This branch is a review candidate; it does not enable or deploy the live service.
