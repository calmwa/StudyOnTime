Current release verification (2026-09-09): Aiven migrations, local Clerk sessions, private S3 API checks, shared request budgets and Canvas failure handling are implemented and tested. Deployment and genuine Canvas/AI verification require the account steps in EXTERNAL_ACTIONS.md (private operational note; excluded from this review). See ISSUE_LOG.md (private operational note; excluded from this review) for evidence and remaining scale/data risks.

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

# Implementation Plan: UNCC AI Academic Copilot & Grade Tracker

A high-performance, 100% local academic command center and AI study copilot designed for daily personal use by a UNCC Master's (AI Track) student. Features live Canvas LMS synchronization, weighted grade tracking with "What-If" simulation, smart daily study scheduling, and an AI Study Buddy grounded in course materials.

---

## Local-first release work

The current implementation includes a responsive hover-to-scroll section sidebar, recoverable dashboard errors, persisted focus tasks, Clerk account controls, and an on-page Study tools launcher. SQLite now supports quizzes and original-document storage/download/deletion. `npm run dev:local` starts an isolated demo; `npm run test:browser:local` exercises real browser workflows without external services.

See local testing (private operational note; excluded from this review), external service setup (private operational note; excluded from this review), and [release roadmap](RELEASE_ROADMAP.md) for the next steps. Public deployment remains a later phase.

## September 8 completion pass

- Study Buddy now exposes practice quizzes with revealable answers and document citations.
- Quiz output is validated, empty retrieval is rejected, and unavailable/invalid AI falls back to correctly cited source passages.
- Uploaded-document citations open the authenticated document endpoint.
- Background sync enqueueing requires `BACKGROUND_SYNC_ENABLED=true` and a worker secret. An external scheduler is still required; synchronous sync remains the default.
- Hosted service connectivity and full MySQL/browser workflows still need verification in a test deployment. Embeddings and chatbot function calling remain future work.

The historical local architecture below is superseded by `DEPLOYMENT_RUNBOOK.md` for hosted deployment.

## 🚦 Phase Status Overview

> Stabilization, grade correctness, authenticated tenant boundaries, the adaptive scheduler, provider-neutral AI chat, and the MySQL/Prisma adapter cutover are implemented. SQLite remains only as a local-development fallback.

| Component / Feature | Description | Status |
| :--- | :--- | :--- |
| **Hero Next Best Action Recommender** | Prioritizes #1 urgent deliverable ($\text{Urgency} \times \text{Weight}$) + 1-click Focus launch |  **Completed** |
| **16-Week Crunch Week Heatmap** | Visual semester workload density & multi-exam bottleneck detector |  **Completed** |
| **Canvas Live Announcements Feed** | Real-time professor updates, deadline extensions & unread badges |  **Completed** |
| **Local SQLite Gradebook & What-If Sim** | Real-time weighted grades, sliders for prospective final grades |  **Completed** |
| **Canvas API Integration Module** | Direct token sync from `uncc.instructure.com` with course selector |  **Completed** |
| **Phase 2: AI Syllabus Ingestor** | Multi-modal PDF OCR $\to$ Gemini $\to$ MySQL schema builder | **Completed for MySQL** — extraction endpoint can persist course metadata, categories, and assignments when `course_id` is supplied |
| **Phase 3: Adaptive Study Scheduler** | Dynamic daily study hours budgeting with missed-day redistribution | **Completed** |
| **Phase 4: Slide-Grounded AI Study Buddy** | Local vector embeddings + RAG Q&A with slide citations & quizzes | **Partial** — lexical RAG, uploads, Canvas sync, fallback AI, source links, and grounded quiz endpoint exist; embeddings remain |
| **Phase 5: Academic Chatbot Co-pilot** | Global chat assistant with function calling for tasks & schedule | 📅 Queued |

---

## 1. System Architecture (100% Local Setup)

```
+---------------------------------------------------------------------------------------+
|                                    LOCAL FRONTEND (UI)                                |
|   Next.js 14+ (App Router, TypeScript, Tailwind CSS, Lucide Icons, Recharts)          |
|                                                                                       |
|   +-----------------------+  +----------------------+  +---------------------------+  |
|   | Next Best Action Hero |  | 16-Week Heatmap      |  | Canvas Announcements Feed |  |
|   | & Today's Study Plan  |  | & "What-If" Simulator|  | & Upcoming Timeline       |  |
|   +-----------------------+  +----------------------+  +---------------------------+  |
+---------------------------------------------------------------------------------------+
                                           |
+---------------------------------------------------------------------------------------+
|                                 LOCAL APPLICATION SERVER                              |
|   Next.js Route Handlers & Server Actions                                             |
|                                                                                       |
|   - Canvas API Service: Connects to UNCC Canvas (https://uncc.instructure.com/api/v1)  |
|     * Pulls active courses, assignments, due dates, scores, and announcements         |
|   - Grade Engine: Weighted grade calculation & threshold projections                  |
|   - AI Provider Layer: Abstracted interface (Google Gemini API; Pluggable Ollama)     |
|   - Dynamic Priority Engine: Evaluates single highest-value action for the student    |
+---------------------------------------------------------------------------------------+
                                           |
+---------------------------------------------------------------------------------------+
|                                  LOCAL DATA STORAGE                                   |
|                                                                                       |
|   - Database: Local SQLite (`academic_copilot.db` via better-sqlite3)                 |
|   - Vector Embeddings: Local Vector store in `./data/vectors`                         |
|   - Document Storage: Local `./uploads/` directory for slides and syllabi PDFs        |
+---------------------------------------------------------------------------------------+
```

---

## 2. How to Run Locally

```bash
# Start the local server
npm run dev
# or run production server
npm run start -p 3000
```
Open **`http://localhost:3000`** in your browser.
