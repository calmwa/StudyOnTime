# Project planning and implementation documents

## November 17 master development entry point

November 27 current closeout: [M2 local engineering](M2-ENGINEERING-CLOSEOUT.md) covers deliberate own-assignment grade/feedback observations and consent, immutable scored-practice correction/removal/archive, current lifecycle/retention semantics, future-hypothesis requirements and final checks. M1 human/hosted/policy acceptance and full milestone sign-off remain separate; next engineering design is SOT-M3-001.

November 27 preceding product slice: [current work/help in private tutoring](M2-WORK-HELP-TUTOR-CONTEXT.md) implements bounded latest-note excerpts, a separate default-off course choice, revision/revocation guards and collapsed preview. Its canonical record retains acceptance and failures; the newer closeout above covers its then-next feedback dependency.

November 27 engineering workflow: [bounded context, focused/full checks and developer tooling](LEAN-ENGINEERING-WORKFLOW.md) is implemented and verified, including final acceptance and the three-task output-volume pilot. Ready to resume the existing product backlog; measured model-token savings and release acceptance remain separate.

November 27 next slice: [student memory controls](STUDENT-MEMORY-CONTROLS.md) records course goals, inspectable current support, reversible teaching-context exclusions/reset/export/deletion, held-generation invalidation and the new design/React/Playwright MCP acceptance. Work/help composition and authorized feedback remain separate next capabilities.

November 27 follow-on: [developer guidance/tools and explicit study preferences](DEVELOPER-TOOLS-AND-STUDY-PREFERENCES.md) records the six pinned installed skills, project developer MCP, actual protocol checks and SOT-M2-005 save/reset/private-tutor integration, with local acceptance and remaining gates. The follow-on memory slice above implements that next local priority.

November 27: [practice work and assistance](M2-PRACTICE-WORK-AND-ASSISTANCE.md) implements the next bounded M2 evidence producer: retrospective reasoning/help, earlier practice links, superseding corrections and explicit removal separate from scores and tutor input. Disposable MySQL is responding again; exact refreshed acceptance is recorded with the slice. Human/hosted/policy gates remain open.

November 23 engineering follow-up: [local reliability closeout](M1-RELIABILITY-CLOSEOUT-20261123.md) records corrected verification deadlines, the four OS-correlated browser interruptions, the same-record practice/profile-to-tutor rehearsal, persistent-course mutation/deletion acceptance and current Docker limits. Master M1 and human/hosted/policy gates remain open.

November 19 owner-added scope: [the master milestone planner](../STUDYONTIME_MASTER_PLAN.md) now includes all eight AI workflows, mapped to [backlog acceptance tickets](../DEVELOPMENT_BACKLOG.md). For a short distinction between completed local foundations, the controlled showcase and a real student product, read [completed/demo/product status](DEMO-AND-PRODUCT-STATUS.md). These are planned extensions; M1 remains open.

The owner's durable M1–M6 product roadmap is now in [the master plan](../STUDYONTIME_MASTER_PLAN.md), with [source-backed progress](../DEVELOPMENT_PROGRESS.md), [actionable backlog](../DEVELOPMENT_BACKLOG.md), [architecture](../STUDYONTIME_ARCHITECTURE.md), [adaptive tutoring design](../AI_TUTORING_DESIGN.md), [evaluation](../EVALUATION_PLAN.md) and [technical decisions](../TECHNICAL_DECISIONS.md). Read these before major implementation. Existing P0–P8, showcase and Knowledge Mirror phase numbering remains separate; their detailed contracts and historical evidence below are preserved.

## Knowledge Mirror extension (October 21)

Owner-requested learning-evidence foundation within the existing application. Its phase numbers are separate from platform P0–P8; extraction is not evidence of student understanding.

- [Architecture audit and integration boundaries](../KNOWLEDGE_MIRROR_ARCHITECTURE.md)
- [Implementation phases, validation and next tickets](../KNOWLEDGE_MIRROR_IMPLEMENTATION_PLAN.md)
- [Relational data model and lifecycle](../KNOWLEDGE_MIRROR_DATA_MODEL.md)

Start here for product direction, implementation milestones, and architectural planning. Paths to application code mentioned inside these documents are relative to the repository root unless otherwise stated.

## Current platform structure and milestones

The platform has two connected student experiences: keeping up with assignments and studying with Study Buddy. Both reuse the same owned course, assignment, task and material records.

- [Platform milestones P0–P8](PLATFORM-MILESTONES.md) — current platform-level sequence, existing evidence, dependencies, student outcomes and acceptance gates.
- [Platform structure decision](PLATFORM-STRUCTURE-DECISION.md) — October 9 owner direction, shared-data responsibilities, automation boundaries and confirmation that the milestone plan has been created.

Use these for platform structure and the next implementation sequence. The Study Buddy documents below retain feature contracts, original milestone numbering and historical evidence. Creating this plan does not mark the milestones complete or authorize production release.

## Current Study Buddy direction

