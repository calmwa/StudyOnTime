# StudyOnTime

StudyOnTime is an assignment-first study workspace that brings course work, class materials, and study activity together. It combines course and assignment tracking with optional source-aware tutoring and a provisional view of reviewed learning evidence. Students retain control of selected sources and independent, non-AI workflows.

## 1. Project Overview

**Keep Up** organizes a student's authorized Canvas courses and assignments, deadlines, checklists, saved study sessions, and selected class materials. Grade simulations and study tracking are separate from official Canvas grades and submissions; the application does not submit coursework.

**Study Buddy** answers questions from selected, current class materials and can optionally provide general topic research. It distinguishes class and web references, links document citations to source pages, and treats course material as authoritative for instructor requirements. Students choose concise help or a detailed lesson. Original assignment and tracking views remain available when AI is off or unavailable.

**Knowledge Mirror** organizes reviewed practice, student-reported work and assistance, and course concept/source links into inspectable, provisional evidence. Students can review context, set goals, and exclude concepts. These indicators do not establish mastery, independent performance, or learning gains.

Submission materials: [project preview slides](presentation/StudyOnTime_Project_Preview.pptx) and [retrospective development summary](docs/DEVELOPMENT_HISTORY.md). The original final poster PDF was not located in the searched Downloads, Desktop, course, and repository folders; it is not included in this submission.

## 2. System Architecture

The application is a Next.js App Router service. Authenticated server routes enforce account ownership, course scope, source access, current versions, and persistence. Canvas sync, student-selected materials, tutoring, study planning, and evidence review share the owned academic-record foundation. See the [architecture guide](docs/STUDYONTIME_ARCHITECTURE.md) for implementation and trust boundaries.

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

## 3. Data and Database

Prisma models represent users, settings, courses, assignment categories and assignments, tasks, documents and chunks, study materials, conversations, knowledge concepts and evidence, and reviewed practice. User and course ownership links scope academic records; document chunks retain links to source documents, and evidence links to its source and, where applicable, a concept. The following entity relationship diagram summarizes selected relations in `prisma/schema.prisma` (it is not an exhaustive schema listing):

```mermaid
erDiagram
    User ||--o| UserSettings : settings
    User ||--o{ Course : owns
    Course ||--o{ AssignmentCategory : groups
    Course ||--o{ Assignment : includes
    AssignmentCategory o|--o{ Assignment : categorizes
    Course ||--o{ StudyTask : contains
    Assignment o|--o{ StudyTask : schedules
    Course ||--o{ Document : owns
    Document ||--o{ DocumentChunk : splits_into
    Course ||--o{ KnowledgeConcept : maps
    DocumentChunk ||--o{ KnowledgeEvidence : supports
    KnowledgeConcept o|--o{ KnowledgeEvidence : describes
    KnowledgePracticeRubric ||--o{ KnowledgePracticeAttempt : scores
    KnowledgePracticeAttempt ||--o{ KnowledgePracticeWorkRevision : records
```

SQLite supports isolated local development and tests; hosted records use MySQL through Prisma. Ordered migrations are in [`prisma/migrations`](prisma/migrations/). Hosted MySQL is not provisioned or migrated by cloning this repository. See the [database guide](prisma/README.md) and [deployment guide](docs/operations/DEPLOYMENT.md).

## 4. AI Integration

Server-side integrations support configured OpenAI, Gemini, or local Ollama providers. Optional Study Buddy research uses a separate public-topic search path: private learner context and class files are not sent to that search call. Class-material answers use selected, current sources; application code validates source scope and versions and attaches citations from checked quotations. The answer flow can abstain when evidence is insufficient or conflicting. AI output does not set official grades, approve assessment items, establish mastery, or write planner tasks without the existing confirmation.

Provider credentials and hosted services require explicit configuration; no credentials are included. Feature flags and budgets govern optional hosted functionality. The implementation and its source-provenance boundaries are described in the [architecture guide](docs/STUDYONTIME_ARCHITECTURE.md) and [tutoring design](docs/AI_TUTORING_DESIGN.md). These controls do not guarantee answer accuracy or teaching quality.

## 5. Evaluation and Results

The recorded **November 29, 2026 M2 review baseline** reported 189 unit passes, 128 integration passes with four explicit database-mode skips, 75 active browser passes, one release-off browser pass, and separate disposable MySQL checks. The recorded GitHub Actions run for baseline commit `db04eb48556e7322e9970b8a5bf53d8511717312` passed all four jobs ([run #46293216440](https://github.com/calmwa/StudyOnTime/actions/runs/46293216440)). These are historical results for that baseline, not results newly produced for this branch or commit.

No fresh full suite or build is claimed for this submission. The available environment had Node 24 and no installed project dependencies, so the pinned project checks were not repeated. Controlled tests do not establish hosted operations, live provider quality, accessibility acceptance, or educational outcomes. The [evaluation plan](docs/EVALUATION_PLAN.md) separates software, human, hosted, AI-quality, and learning evidence. Use `npm run check:ci:build` for isolated compilation; `npm run build` includes hosted-configuration and database hooks.

## 6. Setup and Deployment

Use Node.js **22.23.2**, as specified in [`.nvmrc`](.nvmrc). A credential-free fictional local demo is available:

```sh
git clone --branch class-submission --single-branch https://github.com/calmwa/StudyOnTime.git
cd StudyOnTime
npm ci
npm run dev:local
```

Open <http://127.0.0.1:3001>. Local demo mode uses SQLite, a fictional development identity, and fictional seeded courses/materials; it clears hosted database, identity, storage, and AI credentials and does not call an AI provider. This does not validate live Canvas or hosted services.

For integrations, copy [`.env.example`](.env.example) into an ignored local environment file and replace placeholders only for services you intentionally configure. Keep credentials, student records, course files, and answer keys out of Git. For a non-production MySQL target, configure `DATABASE_URL` and required TLS settings, then validate and apply migrations:

```sh
npx prisma validate --schema prisma/schema.prisma
npm run db:deploy
```

`db:deploy` modifies its configured database; use only an explicitly selected disposable or authorized target. Hosted identity, private S3-compatible storage, Inngest workers, optional vector retrieval, provider credentials, backups, and domain configuration require separate provisioning and review. Git publication does not provision those services. Vercel's checked-in [`vercel.json`](vercel.json) excludes `class-submission` from Git deployments; it does not establish which project or domain is connected to a Vercel account. The live site, <https://studyontime.com>, is separate from this source snapshot; this README does not assert which commit it runs.

## 7. Limitations and Future Work

Independent review of teaching quality and citations, manual accessibility review, exact hosted identity/source/worker validation, provider and backup lifecycle evidence, and remaining dependency acceptance are open. Adaptive teaching workflows, evaluated mastery, independent transfer, delayed retention, and measured learning gains are not established behavior. Image-only diagrams are not interpreted in the current answer preview. Feature flags and external configuration determine which optional services are available.

No industry or panelist feedback was found in the repository materials reviewed for this README, so none is attributed here. The class preview deck remains available at [`presentation/StudyOnTime_Project_Preview.pptx`](presentation/StudyOnTime_Project_Preview.pptx); it is an earlier-stage presentation, not proof of current hosted behavior or measured outcomes.

## 8. Team Contributions

**Essey Beraki — sole developer.** The repository history and implementation attribute the project work to Essey Beraki: the Next.js application and interface, Canvas integration, Prisma data model and migrations, assignment and study workflows, source-aware AI integrations, learning-evidence controls, automated checks, and project documentation. Third-party services and optional provider integrations require separate configuration; this attribution does not imply that hosted infrastructure or institutional integrations are provisioned.
