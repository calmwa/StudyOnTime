"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  CalendarDays,
  Clock,
  CheckCircle2,
  Circle,
  TrendingUp,
  AlertCircle,
  Settings2,
  Sparkles,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { StudyTask } from "./TodayTasks";

interface StudySchedulerPanelProps {
  isOpen: boolean;
  onClose: () => void;
  courses: { id: string; code: string; color: string }[];
  onSettingsSaved?: (settings: SchedulerSettings) => void;
}

export interface SchedulerSettings {
  max_hours_per_day: number;
  plan_days: number;
  auto_redistribute: boolean;
}

interface DayData {
  dateKey: string;
  label: string;
  shortLabel: string;
  isToday: boolean;
  tasks: StudyTask[];
  totalMinutes: number;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function formatDayLabel(d: Date, isToday: boolean): string {
  if (isToday) return "Today";
  return `${DAY_NAMES[d.getDay()]} ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function formatShortLabel(d: Date, isToday: boolean): string {
  if (isToday) return "Today";
  return `${DAY_NAMES[d.getDay()]} ${d.getDate()}`;
}

export const StudySchedulerPanel: React.FC<StudySchedulerPanelProps> = ({
  isOpen,
  onClose,
  courses,
  onSettingsSaved,
}) => {
  const [allTasks, setAllTasks] = useState<StudyTask[]>([]);
  const [settings, setSettings] = useState<SchedulerSettings>({
    max_hours_per_day: 4,
    plan_days: 7,
    auto_redistribute: false,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRedistributing, setIsRedistributing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());
  const [lastGenResult, setLastGenResult] = useState<{ generated: number } | null>(null);
  const [lastRedistResult, setLastRedistResult] = useState<{ redistributed: number; skipped: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [tasksRes, settingsRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/scheduler/settings"),
      ]);
      const tasksData = await tasksRes.json();
      const settingsData = await settingsRes.json();

      if (tasksData.tasks) setAllTasks(tasksData.tasks);
      if (settingsData.settings) {
        setSettings((previous) => ({ ...previous, ...settingsData.settings }));
      }
    } catch (err) {
      console.error("Failed to load scheduler data", err);
    }
    setIsLoading(false);
  };

  const handleSaveSettings = async () => {
    await fetch("/api/scheduler/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    onSettingsSaved?.(settings);
    setShowSettings(false);
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    setLastGenResult(null);
    try {
      const res = await fetch("/api/scheduler/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_hours_per_day: settings.max_hours_per_day,
          plan_days: settings.plan_days,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLastGenResult({ generated: data.generated });
        await loadData();
      }
    } catch (err) {
      console.error("Generation failed", err);
    }
    setIsGenerating(false);
  };

  const handleRedistribute = async () => {
    setIsRedistributing(true);
    setLastRedistResult(null);
    try {
      const res = await fetch("/api/scheduler/redistribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_hours_per_day: settings.max_hours_per_day,
          plan_days: settings.plan_days,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLastRedistResult({ redistributed: data.redistributed, skipped: data.skipped });
        await loadData();
      }
    } catch (err) {
      console.error("Redistribution failed", err);
    }
    setIsRedistributing(false);
  };

  const toggleDayExpanded = (dateKey: string) => {
    setExpandedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
  };

  if (!isOpen) return null;

  // Build 7-day view
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days: DayData[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(today, i);
    const dateKey = toDateKey(date);
    const isToday = i === 0;
    const dayTasks = allTasks.filter((t) => t.scheduled_date?.slice(0, 10) === dateKey);
    const totalMinutes = dayTasks.reduce((s, t) => s + (t.planned_minutes || 0), 0);

    days.push({
      dateKey,
      label: formatDayLabel(date, isToday),
      shortLabel: formatShortLabel(date, isToday),
      isToday,
      tasks: dayTasks,
      totalMinutes,
    });
  }

  const maxMinutesPerDay = settings.max_hours_per_day * 60;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Panel */}
      <div className="relative h-full w-full max-w-xl bg-[#0d1117] border-l border-border shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-purple-700 flex items-center justify-center shadow-lg shadow-violet-950">
              <CalendarDays className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Adaptive Study Scheduler</h2>
              <p className="text-[11px] text-gray-400">7-day intelligent study plan</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`p-2 rounded-lg border text-gray-400 hover:text-white transition-colors ${showSettings ? "bg-surface-raised border-violet-500/30 text-violet-300" : "bg-surface-raised border-border hover:bg-surface-hover"}`}
              title="Scheduler settings"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-surface-raised hover:bg-surface-hover border border-border text-gray-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <div className="px-5 py-4 border-b border-border bg-surface-raised/50 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-300">Scheduler Preferences</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1.5">Max Hours / Day</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={settings.max_hours_per_day}
                    onChange={(e) => setSettings((s) => ({ ...s, max_hours_per_day: Number(e.target.value) }))}
                    className="flex-1 accent-violet-500"
                  />
                  <span className="text-xs font-bold text-violet-300 w-8 text-center">{settings.max_hours_per_day}h</span>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1.5">Plan Window</label>
                <select
                  value={settings.plan_days}
                  onChange={(e) => setSettings((s) => ({ ...s, plan_days: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-gray-200 focus:outline-none focus:border-violet-500"
                >
                  <option value={7}>7 days</option>
                  <option value={14}>14 days</option>
                  <option value={21}>21 days</option>
                </select>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="auto-redist"
                checked={settings.auto_redistribute}
                onChange={(e) => setSettings((s) => ({ ...s, auto_redistribute: e.target.checked }))}
                className="accent-violet-500 rounded"
              />
              <label htmlFor="auto-redist" className="text-xs text-gray-300">
                Auto-redistribute missed sessions on login
              </label>
            </div>
            <button
              onClick={handleSaveSettings}
              className="px-4 py-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold rounded-lg transition-colors"
            >
              Save Preferences
            </button>
          </div>
        )}

        {/* Action Bar */}
        <div className="px-5 py-3 border-b border-border bg-surface flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={handleGenerate}
              disabled={isGenerating}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white rounded-lg text-xs font-bold shadow-md shadow-violet-950 transition-all disabled:opacity-60"
            >
              {isGenerating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isGenerating ? "Generating..." : "Auto-Generate Plan"}</span>
            </button>

            <button
              onClick={handleRedistribute}
              disabled={isRedistributing}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-surface-raised hover:bg-surface-hover border border-border text-xs font-semibold text-amber-300 rounded-lg transition-colors disabled:opacity-60"
              title="Move all incomplete past tasks to upcoming open slots"
            >
              {isRedistributing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              <span>Redistribute Missed</span>
            </button>
          </div>

          <div className="text-[11px] text-gray-500">
            Cap: <span className="text-violet-300 font-semibold">{settings.max_hours_per_day}h/day</span>
          </div>
        </div>

        {/* Feedback banners */}
        {lastGenResult && (
          <div className="mx-5 mt-3 p-2.5 rounded-lg bg-violet-500/10 border border-violet-500/30 text-[11px] text-violet-300 flex items-center space-x-2">
            <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Generated <strong>{lastGenResult.generated}</strong> study sessions across the next {settings.plan_days} days.</span>
          </div>
        )}
        {lastRedistResult && (
          <div className="mx-5 mt-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center space-x-2">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              Rescheduled <strong>{lastRedistResult.redistributed}</strong> missed tasks.
              {lastRedistResult.skipped > 0 && ` (${lastRedistResult.skipped} couldn't fit in current window)`}
            </span>
          </div>
        )}