- [Product direction and workflow contract](STUDY-BUDDY-PRODUCT-DIRECTION.md) — approved assignment-first experience and release constraints.
- [Implementation plan](STUDY-BUDDY-IMPLEMENTATION-PLAN.md) — proposed milestones, dependencies, and acceptance checks.
- [Architecture and delivery process](STUDY-BUDDY-ARCHITECTURE.md) — service responsibilities, import/answer flows, and phased adoption of Inngest and Upstash Vector.
- [Local workflow check log](STUDY-BUDDY-LOCAL-CHECKS.md) — implementation evidence and remaining validation gaps.
- [Background import setup](STUDY-BUDDY-IMPORT-SETUP.md) — local Inngest setup, hosted prerequisites, credential gaps and preview limits.
- [Study Buddy operating budgets](STUDY-BUDDY-COST-CONTROLS.md) — model-rate configuration, conservative reservations, staging requirements and billing limitations.
- [AI briefs implementation guide](AI-BRIEFS.md) — summaries, source fallbacks, costs, and current limitations.

## Project-wide planning

- [Release roadmap](RELEASE_ROADMAP.md)
- [Project overview](PROJECT_OVERVIEW.md)
- [Original implementation plan](IMPLEMENTATION_PLAN.md)
- [SaaS migration plan](SAAS_MIGRATION_PLAN.md)
- [Migration decisions](MIGRATION_DECISIONS.md)

Older documents contain historical architecture and status notes; use the current Study Buddy direction for its scope and priorities. This reorganization does not change feature or deployment status.

Operational setup, deployment, testing, and review documents remain in their existing locations. Repository instructions remain in AGENTS.md and CLAUDE.md.

- [Study Buddy release validation](STUDY-BUDDY-RELEASE-VALIDATION.md): latest hosted prerequisites, local worker evidence, live-model failures and fixed real-course evaluation process.

- [Knowledge extraction recovery](KNOWLEDGE-EXTRACTION-RECOVERY.md): authentication pause and one explicit owner-authorized recovery without resetting original attempts or usage.

- [Source-bound practice preparation](../KNOWLEDGE_MIRROR_PRACTICE_BINDING.md): turn accepted question keys and exact current evidence snapshots into private owner-review drafts; retain missing or ambiguous bindings without provisioning.

- [Simple Study Buddy setup](STUDY-BUDDY-SIMPLE-SETUP.md): start here for the remaining account setup and the prepared private staging environment file.

November 11 research-backed tutor extension: [web research, optional lessons and quality gates](STUDY-BUDDY-WEB-RESEARCH.md). The approved public-web explanation policy supersedes earlier PDF-only tutoring restrictions; instructor facts still require course evidence.

November 12–13 app completion work: [implemented workflows, evidence and remaining gates](REMAINING-APP-WORK-20261112.md).

November 16 showcase stabilization: [Canvas partial sync, PDF citations and the combined integration rehearsal](SHOWCASE-WORKFLOW-VALIDATION.md).

November 17 practice/profile rehearsal: [public-safe pending-review packet and isolated one-command workflow](SHOWCASE-PRACTICE-REHEARSAL.md). Preparation and synthetic fixture approval do not establish human assessment quality or provision real student evidence.

November 18 CI coverage: [isolated code/build/browser modes, separate disposable databases and phase timing](CI-ISOLATION-AND-TIMING.md). Local equivalents are verified; actual GitHub execution and the earlier intermittent timing cause remain open.

November 19 capability explanation: [current question generation, tutoring and profile integration](QUESTION-GENERATION-AND-TUTORING.md). Generated self-study quizzes, reviewed scored practice, lesson checks and template starters have different evidence and AI-use boundaries. The complete profile-to-tutor adaptive loop is not implemented.

November 19 release preparation: [acceptance handoff and manual review sequence](RELEASE-HANDOFF-20261119.md), [human content-review checklist](SHOWCASE-REVIEW-CHECKLIST.md), [account/source lifecycle evidence](ACCOUNT-LIFECYCLE-EVIDENCE.md) and [exact-target release provenance](RELEASE-PROVENANCE-20261119.md). Supplementary AI-assisted review and fresh local tests do not close the remaining human, hosted or retention gates.

November 19 execution start: [M1 closeout and bounded M2 start](M1-CLOSEOUT-AND-M2-START.md), with [the initial learning-evidence contract](../STUDENT_LEARNING_EVIDENCE_CONTRACT.md). The owner explicitly requested M2 foundation work alongside M1 acceptance; the first read-only projection is separate from future prompt wiring and the full adaptive product.

November 19 M2 continuation: [private context in persistent tutoring](M2-TUTOR-CONTEXT-INTEGRATION.md), [exact remaining user steps](M1-M2-USER-ACTIONS.md) and [source-backed retention inventory/policy proposals](M1-RETENTION-DECISIONS.md). Learner context is excluded from ephemeral dashboard research until explicit selection exists; controlled tests do not establish teaching quality or release readiness.
