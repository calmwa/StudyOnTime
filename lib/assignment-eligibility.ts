import { assignmentStatus } from "./assignment-status.ts";

export interface RecommendationAssignment {
  is_graded?: boolean | number;
  is_submitted?: boolean | number;
  is_completed_locally?: boolean | number;
  is_excused?: boolean | number;
  omit_from_final_grade?: boolean | number;
  due_at?: string | null;
  points_possible?: number | null;
}

export interface RecommendationCategory {
  weight?: number | null;
  assignments?: RecommendationAssignment[];
}

export function isActionableAssignment(assignment: RecommendationAssignment): boolean {
  // Grade-priority cards retain their grade-inclusion filter. General study
  // eligibility is separate: omitted coursework can still be worth studying.
  return assignmentStatus(assignment).eligibleForStudyRecommendation && !Boolean(assignment.omit_from_final_grade);
}

export function categoryPriorityWeight(
  category: RecommendationCategory,
  categories: RecommendationCategory[],
  applyAssignmentGroupWeights?: boolean
): { percent: number; basis: "group" | "points" } {
  const totalGroupWeight = categories.reduce((sum, item) => sum + (typeof item.weight === "number" && Number.isFinite(item.weight) && item.weight > 0 ? item.weight : 0), 0);
  const usePoints = applyAssignmentGroupWeights === false || (applyAssignmentGroupWeights === undefined && totalGroupWeight === 0);
  if (!usePoints) return { percent: typeof category.weight === "number" && Number.isFinite(category.weight) ? category.weight : 0, basis: "group" };

  const totalPoints = categories.reduce((sum, item) => sum + (item.assignments || []).reduce((inner, assignment) => {
    if (Boolean(assignment.is_excused) || Boolean(assignment.omit_from_final_grade)) return inner;
    const points = Number(assignment.points_possible);
    return inner + (Number.isFinite(points) && points > 0 ? points : 0);
  }, 0), 0);
  const categoryPoints = (category.assignments || []).reduce((sum, assignment) => {
    if (Boolean(assignment.is_excused) || Boolean(assignment.omit_from_final_grade)) return sum;
    const points = Number(assignment.points_possible);
    return sum + (Number.isFinite(points) && points > 0 ? points : 0);
  }, 0);
  return { percent: totalPoints > 0 ? (categoryPoints / totalPoints) * 100 : 0, basis: "points" };
}
