# Study Buddy: product direction and workflow contract

Saved September 16, 2026, from the project owner's approved planning conversation and feedback from a current user. This document records intended behavior, not a claim that the features are implemented or released.

Implementation milestones and release checks: [Study Buddy implementation plan](../features/study-buddy/STUDY-BUDDY-IMPLEMENTATION-PLAN.md).

Platform-level sequence: [milestones P0–P8](../archive/earlier-plans/PLATFORM-MILESTONES.md). Shared structure and reuse rules: [platform structure decision](PLATFORM-STRUCTURE-DECISION.md).

## November 19 student-context and AI workflow roadmap

The owner requested all eight proposed workflows in the milestone planner: automatic assignment briefings, check-my-work/targeted recovery, review before submission, instructor feedback into study, exam preparation/delayed practice, course-change impact guidance, connections across explicitly selected courses and student-controlled editable memory. They are accepted **planning scope**. The [M1–M6 master plan](../STUDYONTIME_MASTER_PLAN.md) maps dependencies/backlog IDs; [simple demo/product status](DEMO-AND-PRODUCT-STATUS.md) separates implemented local foundations from future behavior.

Build shared student context over the existing academic/source/practice/conversation records. Use relevant authorized grades/feedback, explicit preferences and provisional Knowledge Mirror evidence to support teaching without another academic database or per-student model training. Preserve assignment-first help, student-requested direct explanations, saved/empty source choices, instructor authority, original-content fallbacks and explicit task confirmation. Detailed Canvas feedback availability, learning evidence, correction/retention and explicit dual-course boundaries require accepted contracts before implementation.

Current M1 remains open. Roadmap inclusion does not complete features, establish human/hosted quality, alter prior milestone numbering, or authorize implementation of every feature this turn, paid evaluation, production configuration, commits/pushes or deployment. A declared limited first product can release a narrower accepted scope while the full roadmap retains all eight.

Later November 19 the owner explicitly requested M1 completion and an M2 start. Local reliability fixes and the initial read-only [learning-evidence contract/projection](../features/learning-evidence/STUDENT_LEARNING_EVIDENCE_CONTRACT.md) now proceed alongside the still-open human/hosted/policy gates. This does not promote the prototype into released adaptive teaching or authorize production/Git/deployment actions.

## November 16–17 Knowledge Mirror showcase clarification

The owner requires Knowledge Mirror to show students their strengths and weaknesses, presented as explainable strengths in practice and areas to review. This is a core showcase workflow. Reuse current owned course material, reviewed practice results and explicit difficulty reports; let students inspect the evidence and continue studying in the existing assignment workspace.

Keep sparse, incomplete or unavailable evidence visible. Questions, reading activity and time spent do not establish proficiency. Reviewed practice remains provisional until the separate assessment-quality gates are met. Canvas grades, feedback and quiz details must retain their provenance and access restrictions; they do not automatically become concept-level mastery labels or training data. This direction does not authorize per-student model training, production enablement or deployment. The first local deterministic profile policy and its limits are documented in [the profile contract](../features/knowledge-mirror/KNOWLEDGE_MIRROR_PROFILE.md).

## November 11 approved research-backed tutor direction

The owner approved web research with course alignment: reliable public web resources provide broad explanations and class materials supply supplementary course context. Assignment instructions, instructor-required methods, rubrics, grades and deadlines remain authoritative course facts; the web cannot establish missing private requirements. This supersedes the earlier selected-PDF-only answer boundary below, while retaining the assignment-first workspace, source ownership, original-content fallbacks and production release gates.

Default to a concise direct answer. **Detailed lesson** is an explicit student option, with intuition, steps, a worked hypothetical example and a check-your-understanding prompt. Keep long sections collapsible. Distinguish clickable web references from exact PDF-page and assignment citations. Students can choose class-only help; a general web-supported question must not require uploading or selecting a PDF. Missing course coverage should not prevent a useful general explanation. Identify unavailable research, uncertainty and conflicting course instructions without inventing authority or promising coverage of every question.

Public search receives only a bounded generalized academic topic. Class files, assignment text, private URLs, account identifiers and full conversations are not supplied to the web-search call. Topic planning and final synthesis may use authorized course context through the existing AI provider, with remote search tools disabled for those calls. Reuse recent research for explicit follow-ups when appropriate; bound search calls, input/output, time and expense, including tool fees. Fetched web material remains untrusted evidence. Never treat general web teaching or optional practice as verified understanding.

