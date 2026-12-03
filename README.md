# StudyOnTime

StudyOnTime is an assignment-first study workspace for keeping course work, class materials, and study activity together. It combines assignment tracking with optional, source-aware tutoring and a provisional view of reviewed learning evidence. The project preserves student choices and useful non-AI workflows when an external service is unavailable.

## Keep Up

Keep Up brings owned Canvas courses and assignments, deadlines, checklists, saved study sessions, and selected class materials into one workspace. Grade simulations and study tracking are separate from official Canvas grades and submissions. Canvas access requires a student's own authorized connection; the application does not submit coursework.

## Study Buddy

Study Buddy answers questions from the student's selected, current class materials and can optionally provide general topic research. It distinguishes class and web references, links document citations to their source pages, and treats course material as authoritative for instructor requirements. Students choose whether to request concise help or a detailed lesson. Empty source selections stay empty, and original assignment and tracking views remain available when AI is off or unavailable.

## Knowledge Mirror

Knowledge Mirror organizes reviewed practice, student-reported work and assistance, and course concept/source links into inspectable, provisional evidence. Students can review relevant context, set goals, and exclude concepts. Corrections and removals affect future eligible context without rewriting official grades or archived attempts. These indicators do not establish mastery, independent performance, or learning gains.

## Architecture

```mermaid
flowchart LR
    Canvas[Authorized Canvas connection] --> Sync[Owned course and assignment sync]
    Files[Student-selected class materials] --> Store[Versioned source records]
    Sync --> SQL[(SQLite locally / MySQL when hosted)]
    Store --> SQL
    Store --> Private[Private object storage when configured]
    Private --> Jobs[Background preparation]
    Jobs --> Retrieval[Current, page-aware retrieval]
    SQL --> Context[Bounded private learning context]
    Web[Optional public topic research] --> Tutor[AI teaching response]
    Retrieval --> Tutor
    Context --> Tutor
    SQL --> Workspace[Keep Up assignment workspace]
    Tutor --> Workspace
```

The application separates account-owned records, private originals, derived indexes, and external provider calls. Server-side code enforces ownership, source scope, current versions, consent, usage limits, and persistence. AI can explain and suggest; it cannot change official grades or establish mastery. See [architecture and data boundaries](docs/STUDYONTIME_ARCHITECTURE.md).

## Technology and infrastructure

- Next.js App Router, React, TypeScript, and Tailwind CSS.
- Prisma with MySQL for hosted records; SQLite for isolated local development and tests.
- Private S3-compatible object storage for hosted originals; local disk is used in development.
- Inngest for configured background document preparation and indexing. Optional semantic retrieval uses an external vector service.
- OpenAI is the documented hosted AI provider. Local Ollama and optional Gemini configuration are also represented in the environment template. Provider use requires deliberate configuration; this repository does not include provider credentials.

Hosted infrastructure is not provisioned by installation or Git publication. The ordered Prisma migrations are in [`prisma/migrations`](prisma/migrations/). Hosted MySQL, storage, identity, worker, and provider settings must be configured and reviewed separately. The included [`vercel.json`](vercel.json) preserves the framework/build settings and disables Git deployments for `class-submission`.

## Install and run locally

Use Node.js **22.23.2** (see [`.nvmrc`](.nvmrc)), then install the locked dependencies and start the isolated local mode:

```sh
npm ci
npm run dev:local
```

Open <http://127.0.0.1:3001>. The launcher uses a local SQLite database, a fictional development identity, and blank hosted database, identity, object-storage, and AI credentials. Its local demo mode seeds fictional courses and sample study materials for that development identity. It does not read a student's database or call an AI provider. This is a demonstration, not live Canvas or hosted-service validation. Stop the local server with Ctrl+C.

For configuration reference, copy [`.env.example`](.env.example) only when you need to configure a local integration. Its values are placeholders. Never put real credentials, course files, student records, or answer keys in the repository.

## MySQL and migrations

SQLite is the default for local development. Hosted deployments use MySQL through Prisma. Configure `DATABASE_URL` and any required TLS settings for the intended non-production target before applying migrations. Validate the schema and migration history with:

```sh
npx prisma validate --schema prisma/schema.prisma
npm run db:deploy
```

`npm run db:deploy` changes the configured database. Use it only with an explicitly selected disposable or authorized target; it is not needed for the credential-free local demo. Review the database and deployment guidance in [`docs/operations/DEPLOYMENT.md`](docs/operations/DEPLOYMENT.md) before configuring a hosted service.

## Testing and evaluation

The repository includes unit, integration, browser, isolated compilation, and separate disposable-MySQL checks. Routine checks use the isolated project runner:

```sh
npm run engineering:checkpoint
```

Run MySQL modes separately against their disposable local databases:

```sh
npm run check:legacy:mysql
npm run check:canvas:mysql
npm run check:study:mysql
```

The recorded November 29, 2026 baseline is historical evidence from the published M2 review snapshot: 189 unit passes, 128 integration passes with four explicit database-mode skips, 75 active browser passes, one release-off browser pass, and separate disposable MySQL checks. These are not results newly produced for this submission. No fresh suite or build result is claimed for this submission; its execution environment had Node 24 and no installed project dependencies. Controlled fixtures do not establish live provider quality, institutional access, hosted operations, accessibility acceptance, or educational outcomes. See the [reviewer guide](docs/REVIEWER_GUIDE.md) and [evaluation plan](docs/EVALUATION_PLAN.md).

Avoid `npm run build` as a compilation-only check: it includes hosted-configuration and database hooks. Use `npm run check:ci:build` for isolated compilation.

## Security and privacy

- Canvas credentials and account-owned records are handled server-side and scoped to their owner and selected courses.
- Tutoring uses bounded, current sources and distinct provenance. Private learner context is kept out of public topic research.
- Student choices, source revisions, access checks, usage controls, and lifecycle rules are enforced by application code; AI output is not authoritative.
- Local demo mode clears hosted service credentials and writes to ignored local data. Private data, environment files, databases, logs, and generated review artifacts do not belong in Git.
- See [`.env.example`](.env.example), [deployment guidance](docs/operations/DEPLOYMENT.md), and the [learning-evidence contract](docs/features/learning-evidence/STUDENT_LEARNING_EVIDENCE_CONTRACT.md).

## Limitations and future work

The source describes local implementation and controlled checks, not a production release. Independent teaching and citation review, exact hosted identity/source/worker validation, manual accessibility review, provider and backup lifecycle evidence, and remaining dependency acceptance are open. Adaptive teaching workflows, evaluated mastery, independent transfer, delayed retention, and measured learning gains are not established behavior. Feature flags and external configuration determine which optional services are available.

## Author

Created by **Essey Beraki**. StudyOnTime is an independent student project and is not affiliated with or endorsed by Instructure or any university. No license file is included in this repository.
