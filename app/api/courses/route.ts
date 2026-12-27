import { courseStatus, onDashboard } from "@/lib/canvas-participation";
import { normalizeCanvasDomain } from "@/lib/canvas";
import { databaseErrorResponse } from "@/lib/database-errors";
import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { calculateCourseGrades, calculateRequiredScoreOnRemaining, CategoryWithAssignments } from "@/lib/grades";
import { demoCourseIds, removeDemoData } from "@/lib/demo-data";
import { seedDemoData } from "@/lib/seed";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

function gradeOptions(course: { apply_assignment_group_weights?: boolean | number | null; canvas_grade_status?: string | null; current_grade?: number | null; canvas_current_grade?: string | null }) {
  const status = course.canvas_grade_status;
  return {
    weighted: course.apply_assignment_group_weights == null ? undefined : Boolean(course.apply_assignment_group_weights),
    canvas: status === "available" || status === "unavailable" || status === "hidden"
      ? { status: status as "available" | "unavailable" | "hidden", currentScore: course.current_grade ?? null, currentGrade: course.canvas_current_grade ?? null } : undefined,
  };
}

// Existing dashboard estimate uses percentage bands, not Canvas's institution-specific letter labels.
function estimatedGradePoint(percent: number): number {
  return percent >= 90 ? 4 : percent >= 80 ? 3 : percent >= 70 ? 2 : 0;
}

