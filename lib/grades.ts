export interface GradingScale {
  A: number;
  B: number;
  C: number;
  U: number; // UNCC Graduate: Unsatisfactory (<70)
}

export const UNCC_GRADUATE_SCALE: GradingScale = {
  A: 90.0,
  B: 80.0,
  C: 70.0,
  U: 0.0,
};

export interface CategoryWithAssignments {
  id: string;
  name: string;
  weight: number; // e.g. 30 (representing 30%)
  assignments: {
    id: string;
    name: string;
    points_possible: number;
    score_received: number | null;
    simulated_score?: number | null;
    is_graded: boolean;
    is_submitted?: boolean;
    due_at?: string | null;
    assignment_type?: string;
    is_excused?: boolean;
    omit_from_final_grade?: boolean;
  }[];
}

export interface CourseGradeResult {
  currentGradePercent: number | null;
  currentLetterGrade: string;
  projectedGradePercent: number | null;
  projectedLetterGrade: string;
  gradedWeightSum: number;
  totalWeightSum: number;
  gradeSource: "canvas" | "estimate" | "unavailable";
  gradingMode: "weighted" | "points";
  gradeStatus?: "available" | "unavailable" | "hidden";
  categoryBreakdown: {
    id: string;
    name: string;
    weight: number;
    earnedScorePercent: number | null;
    simulatedScorePercent: number | null;
    totalPossibleInCat: number;
    totalEarnedInCat: number;
  }[];
}

/**
 * Returns letter grade based on UNCC graduate scale or course custom scale
 */
export function getLetterGrade(percentage: number | null, scale: GradingScale = UNCC_GRADUATE_SCALE): string {
  if (percentage === null || isNaN(percentage)) return "N/A";
  if (percentage >= scale.A) return "A";
  if (percentage >= scale.B) return "B";
  if (percentage >= scale.C) return "C";
  return "U";
}

/**
 * Computes both the current standing (based on graded items) and projected standing (factoring in simulated scores)
 */
