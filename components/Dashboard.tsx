"use client";

import { UrgentDeliverables } from "@/components/UrgentDeliverables";
import { StudyTaskOverview } from "@/components/StudyTaskOverview";
import { updateCourseCompletion } from "@/lib/course-completion";
import { urgentAssignments } from "@/lib/study-navigation";

import { assignmentGradeShare } from "@/lib/assignment-overview";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { APIRequestError, requestJSON } from "@/lib/client-api";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Navbar } from "@/components/Navbar";
import { MetricCards } from "@/components/MetricCards";
import { CrunchWeekHeatmap } from "@/components/CrunchWeekHeatmap";
import { TodayTasks, StudyTask } from "@/components/TodayTasks";
import { CourseCard, CourseData } from "@/components/CourseCard";
import { UpcomingTimeline } from "@/components/UpcomingTimeline";
import { AnnouncementsFeed } from "@/components/AnnouncementsFeed";
import { CourseDetailModal } from "@/components/CourseDetailModal";
import { SettingsModal } from "@/components/SettingsModal";
import { OnboardingModal } from "@/components/OnboardingModal";
import { PomodoroModal } from "@/components/PomodoroModal";
import { StudySchedulerPanel } from "@/components/StudySchedulerPanel";
import { studyBuddyEnabled } from "@/lib/study-buddy-release";
import { StudyBuddyPanel } from "@/components/StudyBuddyPanel";
import { StudyRecommendations } from "@/components/StudyRecommendations";
import { LayoutGrid, Sparkles, BookOpen, Clock, AlertCircle } from "lucide-react";
import { findUniversityByDomain } from "@/lib/universities";

