import { assignmentOverview } from "./assignment-overview";
import { retrieveStudyPassages, studyTerms } from "./study-retrieval";
import { studyChunks, type StudyContext, type StudyCitation } from "./study-workspace";

export interface StudySuggestion extends StudyCitation { excerpt: string; origin?: "assignment_link" | "module_context" | "text_match"; }
const administrativeTerms = new Set("submit submission upload due date deadline point grade rubric file pdf answer question complete completion requirement required task format page word length instruction assessment homework project report".split(" "));

/** Local search only: opening an assignment never starts a paid generation or
 * silently changes the student's source selection. Suggestions are not evidence
 * that a lecture is required reading. */
export async function suggestStudySources(userId: string, context: StudyContext): Promise<StudySuggestion[]> {
  if (!context.sources.length) return [];
  const linked: StudySuggestion[] = context.sources.filter(source => source.assignmentLink).map(source => ({ documentId: source.id, name: source.name,
    hash: source.hash, page: source.assignmentLink!.page, excerpt: source.assignmentLink!.excerpt, origin: source.assignmentLink!.origin || "assignment_link" }));
  linked.sort((a,b)=>Number(b.origin === "assignment_link") - Number(a.origin === "assignment_link"));
  if (linked.length >= 3) return linked.slice(0, 3);
  const description = assignmentOverview({ id: context.assignment.id, name: context.assignment.name, description: context.assignment.description, points_possible: 0 }).text;
  const query = studyTerms(`${context.assignment.name.slice(0, 300)} ${description.slice(0, 2000)}`)
    .filter(term => !administrativeTerms.has(term)).join(" ");
  if (!query) return linked;
  const chunks = await studyChunks(userId, context.assignment.courseId, context.sources.map(source => source.id));
  const ranked = retrieveStudyPassages(chunks, query);
  const seen = new Set<string>(linked.map(source => source.documentId));
  return [...linked, ...ranked.filter(chunk => {
    if (seen.has(chunk.document_id) || !context.sources.some(source => source.id === chunk.document_id && source.hash === chunk.hash)) return false;
    seen.add(chunk.document_id);
    return true;
  }).slice(0, 3 - linked.length).map(chunk => ({ documentId: chunk.document_id, name: chunk.file_name, hash: chunk.hash, page: chunk.page, excerpt: chunk.content.replace(/\s+/g, " ").trim().slice(0, 240), origin: "text_match" as const }))];
}