This is approved implementation direction; actual capability and staging/live quality evidence must be recorded in the check log. It does not mark the wider roadmap or production release complete.

## October 27 review authority decision

The owner selected **project owner only initially** for pilot practice-rubric approval. Implement owner-only authenticated preview/approval/withdrawal with an explicit configured application user ID; leave it unavailable when unset. This does not authorize hosted configuration changes, real-account provisioning without a confirmed target, verified mastery claims, or production release. Workflow and remaining inputs: [owner review and evaluation](../features/knowledge-mirror/KNOWLEDGE_MIRROR_OWNER_REVIEW.md).

## Core promise

October 21 owner extension: develop an opt-in Knowledge Mirror over the existing platform. Start with the [architecture audit](../features/knowledge-mirror/KNOWLEDGE_MIRROR_ARCHITECTURE.md), [implementation phases](../features/knowledge-mirror/KNOWLEDGE_MIRROR_IMPLEMENTATION_PLAN.md) and [data model](../features/knowledge-mirror/KNOWLEDGE_MIRROR_DATA_MODEL.md), followed by a tested backend foundation. Keep material availability, student questions, practice, self-report and verified understanding distinct. This authorizes incremental development earlier than the prior P8 personalization sequence, while preserving assignment-first study, production release gates and existing tracking. It does not authorize production enablement, collaboration, billing or deployment, and does not close earlier platform milestones.

October 9 platform clarification: Academic Copilot provides two connected services—keeping up with assignments and studying with Study Buddy. Study Buddy reuses the existing course connection, assignment instructions/status/deadlines, tasks, activity and eligible course materials. Do not create a separate academic record system or require students to repeat information already available. Keep tracking useful independently of Study Buddy availability.

**Your assignment and the course material you need to complete it, together in one workspace.**

Study Buddy is intended to become a primary selling point of Academic Copilot. Its strongest benefit is reducing the time and effort spent switching between Canvas, lecture files, notes, textbooks, and a separate AI application. Source-grounded document chat supports that goal; the complete assignment workflow is the product.

## User evidence

A current user described repeatedly referring to lecture slides while completing multipart assignments. Downloading PDFs or large slide decks, uploading them into another AI application, and waiting for processing interrupts their work. They value having those materials already interpreted and available alongside the assignment, and expressed willingness to pay for that convenience.

Treat this as qualitative feedback from one user. The reported waiting times and willingness to pay are not measured performance benchmarks or validated market-wide demand.

## Approved priorities

October 9 clarification: minimize student setup before a useful study session. Prepare relevant course context, suggest an editable initial source selection for new assignment sessions, and offer useful starting questions without requiring students to type their first prompt. Preserve saved choices. Prioritize direct entry from deadline- and study-activity-based recommendations. Task completion and logged minutes describe activity, not topic mastery; personalization from demonstrated understanding remains a later step. Local implementation evidence is recorded in the check log; production release remains separate.

1. Import accessible materials from the student's selected Canvas courses after they enable course sync. Do not require downloading and re-uploading every lecture.
2. Process new or changed material in the background so it is ready before the student starts an assignment. Display ready, processing, failed, and unsupported states; never promise instant processing of every large deck.
3. Open assignments with their instructions and suggested relevant lectures already in context. Students can change the course, assignment, and source selection; the active context stays visible.
4. Keep instructions, a concise checklist, Study Buddy, and the cited source viewer in one workspace. On mobile, use tabs rather than cramped columns.
5. Give concise, source-grounded explanations with page/slide citations that open the original material at the relevant location, ideally highlighting the supporting passage.
6. Support multipart work with editable steps and progress. Preview proposed tasks before saving them to the planner.

Prioritize this flow ahead of audio summaries, generated presentations, extensive personalization, or a large flashcard feature set.

## Main workflow

Open assignment → see requirements → ask a contextual question → receive a cited explanation → open the cited slide beside the answer → continue working.

Students should not need to repeat the course name, paste the assignment instructions, or reselect every source on each question. Follow-up questions retain the current conversation and source scope. Changing courses must not carry private or irrelevant context into another course.

## Example for communicating the concept

This is an illustrative future workflow with fictional assignment requirements and slide references, not a demonstration using an actual student's course.

Course: Mechanics of Materials.
Assignment: Analyze a simply supported beam under a uniformly distributed load.

