"use client";

import React, { useState, useEffect } from "react";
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
import { StudyBuddyPanel } from "@/components/StudyBuddyPanel";
import { LayoutGrid, Sparkles, BookOpen, Clock, AlertCircle } from "lucide-react";
import { findUniversityByDomain } from "@/lib/universities";

export default function Dashboard() {
  const [courses, setCourses] = useState<CourseData[]>([]);
  const [overall, setOverall] = useState<{
    averageGradePercent: number | null;
    estimatedGPA: number;
    totalCourses: number;
  }>({
    averageGradePercent: 93.8,
    estimatedGPA: 4.0,
    totalCourses: 4,
  });
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [settings, setSettings] = useState<{
    app_mode: "demo" | "live";
    canvas_domain: string;
    last_synced_at: string | null;
    has_token: boolean;
    token_preview: string;
  }>({
    app_mode: "demo",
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

  // Load data on startup
  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    try {
      // Fetch settings
      const settingsRes = await fetch("/api/settings");
      const settingsData = await settingsRes.json();
      setSettings(settingsData);

      // Fetch courses & grades
      const coursesRes = await fetch("/api/courses");
      const coursesData = await coursesRes.json();
      if (coursesData.courses) {
        setCourses(coursesData.courses);
        setOverall(coursesData.overall);
      }

      // Fetch tasks
      const tasksRes = await fetch("/api/tasks");
      const tasksData = await tasksRes.json();
      if (tasksData.tasks) {
        setTasks(tasksData.tasks);
      }
    } catch (err) {
      console.error("Failed to load dashboard data", err);
    }
    setIsLoading(false);
  };

  // Lightweight task-only refresh (used by scheduler generate/redistribute)
  const fetchTasks = async () => {
    try {
      const tasksRes = await fetch("/api/tasks");
      const tasksData = await tasksRes.json();
      if (tasksData.tasks) setTasks(tasksData.tasks);
    } catch (err) {
      console.error("Failed to refresh tasks", err);
    }
  };

  // Toggle between Demo Mode and Live Canvas Mode
  const handleToggleMode = async (newMode: "demo" | "live") => {
    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app_mode: newMode }),
      });
      await fetchDashboardData();
    } catch (err) {
      console.error("Failed to toggle mode", err);
    }
  };

  // Sync from Canvas
  const handleSyncCanvas = async (selectedCourseIds?: number[]) => {
    setIsSyncing(true);
    try {
      const res = await fetch("/api/canvas/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedCourseIds, force: true }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchDashboardData();
      }
    } catch (err) {
      console.error("Canvas sync failed", err);
    }
    setIsSyncing(false);
  };

  // Test Canvas Connection
  const handleTestConnection = async (token: string, domain: string) => {
    try {
      const res = await fetch("/api/canvas/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, domain }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to test connection" };
    }
  };

  // Save Token
  const handleSaveToken = async (token: string, domain: string) => {
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canvas_token: token, canvas_domain: domain }),
    });
    setSettings((prev) => ({
      ...prev,
      canvas_domain: domain,
      has_token: true,
      token_preview: `${token.slice(0, 4)}...${token.slice(-4)}`,
    }));
  };

  // Task Completion Toggle
  const handleToggleTask = async (taskId: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, is_completed: newStatus ? 1 : 0 } : t))
    );
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: taskId, is_completed: newStatus }),
    });
  };

  // Add Task
  const handleAddTask = async (title: string, courseId: string, minutes: number) => {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        course_id: courseId,
        title,
        planned_minutes: minutes,
      }),
    });
    const data = await res.json();
    if (data.success) {
      const course = courses.find((c) => c.id === courseId);
      const newTask: StudyTask = {
        id: data.id,
        course_id: courseId,
        course_code: course?.code,
        course_color: course?.color,
        title,
        scheduled_date: new Date().toISOString().split("T")[0],
        planned_minutes: minutes,
        actual_minutes: 0,
        is_completed: 0,
        task_type: "study",
      };
      setTasks((prev) => [newTask, ...prev]);
    }
  };

  // Launch focus session from Next Best Action
  const handleStartFocusFromAction = (title: string, courseCode: string, courseId: string, minutes: number) => {
    const task: StudyTask = {
      id: `task-focus-${Math.random().toString(36).substring(2, 7)}`,
      course_id: courseId,
      course_code: courseCode,
      title: `Work on: ${title}`,
      scheduled_date: new Date().toISOString().split("T")[0],
      planned_minutes: minutes,
      actual_minutes: 0,
      is_completed: 0,
      task_type: "study",
    };
    setActiveFocusTask(task);
  };

  // Update What-If Simulated Score
  const handleUpdateSimulatedScore = async (assignmentId: string, simulatedScore: number | null) => {
    await fetch("/api/assignments/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignmentId, simulatedScore }),
    });
    // Refresh courses
    const coursesRes = await fetch("/api/courses");
    const coursesData = await coursesRes.json();
    if (coursesData.courses) {
      setCourses(coursesData.courses);
      setOverall(coursesData.overall);
      if (selectedCourse) {
        const updated = coursesData.courses.find((c: CourseData) => c.id === selectedCourse.id);
        if (updated) setSelectedCourse(updated);
      }
    }
  };

  // Reset Simulations for Course
  const handleResetSimulations = async (courseId: string) => {
    await fetch("/api/assignments/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId, resetAll: true }),
    });
    const coursesRes = await fetch("/api/courses");
    const coursesData = await coursesRes.json();
    if (coursesData.courses) {
      setCourses(coursesData.courses);
      setOverall(coursesData.overall);
      if (selectedCourse) {
        const updated = coursesData.courses.find((c: CourseData) => c.id === selectedCourse.id);
        if (updated) setSelectedCourse(updated);
      }
    }
  };

  // Flatten all upcoming assignments for the timeline
  const allUpcoming = courses.flatMap((c) =>
    (c.upcomingAssignments || []).map((a) => ({
      id: a.id,
      course_id: c.id,
      course_code: c.code,
      course_color: c.color,
      name: a.name,
      due_at: a.due_at,
      points_possible: a.points_possible,
      assignment_type: a.assignment_type,
      difficulty_rating: 4,
    }))
  );

  // Urgent count (< 48 hrs)
  const urgentCount = allUpcoming.filter((a) => {
    const diff = (new Date(a.due_at).getTime() - Date.now()) / (1000 * 60 * 60);
    return diff <= 48 && diff >= -12;
  }).length;

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const todayTasks = tasks.filter((task) => task.scheduled_date.slice(0, 10) === todayKey);

  const totalPlannedMinutes = todayTasks
    .filter((t) => !t.is_completed)
    .reduce((sum, t) => sum + (t.planned_minutes || 0), 0);

  const completedTasksCount = todayTasks.filter((t) => t.is_completed).length;
  const currentUniversity = findUniversityByDomain(settings.canvas_domain)?.shortName || "UNC Charlotte";

  return (
    <div className="min-h-screen bg-background text-gray-100 flex flex-col">
      {/* Navigation Header */}
      <Navbar
        appMode={settings.app_mode}
        lastSyncedAt={settings.last_synced_at}
        hasToken={settings.has_token}
        universityName={currentUniversity}
        onToggleMode={handleToggleMode}
        onSyncCanvas={() => handleSyncCanvas()}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenOnboarding={() => setIsOnboardingOpen(true)}
        isSyncing={isSyncing}
      />

      {/* Main Executive Command Center */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Top Priority Row: Next Best Action & Core Study Metrics */}
        <MetricCards
          courses={courses}
          totalCourses={overall.totalCourses}
          todayPlannedMinutes={totalPlannedMinutes}
          completedTasksCount={completedTasksCount}
          totalTasksCount={todayTasks.length}
          urgentCount={urgentCount}
          onStartFocus={handleStartFocusFromAction}
        />

        {/* 16-Week Semester Workload & Crunch Week Heatmap */}
        <CrunchWeekHeatmap courses={courses} />

        {/* 2-Column Command Center Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Left 2 Columns: Study Tasks & Course Cards Grid */}
          <div className="lg:col-span-2 space-y-8">
            {/* Today's Tasks */}
            <TodayTasks
              tasks={todayTasks}
              onToggleTask={handleToggleTask}
              onStartFocus={(task) => setActiveFocusTask(task)}
              onAddTask={handleAddTask}
              courses={courses.map((c) => ({ id: c.id, code: c.code, color: c.color }))}
              onOpenScheduler={() => setIsSchedulerOpen(true)}
              onRefreshTasks={fetchTasks}
            />

            {/* Course Cards Grid */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <LayoutGrid className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                    Enrolled Courses & Grade Standings
                  </h2>
                </div>
                <span className="text-xs text-gray-400">Click any card to launch What-If Simulator</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {courses.map((course) => (
                  <CourseCard
                    key={course.id}
                    course={course}
                    onOpenDetails={(c) => setSelectedCourse(c)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Canvas Announcements & Upcoming Timeline */}
          <div className="lg:col-span-1 space-y-8">
            {/* Canvas Live Announcements & Feedback Feed */}
            <AnnouncementsFeed />

            {/* Upcoming Deadlines Timeline */}
            <UpcomingTimeline assignments={allUpcoming} />
          </div>
        </div>
      </main>

      {/* Modals */}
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
        task={activeFocusTask}
        onClose={() => setActiveFocusTask(null)}
        onLogTime={async (taskId, actualMinutes) => {
          await fetch("/api/tasks", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: taskId, actual_minutes: actualMinutes }),
          });
        }}
        onMarkComplete={async (taskId) => {
          await handleToggleTask(taskId, false);
        }}
      />

      <StudySchedulerPanel
        isOpen={isSchedulerOpen}
        onClose={() => setIsSchedulerOpen(false)}
        courses={courses.map((c) => ({ id: c.id, code: c.code, color: c.color }))}
        onSettingsSaved={() => {}}
      />
      <StudyBuddyPanel courses={courses} activeCourseId={selectedCourse?.id} />
    </div>
  );
}