async function getPrismaCourses(userId: string, dashboard: boolean) {
  await ensurePrismaTenantUser(userId);
  const rows = await prisma.course.findMany({ where: { userId, isHidden: false }, orderBy: { code: "asc" }, include: {
    categories: { where: { userId }, include: { assignments: { where: { userId } } } },
    assignments: { where: { userId } },
    tasks: { where: { userId } },
  } });
  const setting = await prisma.userSettings.findUnique({ where: { userId }, select: { canvasDomain: true } });
  const canvasDomain = normalizeCanvasDomain(setting?.canvasDomain);
  const now = new Date();
  const fourteenDaysFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const allVisible = rows.map((course) => {
    const structuredCategories = course.categories.map((category) => ({ id: category.id, name: category.name, weight: category.weight, assignments: category.assignments.map((assignment) => ({ id: assignment.id, name: assignment.name, points_possible: assignment.pointsPossible, points_possible_known: assignment.pointsPossibleKnown, score_received: assignment.scoreReceived, simulated_score: assignment.simulatedScore, is_graded: assignment.isGraded, is_submitted: assignment.isSubmitted, is_completed_locally: assignment.completedLocally, is_excused: assignment.isExcused, omit_from_final_grade: assignment.omitFromFinalGrade, due_at: assignment.dueAt?.toISOString() || null, assignment_type: assignment.assignmentType })) }));
    const options = gradeOptions({ apply_assignment_group_weights: course.applyAssignmentGroupWeights, canvas_grade_status: course.canvasGradeStatus, current_grade: course.currentGrade, canvas_current_grade: course.canvasCurrentGrade });
    const grades = calculateCourseGrades(structuredCategories, undefined, options);
    const requiredForA = calculateRequiredScoreOnRemaining(structuredCategories, 90.0, options);
    const requiredForB = calculateRequiredScoreOnRemaining(structuredCategories, 80.0, options);
    const assignments = course.assignments.map((assignment) => ({ ...assignment, canvas_url: assignment.canvasId ? `${canvasDomain}/courses/${course.canvasId}/assignments/${assignment.canvasId}` : null, user_id: assignment.userId, course_id: assignment.courseId, category_id: assignment.categoryId, canvas_id: assignment.canvasId, points_possible: assignment.pointsPossible, points_possible_known: assignment.pointsPossibleKnown, score_received: assignment.scoreReceived, is_submitted: assignment.isSubmitted, is_completed_locally: assignment.completedLocally, is_graded: assignment.isGraded, is_excused: assignment.isExcused, omit_from_final_grade: assignment.omitFromFinalGrade, difficulty_rating: assignment.difficultyRating, simulated_score: assignment.simulatedScore, assignment_type: assignment.assignmentType, due_at: assignment.dueAt?.toISOString() || null }));
    const upcomingAssignments = assignments.filter((assignment) => { if (!assignment.due_at || assignment.is_completed_locally || assignment.is_graded || assignment.is_submitted || assignment.is_excused) return false; const due = new Date(assignment.due_at); return due >= now && due <= fourteenDaysFromNow; });
    return { lifecycle: courseStatus(course.id, course.canvasId, course.canvasParticipation, now.getTime(), []), canvas_url: course.canvasId ? `${canvasDomain}/courses/${course.canvasId}` : null, id: course.id, user_id: course.userId, canvas_id: course.canvasId, code: course.code, name: course.name, instructor: course.instructor, term: course.term, color: course.color, target_grade: course.targetGrade, current_grade: course.currentGrade, canvas_current_grade: course.canvasCurrentGrade, canvas_grade_status: course.canvasGradeStatus, apply_assignment_group_weights: course.applyAssignmentGroupWeights, is_hidden: course.isHidden, grading_scale_json: course.gradingScaleJson, categories: structuredCategories, assignments, tasks: course.tasks.map((task) => ({ ...task, user_id: task.userId, course_id: task.courseId, assignment_id: task.assignmentId, scheduled_date: task.scheduledDate.toISOString().slice(0, 10), planned_minutes: task.plannedMinutes, actual_minutes: task.actualMinutes, is_completed: task.isCompleted, task_type: task.taskType, created_at: task.createdAt.toISOString() })), upcomingAssignments, grades, requiredForA, requiredForB };
  });
  const enrichedCourses = dashboard ? allVisible.filter(c => onDashboard(c.lifecycle)) : allVisible;
  const otherCourses = dashboard ? allVisible.filter(c => !onDashboard(c.lifecycle)) : [];
  const validGrades = enrichedCourses.map((course) => course.grades.currentGradePercent).filter((grade): grade is number => grade !== null);
  const averageGradePercent = validGrades.length ? validGrades.reduce((sum, grade) => sum + grade, 0) / validGrades.length : null;
  const gradedCourses = enrichedCourses.filter(course => course.grades.currentGradePercent !== null);
  const estimatedGPA = gradedCourses.length ? Math.round(gradedCourses.reduce((sum, course) => sum + estimatedGradePoint(course.grades.currentGradePercent!), 0) / gradedCourses.length * 100) / 100 : null;
  return { courses: enrichedCourses, otherCourses, overall: { averageGradePercent: averageGradePercent === null ? null : Math.round(averageGradePercent * 10) / 10, estimatedGPA, totalCourses: enrichedCourses.length } };
}

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    const dashboard = request.headers.get("X-Course-View") === "active";

    if (isMysqlConfigured()) return NextResponse.json(await getPrismaCourses(userId, dashboard), { headers: { "Cache-Control": "no-store" } });

    const db = getDb();
    ensureTenantUser(userId);

    const setting = db.prepare("SELECT app_mode, encrypted_canvas_token, canvas_domain FROM user_settings WHERE user_id = ?").get(userId) as { app_mode: string; encrypted_canvas_token?: string; canvas_domain?: string };
    const canvasDomain = normalizeCanvasDomain(setting?.canvas_domain);
    const connected = Boolean(setting?.encrypted_canvas_token) || setting?.app_mode === "live";
    if (connected) removeDemoData(userId);
    // Check if courses exist for this tenant; if not, seed demo data for this tenant
    const courseCount = db.prepare("SELECT COUNT(*) as count FROM courses WHERE user_id = ?").get(userId) as { count: number };
    if (courseCount.count === 0 && !connected && userId === process.env.AUTH_DEV_USER_ID && ["demo", "browser"].includes(process.env.LOCAL_DEV_MODE || "")) {
      seedDemoData(userId);
    }

    const courses = db.prepare("SELECT * FROM courses WHERE user_id = ? AND is_hidden = 0 ORDER BY code ASC").all(userId) as any[];
    // Memory choices belong to the explicit inspector/export, not dashboard data.
    for (const course of courses) { course.lifecycle = courseStatus(course.id, course.canvas_id, course.canvas_participation, Date.now(), demoCourseIds(userId));
      delete course.canvas_participation; delete course.study_memory_json; delete course.study_memory_revision; delete course.canvas_snapshot_connection; }
    const allCategories = db.prepare("SELECT * FROM assignment_categories WHERE user_id = ?").all(userId) as any[];
    const allAssignments = db.prepare("SELECT * FROM assignments WHERE user_id = ? ORDER BY due_at ASC").all(userId) as any[];
    const allTasks = db.prepare("SELECT * FROM study_tasks WHERE user_id = ? ORDER BY scheduled_date ASC").all(userId) as any[];

    // Structure course data
    const allVisible = courses.map((course) => {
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
            points_possible_known: a.points_possible_known,
            score_received: a.score_received,
            simulated_score: a.simulated_score,
            is_graded: Boolean(a.is_graded),
            is_submitted: Boolean(a.is_submitted),
            is_completed_locally: Boolean(a.is_completed_locally),
            is_excused: Boolean(a.is_excused),
            omit_from_final_grade: Boolean(a.omit_from_final_grade),
            due_at: a.due_at,
            assignment_type: a.assignment_type,
          })),
        };
      });

      // Grade calculation
      const options = gradeOptions(course);
      const gradeResult = calculateCourseGrades(structuredCategories, undefined, options);
      const requiredForA = calculateRequiredScoreOnRemaining(structuredCategories, 90.0, options);
      const requiredForB = calculateRequiredScoreOnRemaining(structuredCategories, 80.0, options);

      // Upcoming assignments (next 14 days)
      const now = new Date();
      const fourteenDaysFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const upcoming = courseAssignments.filter((a) => {
        if (!a.due_at || a.is_completed_locally || a.is_graded || a.is_submitted || a.is_excused) return false;
        const due = new Date(a.due_at);
        return due >= now && due <= fourteenDaysFromNow;
      });

      return {
        ...course,
        canvas_url: course.id.startsWith("course-canvas-") ? `${canvasDomain}/courses/${course.canvas_id}` : null,
        categories: structuredCategories,
        assignments: courseAssignments.map(a => ({ ...a, canvas_url: course.id.startsWith("course-canvas-") && a.canvas_id ? `${canvasDomain}/courses/${course.canvas_id}/assignments/${a.canvas_id}` : null })),
        tasks: courseTasks,
        upcomingAssignments: upcoming,
        grades: gradeResult,
        requiredForA,
        requiredForB,
      };
    });

    const enrichedCourses = dashboard ? allVisible.filter(c => onDashboard(c.lifecycle)) : allVisible;
    const otherCourses = dashboard ? allVisible.filter(c => !onDashboard(c.lifecycle)) : [];
    // Calculate Semester Overall Standing / GPA
    const validGrades = enrichedCourses
      .filter((c) => c.grades.currentGradePercent !== null)
      .map((c) => c.grades.currentGradePercent as number);

    const averageGradePercent = validGrades.length > 0
      ? validGrades.reduce((sum, g) => sum + g, 0) / validGrades.length
      : null;

    // Convert to 4.0 scale (A=4.0, B=3.0, C=2.0, U=0.0)
    let estimatedGPA: number | null = null;
    const gradedCourses = enrichedCourses.filter(course => course.grades.currentGradePercent !== null);
    if (gradedCourses.length > 0) {
      const gpaSum = gradedCourses.reduce((sum, c) => {
        return sum + estimatedGradePoint(c.grades.currentGradePercent!);
      }, 0);
      estimatedGPA = Math.round((gpaSum / gradedCourses.length) * 100) / 100;
    }

    return NextResponse.json({
      courses: enrichedCourses, otherCourses,
      overall: {
        averageGradePercent: averageGradePercent !== null ? Math.round(averageGradePercent * 10) / 10 : null,
        estimatedGPA,
        totalCourses: enrichedCourses.length,
      },
    });
  } catch (err: any) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}