**Student:** “How should I start the beam analysis section of this assignment?”

**Study Buddy:** “Your assignment asks for the support reactions, shear-force and bending-moment diagrams, and maximum bending stress. Lecture 5, slides 12–18 explain the method. Start by drawing a free-body diagram and labeling the supports, span, and distributed load.”

**Action:** **Open slide 12** — the slide opens beside the assignment and conversation.

**Student:** “Which equation should I use to calculate the bending stress?”

**Study Buddy:** “Lecture 6, slide 9 gives the flexure formula, σ = My/I. For maximum stress, use the largest bending-moment magnitude from your diagram and the distance to the outermost fiber. Check that the beam and loading satisfy the assumptions listed on that slide.”

**Action:** **Open slide 9** · **Add this step to my checklist**.

The feature should produce this experience only when the selected sources actually support those requirements, references, and explanations.

## Source and answer rules

- Keep Canvas instructor material, textbooks, and student notes distinguishable.
- Preserve document versions and original page/slide locations. Update searchable sources when files change; stop retrieving deleted or inaccessible material.
- Never invent a slide number, assignment requirement, policy, textbook passage, or grade consequence.
- Identify missing material and conflicting instructions. A confident-looking answer is not a substitute for evidence.
- Label general explanations separately from course-specific facts.
- Start with short answers and offer Explain more, Give an example, Quiz me, Save note, and Add review task where relevant.
- Support student-provided textbook files and accessible course resources. A textbook title or publisher-portal link does not establish access to the book.

## Technical direction

Reuse the existing Next.js application, authentication, MySQL, private document storage, Canvas sync, tasks, and summary caching.

Build a background import/extraction/indexing pipeline. Preserve PDF pages and PPTX slide boundaries; handle scanned/image-heavy material explicitly. Add semantic retrieval alongside keyword search with user/course/source filters enforced before retrieval. Send bounded relevant passages and compact conversation history to the model rather than an entire textbook per question.

Persist course-scoped conversations, source versions, citations, saved outputs, and later practice attempts. Enforce authorization on originals, retrieval, conversations, generated outputs, and task actions. Track actual AI usage, cache reusable outputs, and avoid duplicate processing.

## Commercial direction: hypothesis, not finalized pricing

Start by evaluating a subscription with an included usage allowance and optional prepaid top-ups. Keep costs predictable and affordable for students; avoid unlimited usage or surprise overage charges. Show the price of expensive actions before generation and do not charge for reopening saved outputs or failed requests.

An earlier proposal used $7.99/month, a limited free trial/tier, and optional top-ups. Prices, credit weights, course limits, storage/page allowances, and margins remain hypotheses to validate through actual usage, processing costs, conversion, retention, and heavy-user behavior. Model token costs alone do not establish profitability.

## Delivery sequence

1. Reliable course workspace: source selection, background imports, saved chat, precise citations, and an integrated source viewer.
2. Learning and action: contextual assignment support, editable study steps, and practice with feedback.
3. Paid pilot: billing, server-enforced entitlements, usage accounting, allowances, and spending controls.
4. Personalization: weak-topic tracking, spaced review, and exam preparation plans informed by demonstrated performance.

## Release constraints

Study Buddy remains disabled in production by default while local development continues. Its release switch is NEXT_PUBLIC_STUDY_BUDDY_ENABLED. Do not interpret this document as approval to re-enable or deploy it.

Other AI features remain available. If assignment, policy, or announcement summaries cannot be generated, retain their original non-AI content without disruptive AI error messages. Do not disable unrelated AI functionality when changing Study Buddy's release state.

Before re-release, validate real course-material questions and unanswerable questions, source/citation accuracy, follow-up context, file updates/deletion, tenant isolation, provider outages, costs, and desktop/mobile workflows. Passing mocked tests alone does not establish live model quality. Use a small invited pilot before broad paid release.

## Success measures

Measure time from opening an assignment to finding the relevant explanation, manual import steps avoided, application switching, repeat assignment-linked study sessions, citation usefulness, and variable cost per session. Validate willingness to pay with actual purchase behavior.

## Guidance for future changes

Read this document before changing Study Buddy, course-material ingestion, contextual study flows, or related monetization. Prefer changes that shorten the assignment-to-source-to-action workflow. Keep implemented status separate from planned behavior, and update this document when the owner approves a change in direction.
