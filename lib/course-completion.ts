import type { CourseData } from "@/components/CourseCard";

export function updateCourseCompletion(courses: CourseData[], id: string, completed: boolean): CourseData[] {
  const now = Date.now();
  return courses.map(course => {
    if (!course.assignments?.some(assignment => assignment.id === id)) return course;
    const assignments = course.assignments.map(assignment => assignment.id === id ? { ...assignment, is_completed_locally: completed } : assignment);
    return { ...course, assignments,
      categories: course.categories.map(category => ({ ...category, assignments: (category.assignments || []).map(assignment => assignment.id === id ? { ...assignment, is_completed_locally: completed } : assignment) })),
      upcomingAssignments: assignments.filter(assignment => {
        const due = Date.parse(assignment.due_at || "");
        return !assignment.is_completed_locally && !assignment.is_submitted && !assignment.is_graded && !assignment.is_excused && due >= now && due <= now + 14 * 86400000;
      }).map(assignment => ({ ...assignment, due_at: assignment.due_at! })).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)),
    };
  });
}
