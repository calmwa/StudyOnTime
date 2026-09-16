"use client";

import { courseCodeLabel } from "@/lib/course-display";

import React, { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Plus,
  BrainCircuit,
  Sparkles,
  AlertCircle,
  RefreshCw,
  CalendarDays,
} from "lucide-react";

export interface StudyTask {
  id: string;
  course_id: string;
  assignment_id?: string | null;
  course_code?: string;
  course_color?: string;
  title: string;
  scheduled_date: string;
  planned_minutes: number;
  actual_minutes: number;
  is_completed: number;
  task_type: string;
}

interface TodayTasksProps {
  tasks: StudyTask[];
  onToggleTask: (taskId: string, currentStatus: boolean) => Promise<void>;
  onStartFocus: (task: StudyTask) => void;
  onOpenTask: (task: StudyTask) => void;
  onAddTask: (title: string, courseId: string, minutes: number) => Promise<void>;
  courses: { id: string; code: string; color: string }[];
  allowScheduling?: boolean;
  onOpenScheduler?: () => void;
  onRefreshTasks?: () => Promise<void>;
}

export const TodayTasks: React.FC<TodayTasksProps> = ({
  tasks,
  onToggleTask,
  onStartFocus,
  onOpenTask,
  onAddTask,
  courses,
  allowScheduling = true,
  onOpenScheduler,
  onRefreshTasks,
}) => {
  const [newTitle, setNewTitle] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || "");
  const [plannedMinutes, setPlannedMinutes] = useState(45);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingTasks, setPendingTasks] = useState<Set<string>>(new Set());
  const effectiveCourseId = courses.some(course => course.id === selectedCourseId) ? selectedCourseId : courses[0]?.id || "";
  const [isAdding, setIsAdding] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRedistributing, setIsRedistributing] = useState(false);
  const [genFeedback, setGenFeedback] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !newTitle.trim() || !effectiveCourseId) return;
    setIsSaving(true); setGenFeedback(null);
    try {
      await onAddTask(newTitle.trim(), effectiveCourseId, plannedMinutes);
      setNewTitle(""); setIsAdding(false);
    } catch (error) { setGenFeedback(error instanceof Error ? error.message : "Unable to save task. Try again."); }
    finally { setIsSaving(false); }
  };

  const toggleTask = async (id: string, completed: boolean) => {
    if (pendingTasks.has(id)) return;
    setPendingTasks(previous => new Set(previous).add(id));
    try { await onToggleTask(id, completed); }
    catch (error) { setGenFeedback(error instanceof Error ? error.message : "Unable to update task."); }
    finally { setPendingTasks(previous => { const next = new Set(previous); next.delete(id); return next; }); }
  };

  const handleAutoGenerate = async () => {
    setIsGenerating(true);
    setGenFeedback(null);
    try {
      const res = await fetch("/api/scheduler/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_hours_per_day: 4, plan_days: 14 }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Unable to update your study plan");
      if (data.success) {
        setGenFeedback(`✨ Generated ${data.generated} sessions across 14 days`);
        await onRefreshTasks?.();
        setTimeout(() => setGenFeedback(null), 4000);
      }
    } catch (err) {
      setGenFeedback(err instanceof Error ? err.message : "Generation failed. Try again.");
    }
    setIsGenerating(false);
  };

  const handleRedistribute = async () => {
    setIsRedistributing(true);
    setGenFeedback(null);
    try {
      const res = await fetch("/api/scheduler/redistribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_hours_per_day: 4, plan_days: 14 }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Unable to update your study plan");
      if (data.success) {
        if (data.redistributed > 0) {
          setGenFeedback(`↗ Rescheduled ${data.redistributed} missed session${data.redistributed !== 1 ? "s" : ""}`);
        } else {
          setGenFeedback("✓ No missed sessions to redistribute");
        }
        await onRefreshTasks?.();
        setTimeout(() => setGenFeedback(null), 4000);
      }
    } catch (err) {
      setGenFeedback(err instanceof Error ? err.message : "Rescheduling failed. Try again.");
    }
    setIsRedistributing(false);
  };

  const totalPlanned = tasks.reduce((s, t) => s + (t.planned_minutes || 0), 0);
  const completedMinutes = tasks.filter((t) => t.is_completed).reduce((s, t) => s + (t.planned_minutes || 0), 0);
  const progressPercent = totalPlanned > 0 ? Math.round((completedMinutes / totalPlanned) * 100) : 0;

  return (
    <div className="glass-panel rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="p-5 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <BrainCircuit className="w-5 h-5 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">Today&apos;s Study Plan</h2>
          </div>
          <div className="flex items-center space-x-1.5">
            {/* Weekly Scheduler button */}
            {onOpenScheduler && (
              <button
                onClick={onOpenScheduler}
                className="text-xs flex items-center space-x-1 text-violet-400 hover:text-violet-300 font-medium px-2.5 py-1 rounded-lg bg-violet-500/10 border border-violet-500/20 transition-colors"
                title="Open 7-day weekly planner"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Weekly Plan</span>
              </button>
            )}

            {allowScheduling && <>
            {/* Auto-Generate button */}
            <button
              onClick={handleAutoGenerate}
              disabled={isGenerating}
              className="text-xs flex items-center space-x-1 text-violet-300 hover:text-violet-200 font-medium px-2.5 py-1 rounded-lg bg-violet-500/10 border border-violet-500/20 hover:bg-violet-500/20 transition-colors disabled:opacity-60"
              title="Auto-generate priority study plan for 14 days"
            >
              {isGenerating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{isGenerating ? "Generating..." : "Auto Plan"}</span>
            </button>

            {/* Redistribute Missed button */}
            <button
              onClick={handleRedistribute}
              disabled={isRedistributing}
              className="text-xs flex items-center space-x-1 text-amber-400 hover:text-amber-300 font-medium px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 transition-colors disabled:opacity-60"
              title="Move incomplete past tasks to upcoming days"
            >
              {isRedistributing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Reschedule</span>
            </button>

            </>}

            {/* Add Task button */}
            <button
              onClick={() => setIsAdding(!isAdding)}
              className="text-xs flex items-center space-x-1 text-emerald-400 hover:text-emerald-300 font-medium px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Progress bar */}
        {tasks.length > 0 && (
          <div className="space-y-1 mb-3">
            <div className="flex items-center justify-between text-[10px] text-gray-400">
              <span>{completedMinutes}m done · {totalPlanned - completedMinutes}m remaining</span>
              <span className="font-semibold text-emerald-400">{progressPercent}%</span>
            </div>
            <div className="h-1 bg-surface rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Feedback banner */}
        {genFeedback && (
          <div role="status" className="mb-3 px-3 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/20 text-[11px] text-violet-300 font-medium">
            {genFeedback}
          </div>
        )}
      </div>

      {/* Add Task Form */}
      {isAdding && (
        <div className="px-5 pb-4">
          <form onSubmit={handleCreate} className="p-3 bg-surface-raised rounded-lg border border-border space-y-3">
            <input
              type="text"
              aria-label="Task title"
              maxLength={500}
              required
              placeholder="e.g. Review Bellman-Ford proofs for Exam 2"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3 py-1.5 bg-background border border-border rounded-md text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
              autoFocus
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Course"
                value={effectiveCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="px-2.5 py-1.5 bg-background border border-border rounded-md text-xs text-gray-200 focus:outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>

              <div className="flex items-center space-x-1 text-xs text-gray-400">
                <span>Time:</span>
                <input
                  type="number"
                  aria-label="Planned minutes"
                  max="1440"
                  required
                  min="15"
                  step="15"
                  value={plannedMinutes}
                  onChange={(e) => setPlannedMinutes(Number(e.target.value))}
                  className="w-16 px-2 py-1 bg-background border border-border rounded-md text-xs text-white text-center"
                />
                <span>min</span>
              </div>

              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-2.5 py-1 text-xs text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !effectiveCourseId}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Tasks List */}
      <div className="px-5 pb-5 space-y-2">
        {tasks.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <p className="text-xs text-gray-500">No study tasks scheduled for today.</p>
            {allowScheduling && <button
              onClick={handleAutoGenerate}
              disabled={isGenerating}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/30 rounded-lg text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate AI Study Plan</span>
            </button>}
          </div>
        ) : (
          tasks.map((task) => {
            const isDone = Boolean(task.is_completed);
            const isAIScheduled = task.task_type === "ai_scheduled";
            return (
              <div
                key={task.id}
                className={`group flex items-center justify-between p-3 rounded-lg border transition-all ${
                  isDone
                    ? "bg-surface/40 border-border/40 opacity-60"
                    : isAIScheduled
                    ? "bg-violet-500/5 border-violet-500/20 hover:border-violet-500/30 shadow-sm"
                    : "bg-surface-raised hover:bg-surface-hover border-border shadow-sm"
                }`}
              >
                <div className="flex items-center space-x-3 flex-1 min-w-0">
                  <button
                    onClick={() => void toggleTask(task.id, isDone)}
                    disabled={pendingTasks.has(task.id)}
                    aria-label={`Mark ${task.title} ${isDone ? "incomplete" : "complete"}`}
                    className="flex-shrink-0 text-gray-400 hover:text-emerald-400 transition-colors"
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 fill-emerald-500/20" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <button type="button" onClick={() => onOpenTask(task)} aria-haspopup="dialog" aria-label={`View study plan: ${task.title}`} className="flex flex-col min-w-0 flex-1 py-2 text-left rounded focus-visible:outline focus-visible:outline-emerald-400">
                    <span
                      className={`text-xs font-medium truncate ${
                        isDone ? "line-through text-gray-500" : "text-gray-100"
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 mt-0.5">
                      {task.course_code && (
                        <span
                          className="text-[10px] font-semibold px-1.5 rounded border"
                          style={{
                            color: task.course_color || "#10B981",
                            borderColor: `${task.course_color || "#10B981"}33`,
                            backgroundColor: `${task.course_color || "#10B981"}15`,
                          }}
                        >
                          {courseCodeLabel(task.course_code)}
                        </span>
                      )}
                      {isAIScheduled && !isDone && (
                        <span className="text-[9px] font-semibold text-violet-400 flex items-center space-x-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>AI Scheduled</span>
                        </span>
                      )}
                      <span className="text-[10px] text-gray-400 flex items-center space-x-1">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{task.planned_minutes} min</span>
                      </span>
                    </span>
                    <span className="mt-1 text-[10px] text-blue-300">View overview & resources →</span>
                  </button>
                </div>

                {!isDone && (
                  <button
                    onClick={() => onStartFocus(task)}
                    className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 flex items-center space-x-1 px-2 py-1 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 text-xs font-medium transition-all"
                  >
                    <Play className="w-3 h-3 fill-blue-400" />
                    <span>Focus</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
