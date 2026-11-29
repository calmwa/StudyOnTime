# Current question generation and tutoring

Source inspection: November 19, 2026, active working checkout. This describes implemented paths, not the revision deployed on any hosted site. Read with the [product direction](STUDY-BUDDY-PRODUCT-DIRECTION.md), [tutoring design](../AI_TUTORING_DESIGN.md) and [progress](../DEVELOPMENT_PROGRESS.md).

## Four different question paths

| Path | Where questions come from | How answers are used |
| --- | --- | --- |
| Assignment starters | Three templates in `prepareStudyAssignment`: get started, explain a key concept, and choose material to review. Assignment name and current source suggestions supply context. | Creating buttons makes no model call. Clicking one submits a normal tutoring request. |
| Generated self-study quiz | `/api/rag/quiz` selects up to eight eligible course passages, by topic ranking or the first available passages. AI is asked for 3–5 questions, answers, explanations and source numbers. | The client receives answers for reveal-and-review. This route does not collect or score a student attempt or update the Knowledge Mirror profile. |
| Reviewed Knowledge Mirror practice | Authored, versioned packages with prompts, concept/source mappings and choice or numeric keys pass the owner preview/approval workflow. | Students see public questions, not private rubric keys. Code scores submitted answers and records eligible attempts. This is a different path from the generated quiz. |
| Lesson check question | Research-backed detailed lessons can contain an AI-generated optional check-your-understanding question. | It is teaching content; it does not automatically become an approved/scored practice item. |

The quiz parser checks question count, nonempty fields and source-number bounds. It does not independently verify every generated answer, question quality or concept mapping. If generation or parsing fails, the route offers up to three passage-based recall prompts with the original passages as answers. If no matching material exists, it returns a visible error instead of generating an ungrounded quiz. The reviewed-practice catalog never invents prompts for legacy rubrics that lack authored presentation.

Source entry points: [starter preparation](../../lib/study-preparation.ts), [quiz route](../../app/api/rag/quiz/route.ts), [quiz parser](../../lib/quiz.ts), [practice catalog](../../lib/knowledge-mirror-practice.ts), [package review](../../lib/knowledge-mirror-practice-review.ts), [mechanical scorer](../../lib/knowledge-mirror-assessment.ts).

## Assignment tutoring

1. Authenticate the student and resolve their owned assignment, course facts, saved source selection and conversation revision. Preserve explicit source choices, including an empty selection.
2. Resolve currently eligible source versions and retrieve relevant page-level passages from selected materials. Lexical retrieval is the baseline; optional semantic retrieval adds embeddings and falls back to lexical results when unavailable.
3. In the original class-material path, send bounded passages, assignment context, recent student questions and the final request to the configured AI provider. Without relevant passages, explain the missing evidence.
4. With the research extension enabled, honor class-only or web-plus-class selection. Web mode first plans a generalized academic topic, then performs at most one search in the research stage, then synthesizes a tool-free answer. Reuse eligible recent research for follow-ups. Course requirements must come from assignment/class evidence; public research cannot supply missing private facts.
5. Validate structured output, source references and exact class/assignment quotations. Check arithmetic operations explicitly declared in the supported calculation format. These checks do not certify formula selection, unit consistency, omitted calculations or overall teaching quality.
6. Recheck assignment/source access and versions before saving the question and validated answer. Reject stale or conflicting writes. Track usage and preserve saved conversations/original documents when generation fails.

Quick answers are concise. Detailed lessons request intuition, steps, a hypothetical worked example, common mistakes and an optional check question. Explain-more and example actions retain the original topic and require the corresponding source scope. Prior generated answers are not authoritative course evidence. The course workspace and general research entry points reuse parts of the same infrastructure, with different context/persistence boundaries.

The public search receives a generalized topic, not the private course passages or full conversation. Authorized private context can still be sent to the configured AI provider for planning and final synthesis. Avoid describing this as entirely local processing.

Source entry points: [assignment handler](../../app/api/study/workspace/route.ts), [course handler](../../app/api/study/course/route.ts), [general research handler](../../app/api/study/research/route.ts), [research orchestration](../../lib/study-research.ts), [answer validation](../../lib/study-answer.ts), [semantic retrieval](../../lib/study-semantic.ts).

## Current profile integration and limits

Reviewed practice is scored mechanically against current keys. Choice answers must match; numeric answers must satisfy the configured tolerance and normalized expected unit. Skipped criteria remain unanswered. Result persistence and reads enforce owner/course/assignment/source/version eligibility and retry identity. A score remains provisional rather than verified understanding.

Knowledge Mirror derives a read-only course profile from current reviewed attempts and explicit difficulty reports. Three distinct, fully answered recent items with full marks can yield a practice-strength label. Lost points on the latest item or an active difficulty report can indicate review; limited or missing evidence remains visible. Repeating one item cannot manufacture a strength. See the exact [profile policy](../features/knowledge-mirror/KNOWLEDGE_MIRROR_PROFILE.md).

The concept handoff proposes a question and eligible sources in the assignment workspace. The student reviews and sends the question; their source selection is preserved. This is contextual navigation, not an implemented adaptive teaching-action selector.

The complete profile-to-tutor adaptive loop remains unfinished, but November 19 now connects the initial [learning-context builder](../../lib/student-learning-context.ts) through a private whitelist to final explanations in persistent assignment/course workspaces. Relevant provisional practice and explicit difficulty can inform an explanation under current selected sources; empty scope is preserved, planner/search do not receive this summary, and a changed projection is rejected before save/return. The ephemeral dashboard is excluded until it has explicit learner source selection. This does not implement an evaluated teaching-action selector, misconception diagnosis, difficulty calibration or automatic next reviewed assessment. Detailed Canvas quiz-error/instructor-feedback ingestion remains missing; ordinary chat/time/task completion never establishes mastery. No per-student fine-tuning or automatic training is implemented. See [the integration record](../features/learning-evidence/M2-TUTOR-CONTEXT-INTEGRATION.md).

## AI use and operating boundaries

Template starters, reviewed-practice scoring and profile derivation need no model call. A class-material answer generally needs one answer-generation call, with optional embeddings when semantic retrieval is enabled. A fresh web-assisted answer can use a planner call, a research call and a synthesis call; reuse, fallback and direct supported arithmetic change that count. Pure supported arithmetic requests in the research path can be answered by code without generation.

Provider/model selection comes from the relevant server configuration; this source audit does not identify the provider running on a hosted target. Request limits, bounded context/output, usage reservations and configured operating budgets restrict calls. Those controls are not validated student billing or a promise that every call has known invoice cost.

Feature switches and hosted configuration determine availability. Local controlled tests establish software behavior, not human-reviewed teaching correctness, independent learning gains or production enablement. Current human/hosted acceptance gates remain open.
