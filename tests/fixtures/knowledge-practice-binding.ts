/** Fictional reviewed keys and snapshots; no real account or course content. */
export const bindingFixture = () => ({
  question: {
    format: "reviewed-choice-question-v1", id: "fictional-force-definition", title: "Force definition",
    question: "Which definition matches force in the fictional source?",
    options: [{ id: "a", label: "A push or pull" }, { id: "b", label: "Elapsed time" }], correctOptionId: "a",
    source: { hash: "a".repeat(64), page: 3, quote: "Force is a push or pull acting on an object." },
    review: { reference: "fictional-key-review", reviewedAt: "2026-10-28T12:00:00.000Z" },
  },
  snapshot: {
    format: "practice-binding-snapshot-v1", userId: "fixture-student", courseId: "fixture-course", assignmentId: "fixture-assignment", documentId: "fixture-document", sourceHash: "a".repeat(64), truncated: false,
    nodes: [{ id: "b".repeat(64), name: "Force" }],
    evidence: [{ id: "c".repeat(64), conceptId: "b".repeat(64) as string | null, documentId: "fixture-document", hash: "a".repeat(64), page: 3, quote: "Fictional definition: Force is a push or pull acting on an object." }],
  },
});
