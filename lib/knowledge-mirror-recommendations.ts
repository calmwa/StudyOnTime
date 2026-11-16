import { knowledgeGraph, knowledgeQuery, knowledgeCourseOwned } from "./knowledge-mirror-store";
import { studyContext } from "./study-workspace";
import { assignmentText } from "./assignment-overview";
import { explicitlyMentionsConcept } from "./knowledge-mirror-tracking";
import { suggestKnowledgeReviews, knowledgeDeadlineReason } from "./knowledge-mirror-review-policy";

export async function knowledgeAssignmentReviews(userId: string, assignmentId: string, now = new Date()) {
  const context = await studyContext(userId, assignmentId);
  if (!context || !await knowledgeCourseOwned(userId, context.assignment.courseId)) return null;
  const { assignment } = context;
  const empty = { assignmentId, courseId: assignment.courseId, dueAt: assignment.dueAt, deadlineReason: knowledgeDeadlineReason(assignment.dueAt, now), suggestions: [] as ReturnType<typeof suggestKnowledgeReviews>, truncated: false, prerequisiteSuggestionsAvailable: false };
  if (!assignment.status.eligibleForStudyRecommendation) return empty;
  const graph = await knowledgeGraph(userId, assignment.courseId);
  const aliases = await knowledgeQuery<{concept_id: string; name: string}>("SELECT concept_id,name FROM knowledge_aliases WHERE user_id=? AND course_id=? ORDER BY id LIMIT 1001", [userId, assignment.courseId]);
  const linked = new Set(context.sources.filter(source => source.assignmentLink && source.assignmentLink.origin !== "module_context").map(source => source.id));
  const text = `${assignment.name}\n${assignmentText(assignment.description)}`;
  const candidates = graph.nodes.map(node => {
    const mentioned = [node.name, ...aliases.slice(0, 1000).filter(alias => alias.concept_id === node.id).map(alias => alias.name)].some(term => explicitlyMentionsConcept(text, term));
    const evidence = graph.evidence.filter(item => item.conceptId === node.id && (mentioned || linked.has(item.documentId)));
    return { id: node.id, name: node.name, events: graph.events.filter(event => event.conceptId === node.id), evidence, association: mentioned ? "instructions" as const : evidence.length ? "linked_source" as const : null };
  });
  return { ...empty, suggestions: suggestKnowledgeReviews(candidates, now), truncated: graph.truncated || aliases.length > 1000 };
}