        {/* 7-day Calendar */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="w-6 h-6 text-violet-400 animate-spin" />
            </div>
          ) : (
            days.map((day) => {
              const loadPercent = Math.min(100, (day.totalMinutes / maxMinutesPerDay) * 100);
              const isOverloaded = day.totalMinutes > maxMinutesPerDay;
              const completedCount = day.tasks.filter((t) => t.is_completed).length;
              const isExpanded = expandedDays.has(day.dateKey);

              return (
                <div
                  key={day.dateKey}
                  className={`rounded-xl border overflow-hidden transition-all ${
                    day.isToday
                      ? "border-violet-500/40 bg-violet-500/5"
                      : "border-border bg-surface-raised/40"
                  }`}
                >
                  {/* Day Header */}
                  <button
                    onClick={() => toggleDayExpanded(day.dateKey)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-surface-hover/30 transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className={`text-xs font-bold ${day.isToday ? "text-violet-300" : "text-white"}`}>
                            {day.label}
                          </span>
                          {day.isToday && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                              TODAY
                            </span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2 mt-0.5">
                          <span className="text-[10px] text-gray-400">
                            {day.tasks.length} task{day.tasks.length !== 1 ? "s" : ""}
                          </span>
                          {completedCount > 0 && (
                            <span className="text-[10px] text-emerald-400">
                              · {completedCount} done
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3">
                      {/* Load bar */}
                      <div className="flex items-center space-x-2">
                        <div className="w-20 h-1.5 bg-surface rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isOverloaded
                                ? "bg-rose-400"
                                : loadPercent > 75
                                ? "bg-amber-400"
                                : "bg-violet-400"
                            }`}
                            style={{ width: `${loadPercent}%` }}
                          />
                        </div>
                        <span className={`text-[10px] font-semibold w-12 text-right ${
                          isOverloaded ? "text-rose-400" : "text-gray-400"
                        }`}>
                          {Math.round(day.totalMinutes / 60 * 10) / 10}h
                          {isOverloaded && " ⚠"}
                        </span>
                      </div>

                      {isExpanded
                        ? <ChevronUp className="w-3.5 h-3.5 text-gray-500" />
                        : <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                      }
                    </div>
                  </button>

                  {/* Task List (expanded) */}
                  {isExpanded && (
                    <div className="border-t border-border/50 divide-y divide-border/30">
                      {day.tasks.length === 0 ? (
                        <p className="px-4 py-3 text-[11px] text-gray-500 italic">No sessions scheduled · free day!</p>
                      ) : (
                        day.tasks.map((task) => {
                          const isDone = Boolean(task.is_completed);
                          const isAI = task.task_type === "ai_scheduled";
                          const courseColor = task.course_color || "#7c3aed";

                          return (
                            <div
                              key={task.id}
                              className={`flex items-center space-x-3 px-4 py-2.5 ${isDone ? "opacity-50" : ""}`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-gray-500 flex-shrink-0" />
                              )}
                              <div className="flex-1 min-w-0">
                                <p className={`text-xs truncate ${isDone ? "line-through text-gray-500" : "text-gray-100"}`}>
                                  {task.title}
                                </p>
                                <div className="flex items-center space-x-2 mt-0.5">
                                  {task.course_code && (
                                    <span
                                      className="text-[9px] font-bold px-1.5 py-0.5 rounded border"
                                      style={{
                                        color: courseColor,
                                        borderColor: `${courseColor}33`,
                                        backgroundColor: `${courseColor}15`,
                                      }}
                                    >
                                      {task.course_code}
                                    </span>
                                  )}
                                  {isAI && (
                                    <span className="text-[9px] font-semibold text-violet-400 flex items-center space-x-0.5">
                                      <Sparkles className="w-2.5 h-2.5" />
                                      <span>AI</span>
                                    </span>
                                  )}
                                  <span className="text-[10px] text-gray-500 flex items-center space-x-1">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>{task.planned_minutes}m</span>
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer stat strip */}
        <div className="px-5 py-3 border-t border-border bg-surface flex items-center justify-between text-[11px] text-gray-400">
          <div className="flex items-center space-x-4">
            <span>
              Total this week:{" "}
              <span className="text-white font-semibold">
                {Math.round(days.reduce((s, d) => s + d.totalMinutes, 0) / 60 * 10) / 10}h
              </span>
            </span>
            <span>
              Tasks:{" "}
              <span className="text-white font-semibold">
                {days.reduce((s, d) => s + d.tasks.length, 0)}
              </span>
            </span>
          </div>
          <div className="flex items-center space-x-1 text-violet-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="font-medium">Priority-weighted</span>
          </div>
        </div>
      </div>
    </div>
  );
};
