# Platform structure and milestone decision

Recorded October 9, 2026, from the owner's direction: Academic Copilot is a dual-service student platform. One side helps students keep up with assignments; the other is Study Buddy. Study Buddy must reuse information already collected by the working service and remove routine preparation steps.

The delivery milestones have been created in [PLATFORM-MILESTONES.md](../archive/earlier-plans/PLATFORM-MILESTONES.md). This note records the structural decision, boundaries and how that plan should guide future work. It describes a target architecture; named shared modules, relationships and later features below are proposals unless explicitly marked as current.

## Two experiences, one academic foundation

Keep Up answers: **What is due, where do I stand, and what should I plan?**

Study Buddy answers: **How do I understand and work through this assignment using my course material?**

Each side must be useful on its own. Together, they should remove the transfer work between an LMS, planner, document library and separate assistant. Switching sides retains the owned course/assignment identity and relevant saved state. The student has one account, one Canvas connection, one course selection and one planner.

The source-grounded notebook comparison is an experience reference: material is available in context and answers lead back to evidence. It does not authorize cloning another product or taking on its full feature list. Academic context and a dependable tracking-to-study-to-progress loop are this platform's focus.

```mermaid
flowchart TD
    C[One Canvas connection and selected courses] --> D[Canonical owned academic records]
    U[Authorized student uploads] --> M[Shared material records and private originals]
    D --> K[Keep Up: assignments, grades, workload and planner]
    D --> X[Shared course and assignment context]
    M --> X
    D --> B[Opt-in background material preparation]
    B --> M
    X --> R[Explainable study recommendations]
    R --> S[Study Buddy: prepared sessions and cited help]
    K -->|Open assignment or planned study session| S
    X --> S
    S -->|Preview and confirm steps| T[Existing assignment-linked tasks]
    T --> K
    T --> X
```

The graph is a target responsibility map, not a claim that every arrow is implemented.

## Canonical ownership and reuse

| Information | Existing owner/touchpoints | Keep Up uses it for | Study Buddy should reuse it for |
| --- | --- | --- | --- |
| Identity and school connection | Authentication, `UserSettings`, encrypted Canvas token, `lib/canvas.ts` | Course sync and account boundaries | Authorized imports and scoped context; never another token-entry flow |
| Courses and selection | `Course`, `lib/canvas-course-selection.ts`, `/api/courses` | Visible course dashboard | Same course identity, term and selection; enforce visibility/access policy consistently |
| Assignment instructions/status/deadline | `Assignment`, `/api/courses`, `lib/assignment-overview.ts` | Deadlines, original instructions, completion and urgency | Prepared instructions, source relationships, starter actions and assignment-linked conversations |
| Categories/grades/policies | `AssignmentCategory`, `lib/grades.ts`, `lib/course-policies.ts` | Grade calculations and policy display | Validated prioritization context and relevant source excerpts; never model-computed grade consequences |
| Announcements/syllabus | Existing Canvas sync, `Announcement`, policy/summary source helpers | Original updates and summaries | Relevant, dated course context with provenance; an announcement does not silently override an assignment |
| Study blocks and focus activity | `StudyTask`, `/api/tasks`, `lib/scheduler.ts` | Plans, completed sessions and logged minutes | Resume suggestions and progress feedback; reuse task writes instead of a second calendar |
| Original material and extracted evidence | `Document`, `DocumentChunk`, storage/extraction/access helpers | Shared document functionality | Same originals, eligible versions and pages for retrieval/viewing |
| Import and indexing state | `StudyImport`, `StudyMaterial`, Inngest functions and index-status helpers | Optional preparation visibility | Automatic readiness, retry and safe source eligibility |
| Conversations and notes | `StudyConversation`, `lib/study-workspace.ts` | Contextual links/export where needed | Saved scoped chat and notes; current assignment-only conversation model needs an additive design for course-only sessions |
| Usage/cost controls | Request budgets, `StudyUsage`, `StudyCostBudget`, AI provider layer | Existing shared endpoint protections | Bound imports/embeddings/answers, retain failed-attempt expense, reconcile interrupted work |

Reuse underlying authorized query/domain functions on the server. Do not make Study Buddy call the dashboard API internally to scrape its UI payload. Browser recommendations can continue to use already-loaded authorized dashboard data during migration; the shared contract gradually replaces duplicated transforms.

