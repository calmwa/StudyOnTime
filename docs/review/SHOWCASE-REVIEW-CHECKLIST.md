# Showcase and tutoring review checklist

November 19, 2026. This checklist prepares human review; it does not supply human approval or mark master M1 complete. Use with [the showcase rehearsal](SHOWCASE-PRACTICE-REHEARSAL.md), [evaluation plan](../EVALUATION_PLAN.md) and [owner practice review](../features/knowledge-mirror/KNOWLEDGE_MIRROR_OWNER_REVIEW.md).

## Fictional showcase packet

The existing private packet is `.local-test/showcase-review-20261117/`. It contains the original source PDF, assignment/student questions, separate proposed answers, draft data and `review.json`. The November 19 AI-assisted source/math check is in `.local-test/showcase-independent-review-20261119/`; it is supplementary analysis, not an independent human review. The packet retains `humanReviewed:0`, pending item decisions and no release approval.

1. Read `source.pdf`, `assignment.md` and `questions.md` before consulting `answer-review.md`. Confirm physical PDF pages, simplified assumptions and intended question scope.
2. Work each question independently, then compare its proposed answer, units, accepted formatting, criterion weights and concept/source binding. Check the incomplete strain example separately: a skipped part is missing evidence.
3. Decide the accepted unit-notation policy. Current prompts request exact unit strings; mathematically equivalent notation can need normalization or a different rubric policy. Do not infer a misconception solely from a formatting mismatch.
4. Confirm the profile language is fair: three distinct successes describe this narrow practice set, not whole-topic mastery. Wrong final answers do not identify their cause; the unattempted concept remains unknown.
5. Record the actual human reviewer, decision and rationale for each item in `review.json`. Leave undecided items pending. Editing this file does not bind/provision a rubric or grant authenticated owner approval.
6. For a later authorized target, revalidate the current account/course/assignment/source version and use the existing owner preview/approval workflow. Rehearsal fixture approvals are synthetic and do not approve the exported drafts.

Several numerical examples in the source are the same examples asked in the handout, including the alternate stress item. This is suitable for a guided software demonstration. It cannot establish independent transfer or retention. A learning evaluation needs a different reviewed problem whose worked answer has not been exposed, with assistance and delay recorded under a defined protocol.

## Existing two-course quality packet

Do not regenerate candidates because an older record said review was missing. `.local-test/study-quality-review-20261112-r2/` already contains `cases.json`, `RESPONSE-REVIEW.md`, graph/source review material and the private source references. The November 19 aggregate inspection found 50 pending candidate reviews, no human reference answers/reviewers in `cases.json`, and an unreviewed graph status. This does not imply no historical diagnostics exist elsewhere.

- Supply independent reference answers, citation/page expectations, required abstentions and reviewer decisions before using these cases as gold labels.
- Select actual conflicting passages where the draft requests them. Define follow-up/multipart cases and map the candidate mix to the fixed protocol before freezing its denominator.
- Review conceptual/relationship accuracy separately from exact quotation matches. Do not approve a prerequisite solely because its words appear in a source.
- When an actual-model run is authorized, retain quick/lesson/follow-up outputs, every failed/retried attempt, model/prompt/source versions, reported or unknown usage, total cost and complete-answer latency. A software rehearsal is a different result.

Keep private course text, answers, account identifiers and signed URLs outside Git. Human assessment review, hosted checks and student learning outcomes remain separate release gates; no configuration, deployment, account mutation or paid run is authorized by this checklist.
