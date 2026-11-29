# StudyOnTime master development plan

Owner-approved direction recorded November 17, 2026; eight AI workflows added to the milestone planner at the owner's request November 19. Read with [progress](DEVELOPMENT_PROGRESS.md), the [task backlog](DEVELOPMENT_BACKLOG.md) and the [simple demo/product status](product/DEMO-AND-PRODUCT-STATUS.md). This document sets product direction and dependencies; it is not a release approval or an implementation claim.

## Product objective

**Build StudyOnTime around the moment a student opens their laptop: “I have 25 minutes. What can I actually get done?”** The first visit should help them start something worthwhile. The next should return them to their work. Over a semester, the goal is not just to finish more tasks, but to solve more problems without help.

**The dashboard is where the student does the assignment, not a launchpad for three separate tools.** Selecting an assignment brings its instructions, due date, relevant class files, working notes/checklist and saved place into one workspace. Keep the work in focus; reveal the reader, tutor or optional practice when needed. On a phone, switching views should preserve the same assignment, page and draft. Start, Resume and Recover are behaviors of this dashboard, not separate destinations.

**Study Buddy is the assignment’s class-document tutor.** When asked for help, retrieve from current, authorized class materials within the student’s selected scope. Attach references to the claims they support; selecting a PDF citation opens the original page beside the work without losing the draft. Distinguish instructor requirements from teaching examples. If no selected material supports an answer, say what is missing; offer a source picker or a clearly labeled general explanation, never an invented reference. An empty selection stays empty.

**Knowledge Mirror works in the background, not as a required student workflow.** Where enabled, use relevant reviewed practice or a student's explicit difficulty report to suggest one bridge back to the assignment: a prerequisite refresher, a relevant class page or an optional practice question. Explain “Why this?”, allow dismissal or exclusion, and stay quiet when evidence is weak. A question, time spent or a single wrong answer does not establish a knowledge gap. Provide a separate, private **My Knowledge Map** section where the student can explore the graph, its links to class materials and the evidence behind a suggested review. Concept connections describe the course; they are not a diagnosis. No peer or instructor view is part of this direction. Background operation is not permission for broader data collection or model sharing.

**Proactive support (proposed):** a student need not mark a struggle first. One incorrect reviewed attempt can warrant feedback on that item, not a persistent label. When distinct, current reviewed items point to the same concept, offer a discreet, assignment-relevant refresher with a class citation and “Why this?” Show the supporting attempts, consider newer contrary evidence, and let the student dismiss or disable proactive suggestions. With insufficient or conflicting evidence, stay quiet or offer an optional check. Before enabling nudges broadly, independently review flagged and unflagged cases for false alarms and missed opportunities; assess whether the help improves a later independent attempt.

Keep Up, Study Buddy and Knowledge Mirror share one account, Canvas connection, canonical course/assignment records, materials and planner. Preserve the assignment-first experience and useful original content when AI is unavailable. Personalization initially composes relevant evidence into an existing model; it does not require a separate trained model per student.

## One student journey across M1–M6

**Start.** Keep Up shows a feasible next step and why it matters. For a lab due Thursday, that might be “Open the instructor’s method and outline the variables.” The deadline and source come from the course; the suggested step and time estimate are not instructor requirements. The student can choose another assignment or begin without AI.

**Resume.** Return to the assignment, the student’s unfinished work and the last selected source page if it is still available. Study Buddy offers help right there rather than requiring a fresh conversation. A private bookmark is not permission to share notes with the tutor. Knowledge Mirror can offer a different reviewed problem when the student wants to see what they can do independently.

**Recover.** When a deadline moves, a source disappears or the student falls behind, show what changed, what is uncertain and what is still possible. Suggest a revised next step; never silently move a task, restore withdrawn content or imply work was submitted.

