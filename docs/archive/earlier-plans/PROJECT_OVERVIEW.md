> AI configuration update (September 14, 2026): this deployment now uses OpenAI (`AI_PROVIDER=openai`, `OPENAI_API_KEY`, optional `OPENAI_MODEL=gpt-4.1-mini`). OpenAI calls have a 30-second timeout. Earlier Gemini setup/status notes below are historical; use the [current deployment guide](../../operations/VERCEL-LAUNCH.md) and `npm run check:ai -- --production`.

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

Current infrastructure (2026-09-09): Next.js 16.3/React 18, Clerk 7.9 authentication, Aiven MySQL through Prisma 6.19.3 and the Node MariaDB driver, and private R2/S3 document storage. SQLite supports isolated local demos; AI supports Gemini/Ollama. Older SQLite descriptions below document the original prototype. Current setup and release status: EXTERNAL_ACTIONS.md (private operational note; excluded from this review), ISSUE_LOG.md (private operational note; excluded from this review).

# UNCC Academic Copilot
### Full-Stack AI-Powered Study & Grade Management Platform
**Essey Beraki** · MS Computer Science (AI Track) · University of North Carolina at Charlotte · Fall 2026

---

## Overview

**UNCC Academic Copilot** is a full-stack, locally-hosted academic productivity platform I am building as a personal project. The goal is to eliminate the diffiuclty of academic tracking by combining course grades, assignment deadlines, study scheduling, and professor communications into a single intelligent command center.

The application is designed as a **100% local-first system**. All data is stored in a local SQLite database on the student's machine, and AI inference is handled through an abstracted provider interface that supports both the **Google Gemini API** and locally-running open-source models via **Ollama**, making the system fully functional offline with the right hardware.

---

## Problem Statement

Graduate students at UNCC like the MS in Computer Science (AI Track) — manage multiple concurrent courses with complex weighted grading structures (Exams, Projects, Homeworks, and Participation each carrying different percentages of the final grade). Canvas LMS, while feature-rich, provides raw data without any actionable intelligence: it won't tell you which assignment to prioritize today, how a 72% on tomorrow's exam will affect your final grade, or when "crunch weeks" with overlapping midterms are approaching.

This project solves those gaps with a data-driven, AI-integrated approach.

---

## Architecture

The application follows a **monolithic full-stack architecture** using the **Next.js App Router**, keeping the frontend, backend API layer, and database access within a single deployable Node.js process for simplicity and local performance.

```
┌─────────────────────────────────────────────────────────┐
│                    Next.js 14 (App Router)               │
│                                                         │
│  ┌─────────────────┐    ┌────────────────────────────┐  │
│  │   React Client   │    │     API Route Handlers     │  │
│  │   Components    │◄──►│  /api/courses              │  │
│  │   (TypeScript)  │    │  /api/canvas/sync          │  │
│  │                 │    │  /api/canvas/test          │  │
│  └─────────────────┘    │  /api/tasks                │  │
│                         │  /api/announcements        │  │
│                         │  /api/assignments/simulate │  │
│                         └──────────────┬─────────────┘  │
└────────────────────────────────────────┼────────────────┘
                                         │
               ┌─────────────────────────┼──────────────────┐
               │                         │                  │
    ┌──────────▼─────────┐  ┌───────────▼──────┐  ┌───────▼──────┐
    │   Business Logic   │  │  Canvas REST API  │  │  SQLite DB   │
    │  - Grade Engine    │  │  UNCC Instance    │  │  (local file)│
    │  - Priority Algo   │  │  Assignments      │  │  better-     │
    │  - Heatmap Calc    │  │  Announcements    │  │  sqlite3     │
    └────────────────────┘  └──────────────────┘  └──────────────┘
```

---

## Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Framework** | Next.js 15 (App Router) | Unified frontend + backend in a single project; Server Components for zero-JS data fetching; API Route Handlers for REST endpoints |
| **Language** | TypeScript | End-to-end static typing ensures data contracts between the Canvas API response, SQLite schema, and React component props are consistent and caught at compile time |
| **Styling** | Tailwind CSS with custom dark theme | Utility-first approach enables rapid UI iteration; custom design tokens (`surface`, `border`, accent colors) create a consistent Linear/Vercel-inspired dark aesthetic |
| **Database** | SQLite via `better-sqlite3` | Synchronous API ideal for a local single-user application; zero-setup, file-based persistence; WAL mode enabled for concurrent read performance |
| **External API** | UNCC Canvas LMS REST API (OAuth Token) | Pulls live course structure (assignment groups, weights), submissions, graded scores, and announcements directly from the institution's Canvas instance |
| **UI Components** | `lucide-react`, `recharts`, `clsx`, `tailwind-merge` | Consistent icon set; composable chart library for grade progress and heatmap visualizations; utility libraries for conditional class composition |
| **AI Layer (Planned)** | Google Gemini API (Flash + Pro) with Ollama fallback | Gemini Flash for low-latency tool calling and general chat; Gemini Pro for multi-modal PDF processing (syllabus parsing); Ollama for fully-offline inference |
| **Vector Store (Planned)** | LanceDB (local) | Embedded vector database for Retrieval-Augmented Generation over lecture slides and course notes without a network dependency |

---

## Key Implementations

