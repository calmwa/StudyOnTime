# SaaS Migration & Architecture Plan

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.
**Project:** Academic Copilot (Multi-Tenant SaaS Pivot)
**Goal:** Transition from a single-user, local-first application to a cloud-hosted, multi-tenant SaaS platform with a subscription billing model.

---

## 1. Architectural Overhaul

### Current implementation status (September 2026)

The repository now uses the MySQL/Prisma adapter whenever `DATABASE_URL` is configured, with SQLite retained only as a local-development fallback:

* All existing SQLite entities remain tenant-keyed, with destructive demo-mode reseeding removed.
* Canvas synchronization has pagination, HTTPS/public-host validation, response-shape checks, and server-enforced JIT throttling.
* `prisma/schema.prisma` defines the MySQL target model, including users, settings, academic data, documents, subscriptions, and feature entitlements.
* Prisma is used by the application routes for MySQL reads and writes; production fails closed if MySQL is not configured.

The remaining prerequisites are production identity-provider integration, background job infrastructure, durable document storage, and verification in a hosted environment.

To support multiple users safely and charge for access, the tech stack must evolve from its local prototype roots:

| Component | Current (Local Prototype) | Target (SaaS Architecture) | Rationale |
| :--- | :--- | :--- | :--- |
| **Database** | Local SQLite (`better-sqlite3`) | Managed MySQL (PlanetScale, RDS, or equivalent) | Required for multi-tenancy, scale, and cloud deployment. |
| **ORM** | Raw SQL Queries | Prisma or Drizzle ORM | Type-safe queries, easier schema migrations, and relational logic. |
| **Authentication**| None (Open Access) | Clerk or NextAuth | Identity management, login flows, and session security. |
| **Hosting** | Local Mac / Localhost | Vercel | Global edge network, serverless API execution, custom domains. |
| **Payments** | None | Stripe Checkout & Webhooks | Subscription management, tier gating, and automated billing. |
| **Security** | Plaintext Token Storage | AES-256 Encryption at Rest | Canvas API tokens must be encrypted in the database to prevent data breaches. |

---

## 2. Implementation Roadmap

### Phase 1: Database & ORM Migration (The Foundation)
*   Provision a managed MySQL database.
*   Initialize Prisma ORM and map out the new schema.
*   Add a `user_id` column to **all** core tables (`courses`, `assignments`, `categories`, `tasks`, `announcements`).
*   Update all Next.js API routes (`/api/...`) to use Prisma instead of raw SQLite, ensuring strict `WHERE user_id = ?` filtering on every query.

### Phase 2: Identity & Security (The Vault)
*   Integrate Clerk for seamless authentication (Google OAuth + Email/Password).
*   The current SQLite prototype now has a provider-neutral signed-session
    boundary in `lib/auth.ts`. Every API route requires a verified session
    subject and provisions/uses that subject as its tenant key; the legacy
    demo user is no longer selected implicitly. Configure `AUTH_SESSION_SECRET`
    (32+ random characters) in every deployed environment. `AUTH_DEV_USER_ID`
    is local-only and must never be configured in production.
*   Create a user onboarding flow: Sign Up $\to$ Select University $\to$ Enter Canvas Token.
*   Implement an encryption/decryption utility layer for Canvas tokens. Tokens must *never* be readable by anyone accessing the raw database.

### Phase 3: Cloud Deployment (Going Live)
*   Push the codebase to GitHub.
*   Deploy the application to Vercel.
*   Configure environment variables (Database URLs, Auth secrets, Encryption keys).
*   Perform Beta Testing: Invite 3-5 peers to log in, sync their Canvas, and stress-test the multi-tenant data isolation.

### Phase 4: Monetization (The Paywall)
*   Set up a Stripe Merchant account.
*   Create subscription products (e.g., "Copilot Pro - $5/mo").
*   Integrate Stripe Checkout for upgrading.
*   Implement Stripe Webhooks to listen for `customer.subscription.updated` events, updating the user's access tier in the database automatically.

### Phase 5: AI & Premium Features (The Value Add)
*   Implement the features that justify the subscription cost:
    *   **Auto-Document Sync (Canvas API):** Securely auto-ingest syllabi, lecture slides, and assignments in the background.
    *   **Unified Assignment Workspace:** A split-screen UI eliminating Canvas tab-switching. The left panel shows the assignment prompt; the right panel auto-surfaces the exact AI-selected lecture PDFs needed to complete it.
    *   **Citation-Grounded RAG Study Buddy:** A vector database (Pinecone/pgvector) that chunks course materials. The AI provides step-by-step solutions (worked examples) while citing and hyperlinking back to the exact Canvas slide/document.
    *   **The Feynman Simulator:** An interactive mode where the AI asks the student to explain a core concept, then critiques their explanation against the professor's slides to ensure active recall.
    *   **Auto-Spaced Repetition Flashcards:** A background AI job extracts key terms from newly synced lectures to create digital flashcards, scheduling them in a daily "5-Minute Review" queue.
    *   **Post-Exam Diagnostics:** If a student scores poorly on an assessment, the AI proactively generates personalized micro-quizzes to patch specific knowledge gaps before the final exam.

---

## 3. Product & Pricing Strategy

**Free Tier (The Hook)**
*   Basic Canvas Sync (Courses, Grades, Announcements)
*   Manual Task Management
*   16-Week Heatmap
*   *Goal: Prove the platform works and build trust by correctly syncing their data.*

**Pro Tier (The Subscription - ~$4.99 to $9.99/mo)**
*   "What-If" Grade Simulator
*   Next Best Action / AI Priority Engine
*   AI Study Buddy (Upload unlimited slides/PDFs)
*   Adaptive Study Scheduler
*   *Goal: Monetize the heavy-compute AI features and advanced analytics.*

---

## 4. Multi-University Scaling
Currently, the app relies on `uncc.instructure.com`. The onboarding flow must be updated to include a "University Search" step.
*   Maintain a mapping of University Names to their Canvas Domains.
*   When a user signs up, their profile saves `canvas_domain`, allowing the sync engine to dynamically route API requests to the correct school's Canvas instance.

---

## 5. Scalability & Security Constraints (The "Scale" MVP)
To survive scaling to 10,000+ users without API bans, exorbitant AI costs, or data breaches, the architecture must strictly enforce these constraints:

*   **Just-In-Time (JIT) Sync Queue:** Do not poll Canvas 24/7 in the background. Use Redis + BullMQ to trigger data syncs only when a user logs in (or via exponential backoff) to prevent HTTP 429 IP bans from universities.
*   **Vector Deduplication (SHA-256):** Before embedding a downloaded Canvas PDF into the vector database, hash the file. If 50 students from the same class trigger a download for the same Syllabus, embed it *once* and link the existing vector ID to the new users. This saves up to 98% on Pinecone storage and LLM token costs.
*   **Model Tiering:** Use cheap, lightning-fast models (e.g., Gemini 1.5 Flash) for background tasks (flashcard generation, document metadata extraction) and reserve expensive models (e.g., Gemini 1.5 Pro) strictly for interactive user-facing chats.
*   **AES-256 GCM Token Encryption:** Canvas API tokens must be encrypted at the application layer *before* being saved to MySQL. Raw tokens must never be visible in database dumps to comply with FERPA and minimize liability.
*   **Graceful Degradation ("Rogue Professor" Safeguard):** The UI and Grade Engine must not crash if a professor uses Canvas irregularly (e.g., missing due dates, 0% weighted categories, grades in text comments). `null` states must be handled cleanly.
