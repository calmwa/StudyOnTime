# Knowledge Mirror strengths and review profile

November 17, 2026. Local showcase implementation; not production release or an educational-quality approval.

## Root cause and scope

The course graph projected source availability, questions and self-reports, while reviewed practice scores were available only through assignment practice history. Students could not see an explainable course-level summary of practice strengths and difficulties.

`lib/knowledge-mirror-profile.ts` derives a read-only profile over the existing graph and current reviewed practice. The authenticated graph GET composes both projections for one owned visible course. There is no new database, migration, model call, background job, trained model or persisted ability score. `components/KnowledgeProfilePanel.tsx` displays the results within `KnowledgeMirror.tsx`, linking to current PDF pages and the existing concept inspector/assignment handoff.

## Policy: recent-reviewed-practice-v1

This is a **StudyOnTime adaptation**, not an implementation of the research paper's BIRT, CPPFA or clustering models. The three-item threshold is an initial, transparent product rule; it has not been calibrated as a mastery threshold.

1. Revalidate saved responses against their current reviewed rubric, owner, course, assignment, source version and exact quotation. Recompute scores rather than trusting stored score fields. Omit malformed/inconsistent results.
2. Filter the requested course **before** selecting at most 100 recent attempts. Other courses cannot displace its evidence. Graph/source/history limits produce an explicit partial-profile notice.
3. For each currently visible concept, retain only the newest attempt per distinct item ID, including across rubric versions. Replays and repeated attempts cannot manufacture varied evidence. Equal timestamps use attempt/event ID ordering, consistent with the graph's deterministic history convention.
4. Require every criterion for that concept to be answered before including an item as fully answered. Skipped criteria indicate missing evidence. Partial credit on a fully answered item counts as lost points.
5. Consider at most the three most recent fully answered distinct items. All three with full marks give **Strengths in practice**. A loss of points on the latest item gives **Areas to review**. Other practice gives **Building evidence**; no practice gives **Not yet assessed**.
6. An active explicit difficulty report can place a concept in Areas to review. Show it separately from practice, with its date, including when practice has full marks. Clearing the report changes only that self-report signal; it does not erase practice mistakes. Questions, views, task completion and minutes never add scored evidence.

Each concept includes its reason, included item counts, latest included practice date, source references and separate self-report state. Profile output omits answer keys, rubric definitions and raw student responses. Scores remain provisional; the existing learning-event progress statuses are not promoted to verified understanding.

## Validation and remaining gates

Pure fixtures cover sparse evidence, three distinct successes, replays/repeated versions, newer mistakes/recovery, skipped and partial-credit criteria, activity-only abstention, difficulty clearing, withdrawn evidence, history limits and deterministic ordering. Integration runs on SQLite and disposable MySQL: authenticated reads/submissions, score recomputation, malformed rows, current source/review eligibility, cross-user/course isolation, more than 100 attempts in another course and no writes/provider calls during reads. Browser checks cover all categories, reasons, source links, keyboard inspector focus, assignment study handoff, mobile layout, failure and withdrawal.

Before a real showcase, prepare enough distinct source-backed reviewed items for the demonstrated concept and use actual deliberate practice, or clearly label synthetic demo records. Repeating one installed item cannot produce a strength. Human review must assess concept alignment, rubric correctness and whether these labels are useful. Canvas quiz-error/feedback ingestion and adaptation of Study Buddy teaching from this summary are separate work. The existing handoff opens the concept with an assignment; it does not claim automatic personalized tutoring or verified mastery.

The [README](../../README.md#testing-and-evaluation) identifies the historical verification baseline. Production switches, live configuration, and hosted behavior require separate validation.