export function calculateCourseGrades(
  categories: CategoryWithAssignments[],
  customScale?: GradingScale,
  options?: {
    weighted?: boolean;
    canvas?: {
      status: "available" | "unavailable" | "hidden";
      currentScore: number | null;
      currentGrade: string | null;
    };
  }
): CourseGradeResult {
  const scale = customScale || UNCC_GRADUATE_SCALE;
  const validCategories = categories.map((category) => ({
    ...category,
    weight: Number.isFinite(category.weight) && category.weight > 0 ? category.weight : 0,
    assignments: category.assignments.filter((assignment) => !assignment.is_excused && !assignment.omit_from_final_grade),
  }));
  const weighted = options?.weighted ?? validCategories.some((category) => category.weight > 0);

  let weightedEarnedSum = 0;
  let gradedWeightSum = 0;

  let projectedWeightedEarnedSum = 0;
  let projectedActiveWeight = 0;
  let totalWeightSum = 0;

  const categoryBreakdown = validCategories.map((cat) => {
    totalWeightSum += cat.weight;

    // Filter graded assignments for current score
    const gradedAssignments = cat.assignments.filter(
      (a) => a.is_graded && a.score_received !== null && a.points_possible > 0
    );
    const gradedExtraCredit = cat.assignments.filter(
      (a) => a.is_graded && a.score_received !== null && a.points_possible === 0
    );

    let earnedScorePercent: number | null = null;
    let totalEarnedInCat = 0;
    let totalPossibleInCat = 0;

    if (gradedAssignments.length > 0) {
      gradedAssignments.forEach((a) => {
        totalEarnedInCat += a.score_received ?? 0;
        totalPossibleInCat += a.points_possible;
      });
      gradedExtraCredit.forEach((a) => { totalEarnedInCat += a.score_received ?? 0; });

      earnedScorePercent = (totalEarnedInCat / totalPossibleInCat) * 100;
      weightedEarnedSum += (earnedScorePercent * cat.weight) / 100;
      gradedWeightSum += cat.weight;
    }

    // For projected score: use actual score if graded, otherwise use simulated_score if available
    let simulatedEarnedInCat = 0;
    let simulatedPossibleInCat = 0;

    cat.assignments.forEach((a) => {
      if (a.points_possible > 0) {
        if (a.is_graded && a.score_received !== null) {
          simulatedEarnedInCat += a.score_received;
          simulatedPossibleInCat += a.points_possible;
        } else if (a.simulated_score !== null && a.simulated_score !== undefined) {
          simulatedEarnedInCat += a.simulated_score;
          simulatedPossibleInCat += a.points_possible;
        }
      } else if (a.is_graded && a.score_received !== null) simulatedEarnedInCat += a.score_received;
    });

    let simulatedScorePercent: number | null = null;
    if (simulatedPossibleInCat > 0) {
      simulatedScorePercent = (simulatedEarnedInCat / simulatedPossibleInCat) * 100;
      projectedWeightedEarnedSum += (simulatedScorePercent * cat.weight) / 100;
      projectedActiveWeight += cat.weight;
    } else if (earnedScorePercent !== null) {
      projectedWeightedEarnedSum += (earnedScorePercent * cat.weight) / 100;
    }

    return {
      id: cat.id,
      name: cat.name,
      weight: cat.weight,
      earnedScorePercent,
      simulatedScorePercent,
      totalPossibleInCat,
      totalEarnedInCat,
    };
  });

  // Normalize the local current-grade estimate.
  let currentGradePercent: number | null = null;
  if (weighted && gradedWeightSum > 0) {
    currentGradePercent = (weightedEarnedSum / gradedWeightSum) * 100;
  } else if (!weighted) {
    const assignments = validCategories.flatMap((category) => category.assignments);
    const possible = assignments.reduce((sum, assignment) => sum + (assignment.is_graded && assignment.score_received !== null && assignment.points_possible > 0 ? assignment.points_possible : 0), 0);
    const earned = assignments.reduce((sum, assignment) => sum + (assignment.is_graded && assignment.score_received !== null ? assignment.score_received : 0), 0);
    if (possible > 0) currentGradePercent = earned / possible * 100;
    const totalPossible = assignments.reduce((sum, assignment) => sum + (assignment.points_possible > 0 ? assignment.points_possible : 0), 0);
    gradedWeightSum = totalPossible > 0 ? possible / totalPossible * 100 : 0;
  }

  // Normalize Projected Grade
  let projectedGradePercent: number | null = null;
  if (weighted && projectedActiveWeight > 0) {
    // Empty groups and groups with no supplied scores must not count as zeros.
    projectedGradePercent = projectedWeightedEarnedSum / projectedActiveWeight * 100;
  } else if (!weighted) {
    const assignments = validCategories.flatMap((category) => category.assignments);
    let earned = 0;
    let possible = 0;
    for (const assignment of assignments) {
      if (assignment.points_possible > 0) {
        const score = assignment.is_graded && assignment.score_received !== null ? assignment.score_received : assignment.simulated_score;
        if (score !== null && score !== undefined && Number.isFinite(score)) {
          earned += score;
          possible += assignment.points_possible;
        }
      } else if (assignment.is_graded && assignment.score_received !== null) earned += assignment.score_received;
    }
    if (possible > 0) projectedGradePercent = earned / possible * 100;
  }

  const localCurrent = currentGradePercent;
  let currentLetterGrade = getLetterGrade(localCurrent, scale);
  let gradeSource: CourseGradeResult["gradeSource"] = "estimate";
  if (options?.canvas) {
    currentGradePercent = options.canvas.status === "available" && Number.isFinite(options.canvas.currentScore)
      ? options.canvas.currentScore
      : null;
    currentLetterGrade = options.canvas.status === "available" ? options.canvas.currentGrade || "N/A" : "N/A";
    gradeSource = options.canvas.status === "available" ? "canvas" : "unavailable";
  }

  return {
    currentGradePercent: currentGradePercent !== null ? Math.round(currentGradePercent * 100) / 100 : null,
    currentLetterGrade,
    projectedGradePercent: projectedGradePercent !== null ? Math.round(projectedGradePercent * 100) / 100 : null,
    projectedLetterGrade: getLetterGrade(projectedGradePercent, scale),
    gradedWeightSum,
    totalWeightSum,
    gradeSource,
    gradingMode: weighted ? "weighted" : "points",
    ...(options?.canvas ? { gradeStatus: options.canvas.status } : {}),
    categoryBreakdown,
  };
}