| Existing milestone | What it contributes to this experience |
|---|---|
| M1 — foundation | Make one assignment journey reliable with partial sync, source changes and AI unavailable. In parallel, prototype Start/Resume with fictional material; this does not close M1. |
| M2 — evidence | Reuse owned task, source and study records for continuity. Keep an editable next step separate from grades, consent to tutor context and proof of learning. |
| M3 — tutoring | Put the existing briefing, check-my-work, pre-submission, instructor-feedback and change-impact workflows at the point in the assignment where the student needs them. |
| M4 — personalization | Offer targeted, delayed practice; introduce exam coaching and explicitly selected cross-course connections when justified. Test independent performance on a different reviewed problem. |
| M5 — beta | Measure unprompted return, successful resumption and reported progress alongside independent learning, accessibility, support and cost. Dashboard opens alone do not count as success. |
| M6 — launch | Release only the supported scope; name which journeys work without AI and how students recover or get help. Existing hosted, privacy and rollback gates still apply. |

**Next product decision:** compare today’s flow with a two-visit assignment-dashboard prototype. Can a student open one assignment, inspect the instructions, ask a question, verify the answer on its cited class page, write a next step, and later resume without reconstructing the context? Include an unsupported question and a withdrawn source. The core journey must also work with tutoring and Knowledge Mirror off. Test optional practice suggestions separately: do they help students return to the assignment, or interrupt them? Do this before investing in ranking or a larger profile UI. Discovery can run alongside existing human review and SOT-M2-004; milestone dependencies remain unchanged. See the [student-session experiment guide](planning/STUDYONTIME-PRODUCT-RESET.md).

## Navigation and precedence

- [Architecture](STUDYONTIME_ARCHITECTURE.md): actual services, ownership and persistence boundaries.
- [Tutoring design](AI_TUTORING_DESIGN.md): evidence contract, proposed teaching actions and safe learning loop.
- [Evaluation](EVALUATION_PLAN.md): measurements, failure history and acceptance gates.
- [Technical decisions](TECHNICAL_DECISIONS.md): rationale, tradeoffs and unresolved decisions.
- Existing [approved product direction](product/STUDY-BUDDY-PRODUCT-DIRECTION.md), [platform structure](product/PLATFORM-STRUCTURE-DECISION.md), [P0–P8 plan](archive/earlier-plans/PLATFORM-MILESTONES.md), [Knowledge Mirror phases](features/knowledge-mirror/KNOWLEDGE_MIRROR_IMPLEMENTATION_PLAN.md) and [dated check log](archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md) remain intact and supply detailed contracts/evidence.

The owner supplied this M1–M6 roadmap on November 17. Its numbering does not replace historical platform, showcase or Knowledge Mirror phase numbers. Current master milestone is **M1, foundation/reliability**. Earlier practice/profile work is reusable partial M2/M4 capability, not permission to skip M1 acceptance. Dates below are planning windows, not promises; reassess against measured progress and external gates.

## November 19 execution: finish M1 and begin bounded M2 work

The owner explicitly requested finishing M1 and starting M2. Continue local M1 reliability fixes/acceptance while beginning the initial M2 evidence contract and read-only shared learning-context projection. This permits the bounded foundation work in parallel; it does not retroactively close M1's human, hosted, policy or historical timing gates, or start the full M3 adaptive loop. See [the initial evidence contract](features/learning-evidence/STUDENT_LEARNING_EVIDENCE_CONTRACT.md) and [closeout checklist](archive/2026-11/M1-CLOSEOUT-AND-M2-START.md). Record the builder's actual verified scope and unsupported fields; tutor prompt wiring is a later acceptance slice. Production/Git/deployment constraints remain unchanged.

The owner's follow-on requests add the [private tutoring integration](features/learning-evidence/M2-TUTOR-CONTEXT-INTEGRATION.md) and now the [M2 engineering closeout](review/M2-ENGINEERING-CLOSEOUT.md): persistent assignment/course explanations use bounded current learning evidence, separately chosen work/help and opened-assignment grade/feedback, explicit preferences/goals/exclusions, currentness checks and no new private data in topic planning/public search. Scored-response correction/removal and the current evidence/retention specification are implemented locally. M3 teaching actions/hypotheses and independent educational/hosted/policy acceptance remain separate. [User actions](review/M1-M2-USER-ACTIONS.md) gives exact human/target steps; engineering work is not delegated to the owner.

## Engineering priorities

