# Study Buddy: product direction and workflow contract

Saved September 16, 2026, from the project owner's approved planning conversation and feedback from a current user. This document records intended behavior, not a claim that the features are implemented or released.

## Core promise

**Your assignment and the course material you need to complete it, together in one workspace.**

Study Buddy is intended to become a primary selling point of Academic Copilot. Its strongest benefit is reducing the time and effort spent switching between Canvas, lecture files, notes, textbooks, and a separate AI application. Source-grounded document chat supports that goal; the complete assignment workflow is the product.

## User evidence

A current user described repeatedly referring to lecture slides while completing multipart assignments. Downloading PDFs or large slide decks, uploading them into another AI application, and waiting for processing interrupts their work. They value having those materials already interpreted and available alongside the assignment, and expressed willingness to pay for that convenience.

Treat this as qualitative feedback from one user. The reported waiting times and willingness to pay are not measured performance benchmarks or validated market-wide demand.

## Approved priorities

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