/**
 * Calculates the minimum score required on the remaining uncompleted assignments / final exam to secure target percentage (e.g. 90 for A)
 */
export function calculateRequiredScoreOnRemaining(
  categories: CategoryWithAssignments[],
  targetPercent: number = 90.0,
  options?: { weighted?: boolean }
): { requiredAveragePercent: number | null; isAchievable: boolean } {
  const includedCategories = categories.map((category) => ({
    ...category,
    assignments: category.assignments.filter((assignment) => !assignment.is_excused && !assignment.omit_from_final_grade),
  }));
  const weighted = options?.weighted ?? includedCategories.some((category) => Number.isFinite(category.weight) && category.weight > 0);
  if (!weighted) {
    const assignments = includedCategories.flatMap((category) => category.assignments);
    const totalPossible = assignments.reduce((sum, assignment) => sum + (Number.isFinite(assignment.points_possible) && assignment.points_possible > 0 ? assignment.points_possible : 0), 0);
    const earned = assignments.reduce((sum, assignment) => sum + (assignment.is_graded && assignment.score_received !== null && Number.isFinite(assignment.score_received) ? assignment.score_received : 0), 0);
    const remaining = assignments.reduce((sum, assignment) => sum + (!assignment.is_graded && Number.isFinite(assignment.points_possible) && assignment.points_possible > 0 ? assignment.points_possible : 0), 0);
    if (totalPossible <= 0 || !Number.isFinite(targetPercent)) return { requiredAveragePercent: null, isAchievable: false };
    const needed = targetPercent / 100 * totalPossible - earned;
    if (remaining <= 0) return { requiredAveragePercent: null, isAchievable: needed <= 0 };
    const requiredAveragePercent = needed / remaining * 100;
    return { requiredAveragePercent: Math.round(requiredAveragePercent * 10) / 10, isAchievable: requiredAveragePercent <= 100 };
  }
  let earnedWeightPoints = 0;
  let remainingWeightPoints = 0;
  let activeWeightSum = 0;

  includedCategories.forEach((cat) => {
    const weight = Number.isFinite(cat.weight) && cat.weight > 0 ? cat.weight : 0;
    const totalPossible = cat.assignments.reduce(
      (sum, assignment) =>
        sum +
        (Number.isFinite(assignment.points_possible) && assignment.points_possible > 0
          ? assignment.points_possible
          : 0),
      0
    );

    // A category without any regular points has no defined percentage. Zero-point
    // extra-credit work can improve a category, but cannot establish its denominator.
    if (weight === 0 || totalPossible === 0) return;

    activeWeightSum += weight;

    const earnedPoints = cat.assignments.reduce((sum, assignment) => {
      if (!assignment.is_graded || assignment.score_received === null || !Number.isFinite(assignment.score_received)) {
        return sum;
      }

      // Include earned extra credit (zero points possible) in the numerator.
      return sum + assignment.score_received;
    }, 0);

    const remainingPossible = cat.assignments.reduce((sum, assignment) => {
      if (assignment.is_graded || !Number.isFinite(assignment.points_possible) || assignment.points_possible <= 0) {
        return sum;
      }
      return sum + assignment.points_possible;
    }, 0);

    earnedWeightPoints += weight * (earnedPoints / totalPossible);
    remainingWeightPoints += weight * (remainingPossible / totalPossible);
  });

  if (activeWeightSum <= 0 || !Number.isFinite(targetPercent)) {
    return { requiredAveragePercent: null, isAchievable: false };
  }

  // Normalize the target when configured category weights do not add to 100.
  const targetWeightPoints = (targetPercent / 100) * activeWeightSum;

  if (remainingWeightPoints <= 0) {
    return {
      requiredAveragePercent: null,
      isAchievable: earnedWeightPoints >= targetWeightPoints,
    };
  }

  const neededWeightPoints = targetWeightPoints - earnedWeightPoints;
  const requiredAveragePercent = (neededWeightPoints / remainingWeightPoints) * 100;

  return {
    requiredAveragePercent: Math.round(requiredAveragePercent * 10) / 10,
    // A value at or below zero means the target is already secured even if the
    // student earns no more points, so it is achievable too.
    isAchievable: requiredAveragePercent <= 100,
  };
}
