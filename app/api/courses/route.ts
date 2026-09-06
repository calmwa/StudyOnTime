import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { calculateCourseGrades, calculateRequiredScoreOnRemaining, CategoryWithAssignments } from "@/lib/grades";
import { seedDemoData } from "@/lib/seed";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

async function getPrismaCourses(userId: string) {
  await ensurePrismaTenantUser(userId);
  const rows = await prisma.course.findMany({ where: { userId, isHidden: false }, orderBy: { code: "asc" }, include: { categories: { include: { assignments: true } }, assignments: true, tasks: true } });
  const now = new Date();
  const fourteenDaysFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const enrichedCourses = rows.map((course) => {
    const structuredCategories = course.categories.map((category) => ({ id: category.id, name: category.name, weight: category.weight, assignments: category.assignments.map((assignment) => ({ id: assignment.id, name: assignment.name, points_possible: assignment.pointsPossible, score_received: assignment.scoreReceived, simulated_score: assignment.simulatedScore, is_graded: assignment.isGraded, due_at: assignment.dueAt?.toISOString() || null, assignment_type: assignment.assignmentType })) }));
    const grades = calculateCourseGrades(structuredCategories);
    const requiredForA = calculateRequiredScoreOnRemaining(structuredCategories, 90.0);
    const requiredForB = calculateRequiredScoreOnRemaining(structuredCategories, 80.0);
    const assignments = course.assignments.map((assignment) => ({ ...assignment, user_id: assignment.userId, course_id: assignment.courseId, category_id: assignment.categoryId, canvas_id: assignment.canvasId, points_possible: assignment.pointsPossible, score_received: assignment.scoreReceived, is_submitted: assignment.isSubmitted, is_graded: assignment.isGraded, difficulty_rating: assignment.difficultyRating, simulated_score: assignment.simulatedScore, assignment_type: assignment.assignmentType, due_at: assignment.dueAt?.toISOString() || null }));
    const upcomingAssignments = assignments.filter((assignment) => { if (!assignment.due_at || assignment.is_graded || assignment.is_submitted) return false; const due = new Date(assignment.due_at); return due >= now && due <= fourteenDaysFromNow; });
    return { id: course.id, user_id: course.userId, canvas_id: course.canvasId, code: course.code, name: course.name, instructor: course.instructor, term: course.term, color: course.color, target_grade: course.targetGrade, current_grade: course.currentGrade, is_hidden: course.isHidden, grading_scale_json: course.gradingScaleJson, categories: structuredCategories, assignments, tasks: course.tasks.map((task) => ({ ...task, user_id: task.userId, course_id: task.courseId, assignment_id: task.assignmentId, scheduled_date: task.scheduledDate.toISOString().slice(0, 10), planned_minutes: task.plannedMinutes, actual_minutes: task.actualMinutes, is_completed: task.isCompleted, task_type: task.taskType, created_at: task.createdAt.toISOString() })), upcomingAssignments, grades, requiredForA, requiredForB };
  });
  const validGrades = enrichedCourses.map((course) => course.grades.currentGradePercent).filter((grade): grade is number => grade !== null);
  const averageGradePercent = validGrades.length ? validGrades.reduce((sum, grade) => sum + grade, 0) / validGrades.length : null;
  const estimatedGPA = enrichedCourses.length ? Math.round(enrichedCourses.reduce((sum, course) => sum + ({ A: 4, B: 3, C: 2 }[course.grades.currentLetterGrade] || 0), 0) / enrichedCourses.length * 100) / 100 : 4;
  return { courses: enrichedCourses, overall: { averageGradePercent: averageGradePercent === null ? null : Math.round(averageGradePercent * 10) / 10, estimatedGPA, totalCourses: enrichedCourses.length } };
}

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);

    if (isMysqlConfigured()) return NextResponse.json(await getPrismaCourses(userId), { headers: { "Cache-Control": "no-store" } });

    const db = getDb();
    ensureTenantUser(userId);

    // Check if courses exist for this tenant; if not, seed demo data for this tenant
    const courseCount = db.prepare("SELECT COUNT(*) as count FROM courses WHERE user_id = ?").get(userId) as { count: number };
    if (courseCount.count === 0) {
      seedDemoData(userId);
    }

    const courses = db.prepare("SELECT * FROM courses WHERE user_id = ? AND is_hidden = 0 ORDER BY code ASC").all(userId) as any[];
    const allCategories = db.prepare("SELECT * FROM assignment_categories WHERE user_id = ?").all(userId) as any[];
    const allAssignments = db.prepare("SELECT * FROM assignments WHERE user_id = ? ORDER BY due_at ASC").all(userId) as any[];
    const allTasks = db.prepare("SELECT * FROM study_tasks WHERE user_id = ? ORDER BY scheduled_date ASC").all(userId) as any[];

    // Structure course data
    const enrichedCourses = courses.map((course) => {
      const courseCategories = allCategories.filter((c) => c.course_id === course.id);
      const courseAssignments = allAssignments.filter((a) => a.course_id === course.id);
      const courseTasks = allTasks.filter((t) => t.course_id === course.id);

      // Structure categories with their assignments for the grade calculation engine
      const structuredCategories: CategoryWithAssignments[] = courseCategories.map((cat) => {
        const catAssignments = courseAssignments.filter((a) => a.category_id === cat.id);
        return {
          id: cat.id,
          name: cat.name,
          weight: cat.weight,
          assignments: catAssignments.map((a) => ({
            id: a.id,
            name: a.name,
            points_possible: a.points_possible,
            score_received: a.score_received,
            simulated_score: a.simulated_score,
            is_graded: Boolean(a.is_graded),
            due_at: a.due_at,
            assignment_type: a.assignment_type,
          })),
        };
      });

      // Grade calculation
      const gradeResult = calculateCourseGrades(structuredCategories);
      const requiredForA = calculateRequiredScoreOnRemaining(structuredCategories, 90.0);
      const requiredForB = calculateRequiredScoreOnRemaining(structuredCategories, 80.0);

      // Upcoming assignments (next 14 days)
      const now = new Date();
      const fourteenDaysFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const upcoming = courseAssignments.filter((a) => {
        if (!a.due_at || a.is_graded || a.is_submitted) return false;
        const due = new Date(a.due_at);
        return due >= now && due <= fourteenDaysFromNow;
      });

      return {
        ...course,
        categories: structuredCategories,
        assignments: courseAssignments,
        tasks: courseTasks,
        upcomingAssignments: upcoming,
        grades: gradeResult,
        requiredForA,
        requiredForB,
      };
    });

    // Calculate Semester Overall Standing / GPA
    const validGrades = enrichedCourses
      .filter((c) => c.grades.currentGradePercent !== null)
      .map((c) => c.grades.currentGradePercent as number);

    const averageGradePercent = validGrades.length > 0
      ? validGrades.reduce((sum, g) => sum + g, 0) / validGrades.length
      : null;

    // Convert to 4.0 scale (A=4.0, B=3.0, C=2.0, U=0.0)
    let estimatedGPA = 4.0;
    if (enrichedCourses.length > 0) {
      const gpaSum = enrichedCourses.reduce((sum, c) => {
        const letter = c.grades.currentLetterGrade;
        if (letter === "A") return sum + 4.0;
        if (letter === "B") return sum + 3.0;
        if (letter === "C") return sum + 2.0;
        return sum + 0.0;
      }, 0);
      estimatedGPA = Math.round((gpaSum / enrichedCourses.length) * 100) / 100;
    }

    return NextResponse.json({
      courses: enrichedCourses,
      overall: {
        averageGradePercent: averageGradePercent !== null ? Math.round(averageGradePercent * 10) / 10 : null,
        estimatedGPA,
        totalCourses: enrichedCourses.length,
      },
    });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