export default function Dashboard() {
  const [isUrgentOpen, setIsUrgentOpen] = useState(false);
  const [selectedStudyTask, setSelectedStudyTask] = useState<StudyTask | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [otherCourses, setOtherCourses] = useState<(CourseData & { lifecycle: string })[]>([]);
  const [courses, setCourses] = useState<CourseData[]>([]);
  useEffect(() => {
    const id = new URL(window.location.href).searchParams.get("assignment");
    if (id && courses.some(course => course.assignments?.some(assignment => assignment.id === id))) {
      setSelectedAssignmentId(id);
      const url = new URL(window.location.href);
      url.searchParams.delete("assignment");
      window.history.replaceState(null, "", url);
    }
  }, [courses]);
  const [overall, setOverall] = useState<{
    averageGradePercent: number | null;
    estimatedGPA: number | null;
    totalCourses: number;
  }>({
    averageGradePercent: null,
    estimatedGPA: null,
    totalCourses: 0,
  });
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [settings, setSettings] = useState<{
    app_mode: "demo" | "live";
    canvas_domain: string;
    last_synced_at: string | null;
    has_token: boolean;
    token_preview: string;
  }>({
    app_mode: "live",
    canvas_domain: "https://uncc.instructure.com",
    last_synced_at: null,
    has_token: false,
    token_preview: "",
  });

  const [selectedCourse, setSelectedCourse] = useState<CourseData | null>(null);
  const [activeFocusTask, setActiveFocusTask] = useState<StudyTask | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isSchedulerOpen, setIsSchedulerOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [dashboardReady, setDashboardReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [isStudyBuddyOpen, setIsStudyBuddyOpen] = useState(false);
  const focusStarting = useRef(false);

  const reportError = useCallback((error: unknown) => {
    setNotice(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    setNeedsSignIn(error instanceof APIRequestError && error.status === 401);
  }, []);

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [settingsData, coursesData] = await Promise.all([
        requestJSON<typeof settings>("/api/settings"),
        requestJSON<{ courses: CourseData[]; otherCourses?: (CourseData & { lifecycle: string })[]; overall: typeof overall }>("/api/courses", { headers: { "X-Course-View": "active" } }),
      ]);
      // The local courses endpoint creates demo tasks on first use.
      const tasksData = await requestJSON<{ tasks: StudyTask[] }>("/api/tasks", { headers: { "X-Course-View": "active" } });
      setSettings(settingsData);
      setCourses(coursesData.courses);
      setOtherCourses(coursesData.otherCourses ?? []);
      setOverall(coursesData.overall);
      setTasks(tasksData.tasks);
      setDashboardReady(true);
      setNotice(""); setNeedsSignIn(false);
    } catch (error) { reportError(error); }
    finally { setIsLoading(false); }
  }, [reportError]);

  useEffect(() => { void fetchDashboardData(); }, [fetchDashboardData]);

  const fetchTasks = async () => {
    try {
      const data = await requestJSON<{ tasks: StudyTask[] }>("/api/tasks", { headers: { "X-Course-View": "active" } });
      setTasks(data.tasks);
    } catch (error) { reportError(error); }
  };

  const handleSyncCanvas = async (selectedCourseIds?: number[]) => {
    setIsSyncing(true); setNotice("");
    try {
      const result = await requestJSON<{ errors?: string[]; cached?: boolean }>("/api/canvas/sync", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ selectedCourseIds }),
      });
      await fetchDashboardData();
      if (result.errors?.length) setNotice(`Some Canvas resources could not sync: ${result.errors.join("; ")}`);
      else if (result.cached) setNotice("Your Canvas data was synced recently. Please try again after the sync window.");
    } catch (error) {
      // Partial syncs can retain courses/resources even when the API reports an
      // error. Load those records before presenting the actionable failure.
      await fetchDashboardData();
      reportError(error); throw error;
    }
    finally { setIsSyncing(false); }
  };

  // Test Canvas Connection
  const handleTestConnection = async (token: string, domain: string) => {
    try {
      return await requestJSON<{ success: boolean; user?: any; error?: string }>("/api/canvas/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, domain }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err: any) {
      return { success: false, error: err.name === "TimeoutError" ? "Canvas verification took too long. Check your school address and try again." : err.message || "Failed to test connection" };
    }
  };

  // Save Token
  const handleSaveToken = async (token: string, domain: string) => {
    await requestJSON("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canvas_token: token, canvas_domain: domain }),
      signal: AbortSignal.timeout(15_000),
    });
    setSettings((prev) => ({
      ...prev,
      canvas_domain: domain,
      has_token: true,
      token_preview: `${token.slice(0, 4)}...${token.slice(-4)}`,
    }));
  };

  const handleToggleTask = async (taskId: string, currentStatus: boolean) => {
    try {
      await requestJSON("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: taskId, is_completed: !currentStatus }) });
      setTasks((previous) => previous.map((task) => task.id === taskId ? { ...task, is_completed: currentStatus ? 0 : 1 } : task));
    } catch (error) { reportError(error); throw error; }
  };

  const createTask = async (title: string, courseId: string, minutes: number, assignmentId?: string): Promise<StudyTask> => {
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const data = await requestJSON<{ id: string }>("/api/tasks", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course_id: courseId, assignment_id: assignmentId, title, planned_minutes: minutes, scheduled_date: date }),
    });
    const course = courses.find((item) => item.id === courseId);
    const task: StudyTask = { id: data.id, course_id: courseId, assignment_id: assignmentId, course_code: course?.code, course_color: course?.color, title, scheduled_date: date, planned_minutes: minutes, actual_minutes: 0, is_completed: 0, task_type: "study" };
    setTasks((previous) => [task, ...previous]);
    return task;
  };

  const handleAddTask = async (title: string, courseId: string, minutes: number) => {
    try { await createTask(title, courseId, minutes); }
    catch (error) { reportError(error); throw error; }
  };

  const handleStartFocusFromAction = async (title: string, _courseCode: string, courseId: string, minutes: number, assignmentId: string) => {
    if (focusStarting.current) return;
    focusStarting.current = true;
    try {
      const existing = tasks.find((task) => task.course_id === courseId && (task.assignment_id ? task.assignment_id === assignmentId : task.title === `Work on: ${title}`) && !task.is_completed);
      setActiveFocusTask(existing || await createTask(`Work on: ${title}`, courseId, minutes, assignmentId));
    } catch (error) { reportError(error); }
    finally { focusStarting.current = false; }
  };

  // Update What-If Simulated Score
  const handleUpdateSimulatedScore = async (assignmentId: string, simulatedScore: number | null) => {
    await requestJSON("/api/assignments/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignmentId, simulatedScore }),
    });
    // Refresh courses
    const coursesData = await requestJSON<{ courses: CourseData[]; otherCourses?: (CourseData & { lifecycle: string })[]; overall: typeof overall }>("/api/courses", { headers: { "X-Course-View": "active" } });
    if (coursesData.courses) {
      setCourses(coursesData.courses);
      setOtherCourses(coursesData.otherCourses ?? []);
      setOverall(coursesData.overall);
      if (selectedCourse) {
        const updated = [...coursesData.courses, ...(coursesData.otherCourses ?? [])].find((c: CourseData) => c.id === selectedCourse.id);
        if (updated) setSelectedCourse(updated);
      }
    }
  };

  // Reset Simulations for Course
  const handleResetSimulations = async (courseId: string) => {
    await requestJSON("/api/assignments/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId, resetAll: true }),
    });
    const coursesData = await requestJSON<{ courses: CourseData[]; otherCourses?: (CourseData & { lifecycle: string })[]; overall: typeof overall }>("/api/courses", { headers: { "X-Course-View": "active" } });
    if (coursesData.courses) {
      setCourses(coursesData.courses);
      setOtherCourses(coursesData.otherCourses ?? []);
      setOverall(coursesData.overall);
      if (selectedCourse) {
        const updated = [...coursesData.courses, ...(coursesData.otherCourses ?? [])].find((c: CourseData) => c.id === selectedCourse.id);
        if (updated) setSelectedCourse(updated);
      }
    }
  };

  // Keep overdue and undated work available alongside upcoming deadlines.
  const allUpcoming = courses.flatMap((c) =>
    (c.assignments || []).map((a) => ({
      ...a,
      course_id: c.id,
      course_code: c.code,
      course_color: c.color,
      grade_share: assignmentGradeShare(a, c.categories, c.apply_assignment_group_weights),
    }))
  );

  const urgent = urgentAssignments(allUpcoming, now);

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const todayTasks = tasks.filter((task) => task.scheduled_date.slice(0, 10) === todayKey);

  const totalPlannedMinutes = todayTasks
    .reduce((sum, t) => sum + (t.planned_minutes || 0), 0);

  const completedTasksCount = todayTasks.filter((t) => t.is_completed).length;
  const currentUniversity = settings.has_token ? findUniversityByDomain(settings.canvas_domain)?.shortName || "Your university" : "Connect your school";

  return (
    <div className="min-h-screen bg-background text-gray-100 flex flex-col">
      {/* Navigation Header */}
      <Navbar
        lastSyncedAt={settings.last_synced_at}
        hasToken={settings.has_token}
        universityName={currentUniversity}
        onSyncCanvas={async () => { try { await handleSyncCanvas(); } catch { /* The dashboard displays the error. */ } }}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenOnboarding={() => setIsOnboardingOpen(true)}
        isSyncing={isSyncing}
      />

      <DashboardSidebar />

      {/* Main Executive Command Center */}
      <main id="dashboard-main" tabIndex={-1} aria-busy={isLoading} className="dashboard-main flex-1 px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">Your academic workspace</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Make room for focused study.</h1><p className="mt-2 text-sm text-gray-400">Plan your time, watch your deadlines, and learn from your course material.</p></div>
          <button onClick={() => setIsOnboardingOpen(true)} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300">{settings.has_token ? "Manage Canvas connection" : "Connect your courses"}</button>
        </div>
        {notice && <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100"><p>{notice}</p><div className="mt-3 flex gap-4">{needsSignIn && <Link href="/sign-in" className="font-semibold underline">Sign in</Link>}<button disabled={isLoading} onClick={() => void fetchDashboardData()} className="font-semibold underline disabled:opacity-50">Retry loading dashboard</button><button onClick={() => setNotice("")} className="text-amber-200">Dismiss</button></div></div>}
        {isLoading && <p role="status" className="text-sm text-gray-400">Loading your academic workspace…</p>}
        {dashboardReady && <>
        <section id="overview" className="dashboard-section" tabIndex={-1} aria-label="Study overview">
        {/* Top Priority Row: Next Best Action & Core Study Metrics */}
        <MetricCards
          courses={courses}
          totalCourses={overall.totalCourses}
          todayPlannedMinutes={totalPlannedMinutes}
          completedTasksCount={completedTasksCount}
          totalTasksCount={todayTasks.length}
          urgentCount={urgent.length}
          onOpenUrgent={() => { setNow(Date.now()); setIsUrgentOpen(true); }}
          onStartFocus={handleStartFocusFromAction}
          onSelectAssignment={setSelectedAssignmentId}
        />

        </section>

        {studyBuddyEnabled() && <StudyRecommendations courses={courses} tasks={tasks} now={now} />}

        {/* 16-Week Semester Workload & Crunch Week Heatmap */}
        <section id="workload" className="dashboard-section" tabIndex={-1} aria-label="Semester workload"><CrunchWeekHeatmap courses={courses} onSelectAssignment={setSelectedAssignmentId} onToggleCompletion={async (id, completed) => {
          await requestJSON("/api/assignments/completion", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, completed }) });
          setCourses(previous => updateCourseCompletion(previous, id, completed));
        }} /></section>

        {/* 2-Column Command Center Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
          {/* Left 2 Columns: Study Tasks & Course Cards Grid */}
          <div className="xl:col-span-2 space-y-8">
            {/* Today's Tasks */}
            <section id="tasks" className="dashboard-section" tabIndex={-1} aria-label="Today’s study plan">
            <TodayTasks
              tasks={todayTasks}
              onToggleTask={handleToggleTask}
              onStartFocus={(task) => setActiveFocusTask(task)}
              onOpenTask={setSelectedStudyTask}
              onAddTask={handleAddTask}
              courses={courses.map((c) => ({ id: c.id, code: c.code, color: c.color }))}
              onOpenScheduler={() => setIsSchedulerOpen(true)}
              onRefreshTasks={fetchTasks}
            />

            </section>

            {/* Course Cards Grid */}
            <section id="courses" className="dashboard-section space-y-4" tabIndex={-1} aria-label="Enrolled courses">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <LayoutGrid className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                    Enrolled Courses & Grade Standings
                  </h2>
                </div>
                <span className="text-xs text-gray-400">Click any card to launch What-If Simulator</span>
              </div>

              {otherCourses.some(course => course.lifecycle === "unknown") && (
                <p className="text-sm text-gray-400">
                  Some Canvas courses have unverified dates. Sync Canvas to check for updated dates, or open Other Canvas courses to view saved work.
                </p>
              )}
              {courses.length === 0 && otherCourses.length > 0 && <p>No verified active courses right now.</p>}
              {courses.length === 0 && !otherCourses.length && <div className="rounded-xl border border-dashed border-border p-6 text-sm text-gray-400"><p>Your courses will appear here after you connect Canvas.</p><button onClick={() => setIsOnboardingOpen(true)} className="mt-3 font-semibold text-emerald-300">Connect Canvas</button></div>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {courses.map((course) => (
                  <CourseCard
                    key={course.id}
                    course={course}
                    onOpenDetails={(c) => setSelectedCourse(c)}
                  />
                ))}
              </div>
              {otherCourses.length > 0 && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer">Other Canvas courses ({otherCourses.length})</summary>
                  {otherCourses.map(course => (
                    <button key={course.id} className="block py-3 text-left" onClick={() => setSelectedCourse(course)}>
                      {course.code} · {course.name} — {course.lifecycle === "unknown" ? "Participation dates unverified" : course.lifecycle}
                    </button>
                  ))}
                </details>
              )}
            </section>
          </div>

          {/* Right Column: Upcoming Timeline & Canvas Announcements */}
          <div className="xl:col-span-1 space-y-8">
            {/* Upcoming Deadlines Timeline */}
            <section id="deadlines" className="dashboard-section" tabIndex={-1} aria-label="Upcoming deadlines"><UpcomingTimeline assignments={allUpcoming} selectedId={selectedAssignmentId} onSelect={setSelectedAssignmentId} /></section>

            {/* Canvas Live Announcements & Feedback Feed */}
            <section id="announcements" className="dashboard-section" tabIndex={-1} aria-label="Announcements"><AnnouncementsFeed refreshKey={settings.last_synced_at || ""} /></section>
          </div>
        </div>
        <section id="study-tools" className="dashboard-section rounded-2xl border border-border bg-surface p-6" tabIndex={-1} aria-labelledby="study-tools-title">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">Build your study routine</p><h2 id="study-tools-title" className="mt-2 text-xl font-bold">Study tools</h2>
          <div className={`mt-5 grid gap-4 ${studyBuddyEnabled() ? "md:grid-cols-2" : ""}`}>
            <div className="rounded-xl border border-border bg-surface-raised p-5"><Clock className="h-5 w-5 text-blue-300" /><h3 className="mt-3 font-semibold">A plan that fits your week</h3><p className="mt-2 text-sm text-gray-400">Set a daily time budget and spread upcoming assignments into manageable study sessions.</p><button onClick={() => setIsSchedulerOpen(true)} className="mt-4 rounded-lg bg-blue-500/15 px-4 py-2 text-sm font-semibold text-blue-200">Open weekly planner</button></div>
            {studyBuddyEnabled() && <div className="rounded-xl border border-border bg-surface-raised p-5"><Sparkles className="h-5 w-5 text-violet-300" /><h3 className="mt-3 font-semibold">Learn from your own material</h3><p className="mt-2 text-sm text-gray-400">Upload notes, ask questions with citations, and test your understanding with practice quizzes.</p><button onClick={() => setIsStudyBuddyOpen(true)} className="mt-4 rounded-lg bg-violet-500/15 px-4 py-2 text-sm font-semibold text-violet-200">Open Study Buddy</button></div>}
          </div>
        </section>
        </>}
      </main>

      {/* Modals */}
      <UrgentDeliverables open={isUrgentOpen} assignments={urgent} now={now} onClose={() => setIsUrgentOpen(false)} onSelect={setSelectedAssignmentId} />
      <StudyTaskOverview task={selectedStudyTask} course={courses.find(course => course.id === selectedStudyTask?.course_id)} now={now} onClose={() => setSelectedStudyTask(null)} onStartFocus={setActiveFocusTask} />
      <CourseDetailModal
        course={selectedCourse}
        onClose={() => setSelectedCourse(null)}
        onUpdateSimulatedScore={handleUpdateSimulatedScore}
        onResetSimulations={handleResetSimulations}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        canvasDomain={settings.canvas_domain}
        hasToken={settings.has_token}
        tokenPreview={settings.token_preview}
        onSaveToken={handleSaveToken}
        onTestConnection={handleTestConnection}
        onSyncCourses={handleSyncCanvas}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        initialDomain={settings.canvas_domain}
        onSaveToken={handleSaveToken}
        onTestConnection={handleTestConnection}
        onSyncCourses={handleSyncCanvas}
      />

      <PomodoroModal
        key={activeFocusTask?.id || "closed"}
        task={activeFocusTask}
        onClose={() => setActiveFocusTask(null)}
        onLogTime={async (taskId, actualMinutes) => {
          await requestJSON("/api/tasks", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: taskId, actual_minutes: actualMinutes }),
          });
          await fetchTasks();
        }}
        onMarkComplete={async (taskId) => {
          await handleToggleTask(taskId, false);
        }}
      />

      <footer className="mt-auto border-t border-border bg-surface/50 py-6 px-4 sm:px-6 lg:px-8 text-xs text-gray-400">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <span className="font-semibold text-gray-300">StudyOnTime</span>
            <span className="mx-2 text-gray-600">&bull;</span>
            <span>Independent academic copilot. Not affiliated with or endorsed by Instructure or Canvas.</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-emerald-300 transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-emerald-300 transition-colors">Terms of Service</Link>
            <Link href="/support" className="hover:text-emerald-300 transition-colors">Support & FAQ</Link>
            <button onClick={() => setIsSettingsOpen(true)} className="hover:text-emerald-300 transition-colors">Data Settings</button>
          </div>
        </div>
      </footer>

      <StudySchedulerPanel
        isOpen={isSchedulerOpen}
        onClose={() => { setIsSchedulerOpen(false); void fetchTasks(); }}
        courses={courses.map((c) => ({ id: c.id, code: c.code, color: c.color }))}
        onSettingsSaved={() => {}}
      />
      {studyBuddyEnabled() && <StudyBuddyPanel key={selectedCourse?.id || "general-study"} open={isStudyBuddyOpen} onOpenChange={setIsStudyBuddyOpen} courses={courses} activeCourseId={selectedCourse?.id} />}
    </div>
  );
}