## What is shared, derived, and new

**Shared facts:** upstream course/assignment records, actual instructions, deadlines, submission/grade state, current permissions, originals and saved task activity. There should be one canonical owner for each fact.

**Derived views:** deadline priority, readiness summaries, compact instruction extracts, recommendation reasons and suggested source defaults. Recompute or cache them with owner, inputs and revisions. A recommendation is not an instructor requirement; generated text is not a new authoritative copy of course facts.

**Necessary extensions:** assignment/source relationships with provenance, authorized module references/order, editable checklist state, optional course-only conversations, and later practice/topic evidence. Add these as relations to existing course/assignment/source IDs. Do not pre-create every speculative table before its first end-to-end use.

Model distinctions that must survive the UI:

- A requirement comes from instructor instructions or an accessible rubric; a suggested step is advice.
- A checklist step is an assignment deliverable/review action; a task is a scheduled session working on it.
- Completed study time, local assignment completion, Canvas submission and grading are separate states.
- A retrieved passage, verified quotation and general explanation are different kinds of evidence.
- An internal spending reservation, reported provider usage and a student purchase are different accounting concepts.

## Proposed code boundaries

Keep the current Next.js application and infrastructure. Start with internal service boundaries; splitting into microservices is not required for this product decision.

| Boundary | Responsibility | Starting implementation |
| --- | --- | --- |
| Academic data access | Owned reads, upstream reconciliation, bounded queries | Existing Canvas/Prisma/SQLite helpers; extract shared queries incrementally |
| Academic rules | Assignment eligibility, status and deterministic grade/scheduling rules | Reuse grade/scheduler logic; consolidate overlapping eligibility rules without changing semantics accidentally |
| Context composition | Compact owned course/assignment facts, freshness and material eligibility | Extend `lib/study-workspace.ts` behind a shared context contract; proposed `lib/academic-context.ts` only when needed |
| Material relationships | Explicit links, module association and evaluated suggestions | Extend `lib/study-suggestions.ts`; proposed relationship helper backed by additive associations |
| Background preparation | Discovery, originals, extraction, page boundaries, embeddings and recovery | Existing import/store/Inngest/index modules; one execution owner per job type |
| Recommendations | Explainable rules over context, deadlines and activity | `lib/study-recommendations.ts`; no generation required to rank ordinary sessions |
| Tutoring | Bounded retrieval, evidence checks, verified calculations and usage | Existing retrieval/semantic/answer/provider modules; improve known quality failures |
| Progress actions | Checklist edits and reviewed idempotent planner saves | Existing task APIs/scheduler; add validated checklist-to-task handoff |
| Product UI | Two destinations and direct contextual transitions | Existing dashboard/workspace; new navigation should route to these capabilities, not duplicate them |

Server-side clients submit owned identifiers, selections and user input. Servers resolve authoritative context again before generation or writes. AI may propose study steps; existing deterministic logic governs ownership, scheduling constraints, grade calculations and commits.

## Context contract and freshness

The shared context should contain only what the consumer needs: owner-resolved course identity, optional assignment identity, current factual status/instructions/deadline, relevant linked activity, source associations/readiness, provenance and a freshness/revision marker. Full document text is retrieved separately in bounded passages. Tokens, signed URLs, entire course histories and payment details are not prompt context.

When Canvas updates an assignment, the next session uses the new facts and identifies changed instructions where relevant. Preserve safe saved notes and conversation history, but do not present an old answer as evidence for revised requirements. Revalidate source access/version and cache identity before reuse.

Source scope policy: use eligible explicit links or evaluated suggestions as defaults only for new sessions. Display the active scope and allow changes. Saved choices, including intentionally empty ones, win over automation. Missing evidence prompts one clear recovery action; it must not silently broaden to unrelated courses or web content.

Course modules can provide sequence when the school exposes them. Semester dates, grades, submission status and file names alone do not establish the current topic or a student's understanding. Where class progress is unknown, say so and allow a student correction rather than inventing a progression model.

### Change handling across both experiences

