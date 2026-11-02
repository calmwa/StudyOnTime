/** Shared academic rules. These facts are independent: completing a local task
 * or excluding an assignment from grades does not establish Canvas submission. */
export interface AssignmentStatusInput {
  is_submitted?: boolean | number | null;
  is_graded?: boolean | number | null;
  is_excused?: boolean | number | null;
  is_completed_locally?: boolean | number | null;
}

const flag = (value: boolean | number | null | undefined): boolean | null =>
  value === true || value === 1 ? true : value === false || value === 0 ? false : null;

export function assignmentStatus(input: AssignmentStatusInput) {
  const submitted = flag(input.is_submitted);
  const graded = flag(input.is_graded);
  const excused = flag(input.is_excused);
  const completedLocally = flag(input.is_completed_locally);
  const status = excused ? "excused" : graded ? "graded" : submitted ? "submitted" : completedLocally ? "completed_locally"
    : [submitted, graded, excused, completedLocally].every(value => value === false) ? "unfinished" : "unknown";
  return { submitted, graded, excused, completedLocally, status,
    // Legacy dashboard transports may omit flags. Preserve existing eligibility
    // while retaining unknown factual values instead of inventing false facts.
    eligibleForStudyRecommendation: ![submitted, graded, excused, completedLocally].some(value => value === true),
  };
}
