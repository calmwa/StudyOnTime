"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import { updateCourseCompletion } from "@/lib/course-completion";
import { urgentAssignments } from "@/lib/study-navigation";
import { calculateCourseGrades } from "@/lib/grades";
import { Navbar } from "./Navbar";
import { DashboardSidebar } from "./DashboardSidebar";
import { AnnouncementsFeed, type AnnouncementItem } from "./AnnouncementsFeed";
import { Bell, Clock, LayoutGrid, Sparkles, X } from "lucide-react";
import { generateStudyPlan } from "@/lib/scheduler";
import { studyBuddyEnabled } from "@/lib/study-buddy-release";
import { PreviewContext } from "./PreviewContext";

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function DemoWorkspace({ initialCourses }: { initialCourses: CourseData[] }) {
  const router = useRouter();
  const [courses, setCourses] = useState(initialCourses);
  const [now, setNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [urgentOpen, setUrgentOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<StudyTask | null>(null);
  const [focusTask, setFocusTask] = useState<StudyTask | null>(null);
  const [panel, setPanel] = useState<"connection" | "planner" | "study-buddy" | null>(null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [planMessage, setPlanMessage] = useState("");
  const [announcements] = useState<AnnouncementItem[]>(() => initialCourses.map((course, index) => ({
    id: `preview-announcement-${index}`, course_id: course.id, course_code: course.code, course_name: course.name, course_color: course.color,
    title: index === 0 ? "Project submission checklist" : index === 1 ? "Practice session this week" : "Bring your essay draft to the workshop",
    message: index === 0 ? "For Build a search index, include your source code, tests, and time-complexity explanation. Check the assignment overview before submitting." : index === 1 ? "Bring your worked confidence interval problems. We will discuss how to interpret the results and explain your reasoning." : "Bring your argument essay draft and bibliography. We will practice giving useful peer feedback.",
    posted_at: new Date(Date.now() - index * 86400000).toISOString(), author_name: "Sample instructor", is_read: 0,
  })));
  useEffect(() => { if (panel) panelRef.current?.showModal(); else panelRef.current?.close(); }, [panel]);
  const [error, setError] = useState("");
  const [tasks, setTasks] = useState<StudyTask[]>(() => initialCourses.map((course, index) => ({
    id: `preview-task-${index}`, course_id: course.id, assignment_id: `${course.id}-main`, course_code: course.code, course_color: course.color,
    title: `Work on: ${course.assignments![1].name}`, scheduled_date: localDateKey(), planned_minutes: 30 + index * 15, actual_minutes: 0, is_completed: 0, task_type: "study",
  })));
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  const assignments = courses.flatMap(course => (course.assignments || []).map(assignment => ({ ...assignment, course_id: course.id, course_code: course.code, course_color: course.color, grade_share: assignmentGradeShare(assignment, course.categories, course.apply_assignment_group_weights) })));
  const todayTasks = tasks.filter(task => task.scheduled_date === localDateKey(new Date(now)));
  const urgent = urgentAssignments(assignments, now);
  const selectedCourse = courses.find(course => course.id === selectedCourseId) || null;

  function startAssignmentFocus(title: string, code: string, courseId: string, minutes: number, assignmentId: string) {
    const existing = tasks.find(task => task.assignment_id === assignmentId && !task.is_completed);
    if (existing) { setFocusTask(existing); return; }
    const task: StudyTask = { id: crypto.randomUUID(), title: `Work on: ${title}`, course_id: courseId, course_code: code, course_color: courses.find(course => course.id === courseId)?.color, assignment_id: assignmentId, planned_minutes: minutes, actual_minutes: 0, is_completed: 0, task_type: "study", scheduled_date: localDateKey() };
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

  function generatePreviewPlan() {
    const blocks = generateStudyPlan(assignments.filter(assignment => !assignment.is_completed_locally).map(assignment => ({
      ...assignment, points_possible: assignment.points_possible ?? 0,
      assignment_type: assignment.assignment_type || "assignment", category_weight: 100,
      is_graded: Boolean(assignment.is_graded), is_submitted: Boolean(assignment.is_submitted),
    })), { maxMinutesPerDay: hoursPerDay * 60, planDays: 7, today: new Date(now) });
    setTasks(previous => [...previous.filter(task => task.is_completed), ...blocks.map(block => ({
      ...block, id: crypto.randomUUID(), actual_minutes: 0, is_completed: 0,
      course_code: courses.find(course => course.id === block.course_id)?.code,
      course_color: courses.find(course => course.id === block.course_id)?.color,
    }))]);
    setPlanMessage(`Created ${blocks.length} sample sessions. Your study budget and plan have been updated.`);
  }

  return <PreviewContext.Provider value={true}><div className="min-h-screen bg-background text-gray-100 flex flex-col">
    <Navbar lastSyncedAt={null} hasToken={true} universityName="Sample university" isSyncing={false}
      onSyncCanvas={async () => setPanel("connection")} onOpenSettings={() => setPanel("connection")} onOpenOnboarding={() => setPanel("connection")}
      notificationControls={<button type="button" aria-label="View sample announcements" onClick={() => { const section = document.getElementById("announcements"); section?.scrollIntoView({ behavior: "smooth", block: "start" }); section?.focus({ preventScroll: true }); }} className="rounded-lg border border-border bg-surface-raised p-2 text-gray-300"><Bell className="h-4 w-4" /></button>}
      accountControls={<nav aria-label="Preview navigation" className="flex items-center gap-3 text-xs"><Link href="/sign-up" className="font-semibold text-emerald-300">Create your account</Link><button onClick={() => void exitPreview()} className="text-gray-300">Exit preview</button></nav>} />
    <DashboardSidebar />
    <main id="dashboard-main" tabIndex={-1} className="dashboard-main flex-1 px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">Your academic workspace</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Make room for focused study.</h1><p className="mt-2 text-sm text-gray-400">Plan your time, watch your deadlines, and learn from your course material.</p></div>
        <button onClick={() => setPanel("connection")} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300">Manage Canvas connection</button>
      </div>
      <section className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3"><h2 className="text-sm font-semibold">Your sample workspace</h2><p className="mt-1 text-xs leading-relaxed text-gray-300">Explore the same dashboard with fictional courses and assignments. Changes stay in this preview and reset on refresh. Create an account to connect your own Canvas courses.</p></section>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <section id="overview" className="dashboard-section" tabIndex={-1} aria-label="Study overview">
        <MetricCards courses={courses} totalCourses={courses.length} todayPlannedMinutes={todayTasks.reduce((sum, task) => sum + task.planned_minutes, 0)} completedTasksCount={todayTasks.filter(task => task.is_completed).length} totalTasksCount={todayTasks.length} urgentCount={urgent.length} onOpenUrgent={() => setUrgentOpen(true)} onStartFocus={startAssignmentFocus} onSelectAssignment={setSelectedId} />
      </section>
      <section id="workload" className="dashboard-section" tabIndex={-1} aria-label="Semester workload"><CrunchWeekHeatmap courses={courses} onSelectAssignment={setSelectedId} onToggleCompletion={async (id, completed) => setCourses(previous => updateCourseCompletion(previous, id, completed))} /></section>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start"><div className="min-w-0 xl:col-span-2 space-y-8">
        <section id="tasks" className="dashboard-section" tabIndex={-1} aria-label="Today’s study plan"><TodayTasks tasks={todayTasks} courses={courses} allowScheduling={false} onOpenScheduler={() => setPanel("planner")} onToggleTask={async (id, complete) => setTasks(previous => previous.map(task => task.id === id ? { ...task, is_completed: complete ? 0 : 1 } : task))} onStartFocus={setFocusTask} onOpenTask={setSelectedTask} onAddTask={async (title, courseId, minutes) => {
          const course = courses.find(item => item.id === courseId)!;
          setTasks(previous => [...previous, { id: crypto.randomUUID(), title, course_id: courseId, course_code: course.code, course_color: course.color, planned_minutes: minutes, scheduled_date: localDateKey(), actual_minutes: 0, is_completed: 0, task_type: "study" }]);
        }} /></section>
        <section id="courses" className="dashboard-section space-y-4" tabIndex={-1} aria-label="Sample courses"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider"><LayoutGrid className="h-5 w-5 text-emerald-400" />Enrolled Courses &amp; Grade Standings</h2><span className="text-xs text-gray-400">Click any card to launch What-If Simulator</span></div><div className="grid grid-cols-1 md:grid-cols-2 gap-4">{courses.map(course => <CourseCard key={course.id} course={course} onOpenDetails={course => setSelectedCourseId(course.id)} />)}</div></section>
      </div><div className="xl:col-span-1 min-w-0 space-y-8">
        <section id="deadlines" className="dashboard-section" tabIndex={-1} aria-label="Upcoming deadlines"><UpcomingTimeline assignments={assignments} selectedId={selectedId} onSelect={setSelectedId} /></section>
        <section id="announcements" className="dashboard-section" tabIndex={-1} aria-label="Announcements"><AnnouncementsFeed previewAnnouncements={announcements} /></section>
      </div></div>
      <section id="study-tools" className="dashboard-section rounded-2xl border border-border bg-surface p-6" tabIndex={-1} aria-labelledby="study-tools-title">
        <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">Build your study routine</p><h2 id="study-tools-title" className="mt-2 text-xl font-bold">Study tools</h2>
        <div className={`mt-5 grid gap-4 ${studyBuddyEnabled() ? "md:grid-cols-2" : ""}`}>
          <div className="rounded-xl border border-border bg-surface-raised p-5"><Clock className="h-5 w-5 text-blue-300" /><h3 className="mt-3 font-semibold">A plan that fits your week</h3><p className="mt-2 text-sm text-gray-400">Set a daily time budget and spread upcoming assignments into manageable study sessions.</p><button onClick={() => setPanel("planner")} className="mt-4 rounded-lg bg-blue-500/15 px-4 py-2 text-sm font-semibold text-blue-200">Open weekly planner</button></div>
          {studyBuddyEnabled() && <div className="rounded-xl border border-border bg-surface-raised p-5"><Sparkles className="h-5 w-5 text-violet-300" /><h3 className="mt-3 font-semibold">Learn from your own material</h3><p className="mt-2 text-sm text-gray-400">Upload notes, ask questions with citations, and test your understanding with practice quizzes.</p><button onClick={() => setPanel("study-buddy")} className="mt-4 rounded-lg bg-violet-500/15 px-4 py-2 text-sm font-semibold text-violet-200">Open Study Buddy</button></div>}
        </div>
      </section>
    </main>
    <footer className="mt-auto border-t border-border bg-surface/50 px-4 py-6 text-xs text-gray-400"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4"><span>Study On Time · Independent academic copilot. Not affiliated with or endorsed by Instructure or Canvas.</span><nav className="flex gap-4" aria-label="Footer"><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link><Link href="/support">Support &amp; FAQ</Link></nav></div></footer>
    {studyBuddyEnabled() && <button aria-label="Open sample Study Buddy" onClick={() => setPanel("study-buddy")} className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border border-violet-400/30 bg-surface-raised px-4 py-3 text-sm font-semibold text-violet-200 shadow-lg"><Sparkles className="h-4 w-4" />Study Buddy</button>}
    <dialog ref={panelRef} onCancel={() => setPanel(null)} onClose={() => setPanel(null)} aria-labelledby="preview-panel-title" className="w-[min(640px,calc(100%-2rem))] max-h-[85vh] overflow-y-auto rounded-xl border border-border bg-surface p-6 text-gray-100 backdrop:bg-black/70">
      <div className="flex items-start justify-between gap-4"><h2 id="preview-panel-title" className="text-xl font-bold">{panel === "planner" ? "Weekly study plan" : panel === "study-buddy" ? "Study Buddy preview" : "Connect your own Canvas account"}</h2><button aria-label="Close preview panel" onClick={() => setPanel(null)} className="rounded p-2 hover:bg-surface-hover"><X className="h-5 w-5" /></button></div>
      {panel === "planner" ? <div className="mt-4 space-y-4"><p className="text-sm text-gray-400">Try a seven-day plan using the sample assignments. Generating a plan replaces unfinished preview sessions; completed sessions stay saved until you refresh.</p><label className="block text-sm">Daily study budget<select value={hoursPerDay} onChange={event => setHoursPerDay(Number(event.target.value))} className="mt-2 block w-full rounded-lg border border-border bg-surface-raised p-2">{[1, 2, 3, 4].map(hours => <option key={hours} value={hours}>{hours} {hours === 1 ? "hour" : "hours"} per day</option>)}</select></label><button onClick={generatePreviewPlan} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black">Generate sample plan</button>{planMessage && <p role="status" className="text-sm text-emerald-300">{planMessage}</p>}<div className="space-y-3">{Array.from({ length: 7 }, (_, index) => { const date = new Date(now); date.setDate(date.getDate() + index); const key = localDateKey(date); const dayTasks = tasks.filter(task => task.scheduled_date === key); return <section key={key} className="rounded-lg border border-border p-3"><h3 className="text-sm font-semibold">{date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })} · {dayTasks.reduce((sum, task) => sum + task.planned_minutes, 0)}m</h3>{dayTasks.length ? dayTasks.map(task => <p key={task.id} className="mt-2 text-xs text-gray-300">{task.title} · {task.planned_minutes}m{task.is_completed ? " · Completed" : ""}</p>) : <p className="mt-2 text-xs text-gray-400">No sessions scheduled.</p>}</section>; })}</div></div> : <div className="mt-4 space-y-4"><p className="text-sm leading-relaxed text-gray-300">{panel === "study-buddy" ? "In your own account, Study Buddy uses your course material to answer questions and create practice quizzes. This sample workspace does not send AI requests or access real student data." : "This preview uses fictional Canvas-style courses. Create your own account to choose your courses, sync Canvas, and save your study plans and notification preferences."}</p><Link href="/sign-up" className="inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black">Create your account</Link></div>}
    </dialog>
    <UrgentDeliverables open={urgentOpen} assignments={urgent} now={now} onClose={() => setUrgentOpen(false)} onSelect={setSelectedId} />
    <CourseDetailModal course={selectedCourse} onClose={() => setSelectedCourseId(null)} onUpdateSimulatedScore={simulate} onResetSimulations={courseId => simulate("", null, courseId)} />
    <StudyTaskOverview task={selectedTask} course={courses.find(course => course.id === selectedTask?.course_id)} now={now} onClose={() => setSelectedTask(null)} onStartFocus={setFocusTask} />
    <PomodoroModal task={focusTask} onClose={() => setFocusTask(null)} onLogTime={async (id, minutes) => setTasks(previous => previous.map(task => task.id === id ? { ...task, actual_minutes: task.actual_minutes + minutes } : task))} onMarkComplete={async id => { setTasks(previous => previous.map(task => task.id === id ? { ...task, is_completed: 1 } : task)); setFocusTask(null); }} />
  </div></PreviewContext.Provider>;
}
