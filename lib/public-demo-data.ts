import type { CourseData } from "@/components/CourseCard";
import { calculateCourseGrades, calculateRequiredScoreOnRemaining } from "./grades";

/** Fictional, server-generated fixtures. Never read or seed a student database. */
export function createPublicDemoCourses(now = Date.now()): CourseData[] {
  const subjects = [
    { code: "CS 201", name: "Data Structures", color: "#34d399", assignment: "Build a search index", type: "project", description: "Implement a search index using a hash table. Include tests for duplicate words and empty files. Submit your source code and a short explanation of time complexity." },
    { code: "STAT 210", name: "Statistics for Decisions", color: "#60a5fa", assignment: "Confidence interval practice", type: "assignment", description: "Complete five confidence interval problems. Show your calculations and explain what each interval means in context. Submit your worked solutions as a PDF." },
    { code: "ENG 102", name: "Writing and Research", color: "#c084fc", assignment: "Argument essay draft", type: "project", description: "Write a 1,000-word argument essay with a clear thesis. Include three credible sources, an opposing viewpoint, and a bibliography. Submit your draft for peer review." },
  ];
  return subjects.map((subject, index) => {
    const id = `preview-course-${index}`;
    const due = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
    const assignments = [
      { id: `${id}-graded`, name: "Foundations check", due_at: due(-168), points_possible: 50, score_received: 44 + index, is_graded: true, is_submitted: true, assignment_type: "quiz", description: "Complete the introductory knowledge check." },
      { id: `${id}-main`, name: subject.assignment, due_at: due(12 + index * 18), points_possible: 100, score_received: null, is_graded: false, is_submitted: false, assignment_type: subject.type, description: subject.description },
      { id: `${id}-overdue`, name: `${subject.code} weekly reflection`, due_at: due(-24 - index * 24), points_possible: 10, score_received: null, is_graded: false, is_submitted: false, assignment_type: "assignment", description: "Write a 250-word reflection on this week's key concepts. Include one example and one question you would like to discuss in class." },
      { id: `${id}-practice`, name: `${subject.code} optional practice`, due_at: due(72 + index * 24), points_possible: 0, score_received: null, is_graded: false, is_submitted: false, omit_from_final_grade: true, assignment_type: "reading", description: "Review the week's notes and complete the self-check exercises. This optional practice is worth zero points and does not count toward your grade." },
      { id: `${id}-exam`, name: `${subject.code} unit exam`, due_at: due(240 + index * 24), points_possible: 100, score_received: null, is_graded: false, is_submitted: false, assignment_type: "exam", description: "Review the first unit's concepts and practice questions. Prepare to explain your reasoning and solve new problems independently." },
    ];
    const categories = [{ id: `${id}-category`, name: "Coursework", weight: 100, assignments }];
    return { id, ...subject, term: "Sample semester", instructor: "Sample instructor", target_grade: 90, apply_assignment_group_weights: false, assignments, categories,
      grades: calculateCourseGrades(categories, undefined, { weighted: false }),
      requiredForA: calculateRequiredScoreOnRemaining(categories, 90, { weighted: false }),
      upcomingAssignments: assignments.filter(a => !a.is_graded && Date.parse(a.due_at) >= now).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)),
    };
  });
}