November 29 review publication adds [SOT-M1-008 dependency acceptance](review/DEPENDENCY-REVIEW-20261129.md). Compatible framework/native/config fixes belong to the public review candidate; remaining SDK/schema and Google-auth paths are an explicit release gate. Preserve the M2 completion boundary and M1 human/hosted/lifecycle gates while planning M3; do not treat source publication or zero critical package findings as production approval. [Publication handoff](review/GITHUB-REVIEW-HANDOFF-20261129.md).

November 27 current outcome: M2 local engineering is complete under the [closeout contract, final checks and review packet](review/M2-ENGINEERING-CLOSEOUT.md). Retain M1 external gates, then design SOT-M3-001 over the existing planner. All local M2 producers/choices/lifecycle mechanics are implemented; full milestone sign-off still needs independent human/exact-hosted/policy evidence. The dated cycles below describe how these capabilities accumulated; their then-missing producers are superseded by the closeout.

November 23 bounded reliability follow-up corrected verification deadline classification, tied four retained browser interruptions to recorded OS power states, and extended the same-record practice/profile-to-tutor and held-course acceptance. Fresh local checks pass while Docker/MySQL, the older 86-second rehearsal and human/hosted/policy gates remain open. [Closeout evidence](archive/2026-11/M1-RELIABILITY-CLOSEOUT-20261123.md) scopes this result; SOT-M2-003 worked steps/assistance was the next bounded capability at that point, without claiming M1 release or the full M2/M3 workflows are complete.

November 27 continues that bounded capability with [retrospective practice work/help](features/learning-evidence/M2-PRACTICE-WORK-AND-ASSISTANCE.md): criterion-linked steps, explicit student-reported assistance, an earlier current same-course practice link, superseding corrections/removal and account lifecycle over immutable scored attempts. This is a producer, not the full M3 check-my-work/recovery workflow or verified independent/delayed learning. Work/help remains outside current learner prompts pending a separate minimization/currentness contract. Disposable study MySQL is responding again and refreshes M2/context/lifecycle acceptance; exact checks remain in the dated progress/evaluation records. The next follow-on cycle implements explicit student preferences under SOT-M2-005; its [tooling and preferences record](engineering/DEVELOPER-TOOLS-AND-STUDY-PREFERENCES.md) scopes the selected developer guidance and local acceptance. The subsequent [student-memory slice](features/learning-evidence/STUDENT-MEMORY-CONTROLS.md) implements an inspectable task-relevant preview, explicit course goals and reversible exclusions propagated to private tutoring. Canonical scores/profile stay intact. The [subsequent work/help-to-tutor slice](features/learning-evidence/M2-WORK-HELP-TUTOR-CONTEXT.md) is implemented locally with a separate default-off student choice, current-note revision checks and bounded private excerpts. Next local capability is SOT-M2-004 authorized-feedback evidence investigation using reference fixtures. Human/hosted/policy gates and release authorization remain unchanged.

Correctness, student trust, privacy, reliability, learning effectiveness, maintainability, performance and cost, in that order. Extend working systems and use the smallest testable change. AI may interpret evidence, draft explanations, propose misconceptions and choose teaching actions. Application code enforces identity, authorization, course boundaries, scoring, approved-item eligibility, provenance, budgets, lifecycle, schemas and versions. AI confidence cannot establish learning evidence.

Reuse canonical records rather than building a second student database. Store rich authorized history but send only context relevant to the current task. Extend the existing planner before introducing another model call. Measure quality/cost before changing models, caching or architecture. Retain failures and uncertainty rather than repeatedly testing until a favorable answer appears.

## Dependency-ordered roadmap