| Change | Shared response | Student-visible consequence |
| --- | --- | --- |
| Deadline or instructions revised | Refresh canonical assignment/context; invalidate affected derived brief/recommendations and inferred links | Updated deadline/instructions; existing proposed plan is flagged for review rather than silently rewritten |
| Task completed or minutes logged | Refresh linked activity and recommendations | Updated study activity and resume action; no automatic Canvas submission or mastery claim |
| Source content revised | Queue the new eligible version once; re-evaluate links/index readiness | Processing/version status; historical citations keep their original identity |
| Source access revoked or import disabled | Remove affected evidence from eligible retrieval/cache projections immediately; reconcile cleanup separately | Unavailable source/answer state and a safe next action |
| School connection or course selection changed | Revalidate imports, context and discovery scope; stop stale work by run/revision checks | Only the applicable current context appears; saved work follows an explicit access/retention policy |
| AI/vector/worker outage | Retain canonical facts and safe saved state; provide deterministic/lexical fallbacks only where their evidence remains adequate | Tracking and originals remain usable; preparation/tutoring availability is truthful |

Implement refresh using the existing sync/job lifecycle plus revision-aware reads; introduce events/outbox work only where durable delivery is necessary. There is no requirement to rebuild every derived object on every dashboard visit. A cache key must include the owner and relevant assignment/source/rule versions, and invalidation must cover permission changes as well as content changes.

If assignment instructions, syllabus policy and announcements disagree, preserve their origin/date and surface the conflict. A newer timestamp alone is insufficient authority to invent a resolved instructor requirement. Use existing deterministic grade logic for grade effects, and distinguish estimates from actual Canvas totals.

## Student journey and automation boundary

| Moment | Prepare automatically | Student retains control |
| --- | --- | --- |
| Connect courses | Reuse saved connection, course selection and sync facts | Course selection and opt-in material access |
| Return to dashboard | Rank useful sessions from deadlines/activity; show reasons | Choose a recommendation or open another assignment |
| Open assignment | Resolve instructions, current sources and saved state | Edit source scope and choose a starting action |
| Ask for help | Retrieve bounded relevant evidence and open precise citations | Ask questions, inspect sources and correct context |
| Plan study work | Propose steps/time using actual requirements and current capacity | Edit and confirm before task/calendar writes |
| Resume | Restore saved choices, notes and progress | Change priorities or mark local progress explicitly |

Ordinary page loads and deterministic suggestions should not make paid model calls. Process each unchanged eligible document version once; prioritize useful material within caps; cache safe reusable outputs within the authorized scope. Fewer clicks must not mean hidden spending, hidden source changes or automatic submission to Canvas.

## Reliability across the two services

Keep Up remains usable if imports, vector search or tutoring fail. Study Buddy shows readiness/availability accurately and retains safe saved work and accessible originals. Existing assignment, policy and announcement summaries keep their original-content fallbacks; Study Buddy's release gate must not disable unrelated AI features.

MySQL remains canonical; private storage holds originals; the vector index is replaceable derived data; Inngest coordinates bounded work on available compute. Hosted operation must be verified independently from local SQLite and mocked providers. Course/account deletion, revoked access, export and cache invalidation must cover new relationships and outputs.

Existing usage reservations measure conservative internal expense. Failed work can still incur provider costs; unknown usage is not zero. Student charging/refunds require a separate implemented billing policy. Pricing, allowances and format expansion remain proposals until pilot evidence supports them.

## Decision record and next action

Recorded decisions:

1. Preserve the working assignment/grade/planning service and add Study Buddy as a second experience over the same academic foundation.
2. Optimize for fewer setup steps and useful prepared sessions, with visible editable context.
3. Reuse course/assignment/task/document records and existing services; introduce relationships rather than duplicate data systems.
4. Use explainable deterministic recommendation rules first; add learning personalization only with suitable evidence.
5. Complete and validate the shared workflow before expanding formats, monetization or broad access.

The next implementation sequence is P0 evidence/checkpoint preparation, P1 shared context/eligibility, then P2 explicit assignment-to-material associations. Staging prerequisites and fixed real-course evaluation can proceed alongside that work. The milestone plan is now the platform-level sequencing reference; the older Study Buddy documents retain their detailed contracts and historical evidence.

Study Buddy remains disabled in production. This planning decision changes no runtime behavior and grants no production release approval.
