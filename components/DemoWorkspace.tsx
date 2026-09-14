"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CourseCard, type CourseData } from "./CourseCard";
import { CourseDetailModal } from "./CourseDetailModal";
import { CrunchWeekHeatmap } from "./CrunchWeekHeatmap";
import { UpcomingTimeline } from "./UpcomingTimeline";
import { MetricCards } from "./MetricCards";
import { UrgentDeliverables } from "./UrgentDeliverables";
import { TodayTasks, type StudyTask } from "./TodayTasks";
import { StudyTaskOverview } from "./StudyTaskOverview";
import { PomodoroModal } from "./PomodoroModal";
import { assignmentGradeShare } from "@/lib/assignment-overview";
import { urgentAssignments } from "@/lib/study-navigation";
import { calculateCourseGrades } from "@/lib/grades";
import { PreviewContext } from "./PreviewContext";

export function DemoWorkspace({ initialCourses }: { initialCourses: CourseData[] }) {
  const router = useRouter();
  const [courses, setCourses] = useState(initialCourses);
  const [now, setNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [urgentOpen, setUrgentOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<StudyTask | null>(null);
  const [focusTask, setFocusTask] = useState<StudyTask | null>(null);
  const [error, setError] = useState("");
  const [tasks, setTasks] = useState<StudyTask[]>(() => initialCourses.map((course, index) => ({
    id: `preview-task-${index}`, course_id: course.id, assignment_id: `${course.id}-main`, course_code: course.code, course_color: course.color,
    title: `Work on: ${course.assignments![1].name}`, scheduled_date: new Date().toISOString().slice(0, 10), planned_minutes: 30 + index * 15, actual_minutes: 0, is_completed: 0, task_type: "study",
  })));
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  const assignments = courses.flatMap(course => (course.assignments || []).map(assignment => ({ ...assignment, course_id: course.id, course_code: course.code, course_color: course.color, grade_share: assignmentGradeShare(assignment, course.categories, course.apply_assignment_group_weights) })));
  const urgent = urgentAssignments(assignments, now);
  const selectedCourse = courses.find(course => course.id === selectedCourseId) || null;

  function startAssignmentFocus(title: string, code: string, courseId: string, minutes: number, assignmentId: string) {
    const existing = tasks.find(task => task.assignment_id === assignmentId && !task.is_completed);
    if (existing) { setFocusTask(existing); return; }
    const task: StudyTask = { id: crypto.randomUUID(), title: `Work on: ${title}`, course_id: courseId, course_code: code, course_color: courses.find(course => course.id === courseId)?.color, assignment_id: assignmentId, planned_minutes: minutes, actual_minutes: 0, is_completed: 0, task_type: "study", scheduled_date: new Date().toISOString().slice(0, 10) };
    setTasks(previous => [...previous, task]);
    setFocusTask(task);
  }

  async function exitPreview() {
    try {
      const response = await fetch("/api/demo/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Unable to exit preview. Please try again.");
      router.replace("/welcome");
      router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to exit preview."); }
  }

  async function simulate(assignmentId: string, score: number | null, resetCourse?: string) {
    setCourses(previous => previous.map(course => {
      const categories = course.categories.map(category => ({ ...category, assignments: (category.assignments || []).map(assignment => ({ ...assignment, is_graded: Boolean(assignment.is_graded), is_submitted: Boolean(assignment.is_submitted), simulated_score: resetCourse === course.id || assignment.id === assignmentId ? score : assignment.simulated_score })) }));
      return { ...course, categories, grades: calculateCourseGrades(categories, undefined, { weighted: false }) };
    }));
  }

  return <PreviewContext.Provider value={true}><div className="min-h-screen bg-background">
    <header className="border-b border-border px-4 py-4 sm:px-8"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4"><Link href="/welcome" className="font-bold text-lg">Study On Time</Link><nav aria-label="Preview navigation" className="flex gap-4 text-sm"><Link href="/sign-up" className="font-semibold text-emerald-300">Create your account</Link><button onClick={() => void exitPreview()} className="text-gray-300">Exit preview</button></nav></div></header>
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-8">
      <section className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-5"><h1 className="text-2xl font-bold">Your sample workspace</h1><p className="mt-2 text-sm leading-relaxed text-gray-300">These courses, assignments, and policies are fictional. Try assignment details, study sessions, and grade simulations. Changes stay in this browser view and reset on refresh.</p><p className="mt-2 text-sm text-gray-400">Canvas connections, saved plans, notifications, and AI study tools are available in your own account.</p></section>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <MetricCards courses={courses} totalCourses={courses.length} todayPlannedMinutes={tasks.filter(task => !task.is_completed).reduce((sum, task) => sum + task.planned_minutes, 0)} completedTasksCount={tasks.filter(task => task.is_completed).length} totalTasksCount={tasks.length} urgentCount={urgent.length} onOpenUrgent={() => setUrgentOpen(true)} onStartFocus={startAssignmentFocus} />
      <section aria-label="Semester workload"><CrunchWeekHeatmap courses={courses} onSelectAssignment={setSelectedId} /></section>
      <div className="grid gap-8 lg:grid-cols-3"><div className="min-w-0 space-y-8 lg:col-span-2">
        <section aria-label="Today’s study plan"><TodayTasks tasks={tasks} courses={courses} allowScheduling={false} onToggleTask={async (id, complete) => setTasks(previous => previous.map(task => task.id === id ? { ...task, is_completed: complete ? 0 : 1 } : task))} onStartFocus={setFocusTask} onOpenTask={setSelectedTask} onAddTask={async (title, courseId, minutes) => {
          const course = courses.find(item => item.id === courseId)!;
          setTasks(previous => [...previous, { id: crypto.randomUUID(), title, course_id: courseId, course_code: course.code, course_color: course.color, planned_minutes: minutes, scheduled_date: new Date().toISOString().slice(0, 10), actual_minutes: 0, is_completed: 0, task_type: "study" }]);
        }} /></section>
        <section aria-label="Sample courses"><h2 className="mb-4 font-bold">Courses & grade standings</h2><div className="grid gap-4 md:grid-cols-2">{courses.map(course => <CourseCard key={course.id} course={course} onOpenDetails={course => setSelectedCourseId(course.id)} />)}</div></section>
        <section className="rounded-xl border border-border bg-surface p-5" aria-label="Sample announcement"><h2 className="font-bold">Course announcement</h2><p className="mt-3 text-sm text-gray-300">Writing workshop: bring your argument essay draft and bibliography to the next session. We will practice giving useful peer feedback.</p><p className="mt-2 text-xs text-gray-400">ENG 102 · Fictional instructor announcement</p></section>
      </div><section className="min-w-0" aria-label="Upcoming deadlines"><UpcomingTimeline assignments={assignments} selectedId={selectedId} onSelect={setSelectedId} /></section></div>
      <Link href="/sign-up" className="inline-block rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-black">Start with your own courses</Link>
    </main>
    <UrgentDeliverables open={urgentOpen} assignments={urgent} now={now} onClose={() => setUrgentOpen(false)} onSelect={setSelectedId} />
    <CourseDetailModal course={selectedCourse} onClose={() => setSelectedCourseId(null)} onUpdateSimulatedScore={simulate} onResetSimulations={courseId => simulate("", null, courseId)} />
    <StudyTaskOverview task={selectedTask} course={courses.find(course => course.id === selectedTask?.course_id)} now={now} onClose={() => setSelectedTask(null)} onStartFocus={setFocusTask} />
    <PomodoroModal task={focusTask} onClose={() => setFocusTask(null)} onLogTime={async (id, minutes) => setTasks(previous => previous.map(task => task.id === id ? { ...task, actual_minutes: task.actual_minutes + minutes } : task))} onMarkComplete={async id => { setTasks(previous => previous.map(task => task.id === id ? { ...task, is_completed: 1 } : task)); setFocusTask(null); }} />
  </div></PreviewContext.Provider>;
}