| Milestone | Planning window | Outcome and deliverables | Acceptance and dependencies |
| --- | --- | --- | --- |
| M1: Foundation and reliability | Nov–Dec 2026 | Canvas sync/selection/grades/deadlines, consistent dashboard records, retry/recovery, auth/course permissions, prepared sources, reliable saved tutoring/citations, concept extraction, safe errors and monitoring | Automated and repeated manual core journeys; detectable/recoverable Canvas failures; stable data after retry; unauthorized access blocked; useful sources; repeatable demo. Real model and exact hosted target checks remain gates. |
| M2: Learning evidence | Dec 2026–Jan 2027 | Reuse reviewed questions, responses/attempts and scores; specify worked steps, authorized instructor feedback, difficulty, concept/source/version mappings, hypotheses and assistance/follow-up links. Build one bounded student-context projection shared by assignment/course tutoring, relevant grade/feedback context, persistent explicit preferences and an inspectable/editable student memory | M1 critical defects resolved. Save/read/correct/delete evidence, test user/course isolation, trace context to supporting records, distinguish scoring facts from AI hypotheses. Official grades/instructions retain their provenance; a grade alone cannot diagnose a misconception. Inspect existing models before migrations. |
| M3: Adaptive AI tutoring | Jan–Feb 2027 | Extend the planner with diagnostic/hint/explanation/example/material/reviewed-practice actions. Deliver automatic assignment briefings, check-my-work and targeted recovery, before-submission requirement review, instructor-feedback-to-study guidance and course-change impact explanations | M2 evidence/context accepted. Full attempt → scored result → tentative interpretation → teaching → different reviewed item → scoring loop. Source-backed requirements, reviewed question eligibility, human-labeled teaching/review/change cases, abstention/fallback, bounded calls and unchanged learning records on AI failure. Planner writes still need confirmation. |
| M4: Personalization and mastery | Feb–Mar 2027 | Connect graph concepts with provisional progress and corrections; add exam preparation/delayed practice coaching and explicitly selected cross-course concept bridges | M2/M3 evidence and assessment standards. Record assistance, independence and delay; exam scope requires instructor/student evidence; cross-course sessions require explicit scope and independently checked sources/mappings. Compare difficulty, repeats, partial credit and retention against the transparent baseline; no unvalidated mastery or guaranteed exam predictions. |
| M5: Beta and optimization | Mar–Apr 2027 | Controlled student evaluation of the declared feature set, including the eight workflows as they become eligible; onboarding, sync, answer/citation quality, task completion, independent learning, latency/cost/DB performance/errors/satisfaction/accessibility/privacy. Compare adaptive and current tutor | M1–M4 relevant gates; authorized participants/materials, reviewed cases and independent follow-ups. Test each included workflow's acceptance contract and retained failures. Resolve critical security defects; demonstrate useful workflows and acceptable quality/cost/latency. Optimize only with measurements. |
| M6: Student launch | Apr–May 2027 | Release the explicitly accepted scope with onboarding/Canvas guidance, responsive study/tracking, student memory controls, privacy/deletion, accessibility, budgets, monitoring, support, rollout and rollback | Beta evidence and release approval for the named feature set/target. A limited first product can ship a narrower declared scope; all eight remain tracked in the full roadmap. Unfinished features stay visibly unavailable rather than being represented as released. |

## Eight added AI workflows — November 19

These are the eight **owner-added workflows**. Seven dependent AI workflows remain planned; the bounded student-memory workflow now has local implementation/acceptance under SOT-M2-006. Existing primitives and controlled demos do not constitute the other complete features or product release. The shared student-context foundation in SOT-M2-001/002 is required before automatic profile-aware tutoring. Keep current M1 gates and the planning windows above; added scope does not establish a new delivery promise.

| Workflow | Milestone and backlog ownership | Existing foundation / remaining result |
| --- | --- | --- |
| Automatic assignment briefing | M2 context → M3; SOT-M3-004 | Existing overview, source suggestions and starter templates; add a cited readiness briefing using actual requirements, progress and provisional Knowledge Mirror evidence. |
| Check my work and targeted recovery | M2 worked evidence → M3; SOT-M2-003, SOT-M3-001/002/003 | Existing tutor and reviewed scoring; capture student steps/assistance, diagnose only with support, teach, then assess a different reviewed item. |
| Review before submission | M3; SOT-M3-005 | Existing assignment/checklist/citations; compare an explicitly supplied draft with available requirements/rubrics and identify supported omissions. No official grade prediction or automatic Canvas submission. |
| Instructor feedback into a study session | M2 import → M3 interpretation; SOT-M2-004, SOT-M3-006 | Aggregate Canvas scores/status exist; add authorized original feedback/rubric provenance, then a cited improvement action and practice. |
| Exam preparation and delayed practice | M4; SOT-M4-002/004 | Existing reviewed practice/planner; add supported exam scope, availability, assistance/independence/delay and explainable reviewed-item scheduling. |
| Course changes and their impact | M2 provenance → M3; SOT-M2-002, SOT-M3-007 | Source hashes/revisions/redaction exist; identify affected saved work and explain relevant changes without exposing withdrawn material or silently rewriting plans. |
| Connections across explicitly selected courses | M4; SOT-M4-003/005 | Existing single-course graphs/retrieval; add deliberate dual-course scope, attribution to each course and reviewed/labeled mappings without weakening normal course isolation. |
| Student-controlled editable memory | M2; SOT-M2-001/005/006; later correction handling SOT-M4-002 | November 27 locally implements an inspectable current-evidence preview, explicit goals/preferences, exclusions/reset/export/deletion and private tutor propagation. Unsupported hypotheses, broader evidence producers and human/hosted acceptance remain separate. |