### 1. Canvas LMS Integration Layer (`/lib/canvas.ts`)
Built a typed REST client for the UNCC Canvas API that handles:
- **Token validation** against `/api/v1/users/self` with descriptive error messaging (invalid token, network failure, etc.)
- **Course discovery** using the `enrollment_state=active` filter to surface only current-term enrollments
- **Assignment group ingestion**: fetches weighted categories and all assignments with submission states (`include[]=assignments&include[]=submission`) in a single paginated request
- **Announcement ingestion**: pulls the most recent professor posts across all enrolled courses using Canvas's `context_codes` query parameter
- **Upsert logic**: all Canvas entities (courses, categories, assignments, announcements) are inserted with `ON CONFLICT DO UPDATE` to make syncing idempotent — running sync multiple times never creates duplicates

### 2. Weighted Grade Calculation Engine (`/lib/grades.ts`)
A pure TypeScript business logic module (zero dependencies) that computes:
- **Current standing**: weighted average across only graded categories, normalized by the sum of graded weights rather than total course weight (avoids artificially deflating grades for ungraded future exams)
- **Projected final grade**: combines actual scores on graded items with simulated scores (from the What-If sliders) across all categories
- **Minimum required score**: solves for the average percentage needed on all remaining ungraded assignments to hit a target letter grade threshold (e.g., 90% for an A under the UNCC Graduate scale)

The UNCC Graduate grading scale (`A ≥ 90, B ≥ 80, C ≥ 70, U < 70`) is the system default, with per-course custom scale override support planned for Phase 2 via AI syllabus parsing.

### 3. Adaptive Priority Engine (Next Best Action)
A real-time prioritization algorithm evaluated on every dashboard load:

$$\text{Priority Score} = \frac{W_c \times M_u}{D_r}$$

Where:
- $W_c$ = category weight percentage (e.g., 30 for a 30% category)
- $M_u$ = urgency multiplier (4× if ≤ 2 days, 2× if ≤ 7 days, 1× otherwise)
- $D_r$ = days remaining until deadline

The assignment with the highest priority score across all active courses is surfaced as the "Top Study Priority" card with a direct 1-click focus session launcher.

### 4. 16-Week Semester Workload Heatmap
Computes a bucketed workload intensity metric for all 16 weeks of the semester by mapping assignment due dates to their respective week windows from a configurable semester start anchor. Weeks are classified as:
- **Light** (0–1 items)
- **Moderate** (2 items or a project)
- **High** (a midterm exam or 3+ items)
- **Crunch Week** (overlapping exam + project, or 4+ concurrent deliverables)

This gives a full-semester "heat signature" that surfaces scheduling bottlenecks weeks in advance.

### 5. "What-If" Grade Simulator
An interactive modal that maintains local slider state (`useState`) for every uncompleted assignment in a course. On every slider interaction, a local recalculation of the weighted final grade runs entirely client-side in O(n) time (no API call), providing instant sub-millisecond feedback. Slider commits (`onMouseUp`) persist the simulated score to SQLite via a `PATCH /api/assignments/simulate` call so state survives page refreshes.

### 6. Database Schema Design
Normalized SQLite schema with five core tables and clean foreign key relationships:

```sql
settings              -- key/value store for app_mode, canvas_token, domain
courses               -- course metadata and target grade
assignment_categories -- weighted grade categories per course
assignments           -- individual deliverables with submission + score state
study_tasks           -- user-created or auto-generated daily study blocks
announcements         -- Canvas professor posts, synced and read-state tracked
```

All tables use `TEXT PRIMARY KEY` UUIDs generated client-side for predictable, collision-free IDs across demo and live data modes.

---

## Planned Phases

The current codebase includes a MySQL/Prisma target schema, authenticated tenant boundaries, an adaptive scheduler, provider-neutral Gemini/Ollama chat, and hardened Canvas ingestion. SQLite remains available only for local development compatibility.

| Phase | Feature | Core Technologies |
| :--- | :--- | :--- |
| **Phase 2** | AI Syllabus PDF Ingestor | Gemini 2.5 Flash (multi-modal), structured JSON extraction, SQLite upsert |
| **Phase 3** | Dynamic Adaptive Study Scheduler | Priority queue algorithm, daily hour cap guardrails, missed-session redistribution |
| **Phase 4** | Slide-Grounded AI Study Buddy | LanceDB vector store, RAG pipeline, PDF/PPTX chunking, Gemini Pro grounded Q&A, spaced-repetition flashcard generator (SM-2) |
| **Phase 5** | General Academic Chatbot | Gemini function calling, tool definitions for schedule/task/grade queries, streaming UI |

---

## What This Project Demonstrates

- **Full-stack TypeScript development** from database schema to REST API design to React component architecture
- **Third-party API integration** with real institutional infrastructure (Canvas LMS) including OAuth token flows, pagination handling, and upsert-safe sync pipelines
- **Algorithmic thinking** applied to practical scheduling problems: priority scoring, workload density classification, and grade projection mathematics
- **AI system design** awareness: provider abstraction layer, RAG architecture planning, and grounding strategies to minimize hallucination in a high-stakes academic context
- **Local-first software architecture**: deliberate trade-offs between simplicity (SQLite over PostgreSQL, monolith over microservices) and the real requirements of a single-user productivity tool

---

*Project is under active development. Live demo and source code available upon request.*

*Stack: Next.js · TypeScript · Tailwind CSS · SQLite · UNCC Canvas REST API · Google Gemini API*