Build briefings and the recovery loop after their evidence dependencies; reuse that foundation for review, feedback and change impact, then exam coaching and cross-course connections. The initial product acceptance scope must name which are enabled; future ideas do not substitute for core reliability, educational review or hosted evidence. See [the simple status](product/DEMO-AND-PRODUCT-STATUS.md) and [workflow design](AI_TUTORING_DESIGN.md).

## Adaptive student workflow

Connect course → open assignment and authorized material → attempt a reviewed question → record and score under the current rubric → use sufficient actual work to propose a possible misconception, otherwise ask a diagnostic question → choose an appropriate teaching action → explain with current source citations → attempt a different reviewed question → record performance → suggest a visible, editable review action.

Students can request a direct explanation. A wrong final answer alone may not diagnose the cause. An immediately assisted answer and an independent delayed attempt must remain distinguishable. Instructor requirements, permitted methods, grades and deadlines come from course evidence. Generated teaching never becomes its own source of authority.

## Proposed success targets

These are unachieved targets unless a dated evaluation explicitly reports them. [Evaluation methodology](EVALUATION_PLAN.md) defines denominators, datasets and timing.

| Category | Proposed target |
| --- | --- |
| Core workflow completion | At least 99% |
| Canvas sync correctness | At least 99% of supported test cases |
| Reviewed tutoring correctness | At least 95% |
| Citation accuracy | At least 98% |
| Critical authorization defects | Zero open |
| Tutor latency | P95 complete validated answer at or below 8 seconds |
| Independent learning | Positive against baseline |
| AI cost | Within an explicitly established per-user/site operating budget |

Aggregate thresholds never waive a critical authorization, invented-requirement, incorrect scoring or destructive-data defect. Current synthetic test counts do not establish these rates or learning gains.

## Release and operating requirements

Study Buddy's production default remains off; Knowledge Mirror additionally requires its own explicit switch. Preserve other AI summaries and original-content fallbacks. No change of flags, paid entitlement, production setting, deployment, commit or push is authorized by this document. Check current conversation authorization for the concrete action. Earlier completed staging setup/push approval is not blanket permission for later changes.

Before release: an exact reviewed source revision/target; current signed-in/signed-out and two-account isolation; Canvas source/version/revocation lifecycle; hosted private storage and worker signatures/events/reconciliation; real-course answer/follow-up/abstention quality; known costs including failed calls; expected-load limits; manual accessibility; deletion/reconciliation/provider retention; public-safe demo/fallback; monitored rollout and rollback. Do not copy credentials or private evaluation material into these documents.

## Development cycle

Inspect AGENTS, progress/backlog, related instructions/code/tests and dated evidence. Write an implementation plan with objective, files, reuse, changes, migration implications, security, tests and acceptance. Implement the smallest complete slice. Verify appropriate types/lint/unit/integration/browser/authorization/AI evaluations. Update progress, retained failures, architecture/decisions and next priority. Report the owner's requested Development Summary fields. A blocked hosted step does not stop independent authorized local preparation.

Priority order: security/data integrity → broken essential workflows → milestone blockers → required capability → tests/observability → measured performance/cost → optional enhancements. Do not mark a whole milestone complete because one slice passes.
