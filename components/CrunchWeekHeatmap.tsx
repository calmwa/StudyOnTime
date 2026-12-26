"use client";

import { assignmentStatus, assignmentPointsLabel } from "@/lib/assignment-overview";
import { compareAssignmentDeadlines } from "@/lib/assignment-order";
import { courseCodeLabel } from "@/lib/course-display";
import { nextLocalMidnight, semesterWeekDates } from "@/lib/semester-weeks";

import React, { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, History, ChevronUp, Circle, CheckCircle2 } from "lucide-react";
import { CourseData } from "./CourseCard";
import { PreviewContext } from "./PreviewContext";

interface CrunchWeekHeatmapProps {
  courses: CourseData[];
  onSelectAssignment: (id: string) => void;
  onToggleCompletion: (id: string, completed: boolean) => Promise<void>;
}

interface WeekData {
  weekNum: number;
  label: string;
  items: {
    id: string;
    name: string;
    courseCode: string;
    courseColor: string;
    type: string;
    due_at: string;
    points: number;
    pointsLabel: string;
    status: string;
    done: boolean;
    canvasDone: boolean;
  }[];
  intensity: "low" | "medium" | "high" | "crunch";
  isCurrentWeek: boolean;
  isPastWeek: boolean;
}

const parseDueDate = (dueAt: unknown): Date | null => {
  if (typeof dueAt !== "string" || !dueAt.trim()) return null;
  const date = new Date(dueAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

const isExcused = (assignment: unknown) => {
  if (!assignment || typeof assignment !== "object") return false;
  const { is_excused } = assignment as { is_excused?: unknown };
  return is_excused === true || is_excused === 1;
};

export const CrunchWeekHeatmap: React.FC<CrunchWeekHeatmapProps> = ({ courses, onSelectAssignment, onToggleCompletion }) => {
  const isPreview = React.useContext(PreviewContext);
  const [nowTime, setNowTime] = useState<number | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  async function toggleCompletion(id: string, completed: boolean) {
    if (pending.has(id)) return;
    setPending(previous => new Set(previous).add(id));
    setError("");
    try { await onToggleCompletion(id, completed); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to save completion. Please try again."); }
    finally { setPending(previous => { const next = new Set(previous); next.delete(id); return next; }); }
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setNowTime(now.getTime());
      timer = setTimeout(refresh, Math.min(60_000, nextLocalMidnight(now).getTime() - now.getTime() + 25));
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const assignmentDates = useMemo(() => courses
    .flatMap((course) => course.assignments || [])
    .filter((assignment) => !isExcused(assignment))
    .map((assignment) => parseDueDate(assignment.due_at))
    .filter((date): date is Date => date !== null)
    .sort((a, b) => a.getTime() - b.getTime()), [courses]);

  const semesterStart = useMemo(() => {
    const configuredStart = process.env.NEXT_PUBLIC_SEMESTER_START;
    if (configuredStart) {
      const configuredDate = new Date(`${configuredStart}T00:00:00`);
      if (!Number.isNaN(configuredDate.getTime())) return configuredDate;
    }

    // Demo dates move with each visit, including breaks between academic terms.
    // Start on the local Monday containing the first sample deadline.
    if (isPreview && assignmentDates.length) {
      const monday = new Date(assignmentDates[0]);
      monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
      monday.setHours(0, 0, 0, 0);
      return monday;
    }

    const reference = assignmentDates[Math.floor(assignmentDates.length / 2)] || new Date();
    const isFall = reference.getMonth() >= 6;
    const start = new Date(reference.getFullYear(), isFall ? 7 : 0, isFall ? 15 : 5);
    const daysUntilMonday = (8 - start.getDay()) % 7;
    start.setDate(start.getDate() + daysUntilMonday);
    return start;
  }, [assignmentDates, isPreview]);

  const weekDates = useMemo(() => Array.from({ length: 16 }, (_, index) =>
    semesterWeekDates(semesterStart, index)), [semesterStart]);
  const currentWeek = weekDates.findIndex(({ start, end }) =>
    nowTime !== null && nowTime >= start.getTime() && nowTime < end.getTime()) + 1;
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);

  const weeks: WeekData[] = Array.from({ length: 16 }, (_, i) => {
    const weekNum = i + 1;
    const { start: weekStart, end: weekEnd } = weekDates[i];
    const isCurrentWeek = weekNum === currentWeek;
    const isPastWeek = nowTime !== null && nowTime >= weekEnd.getTime();

    // Find all assignments in this week
    const weekItems: WeekData["items"] = [];
    courses.forEach((c) => {
      c.assignments?.forEach((a: any) => {
        const due = parseDueDate(a.due_at);
        if (!isExcused(a) && due && due >= weekStart && due < weekEnd) {
          weekItems.push({
            id: a.id,
            name: a.name,
            courseCode: c.code,
            courseColor: c.color,
            type: a.assignment_type || "assignment",
            due_at: a.due_at,
            points: a.points_possible,
            pointsLabel: assignmentPointsLabel(a),
            status: assignmentStatus(a, new Date(nowTime || Date.now())),
            done: Boolean(a.is_completed_locally || a.is_submitted || a.is_graded),
            canvasDone: Boolean(a.is_submitted || a.is_graded),
          });
        }
      });
    });

    weekItems.sort((a, b) => Number(a.done) - Number(b.done) || compareAssignmentDeadlines(a, b, nowTime ?? Date.now()));

    // Compute intensity
    const hasExam = weekItems.some((item) => item.type === "exam");
    const hasProject = weekItems.some((item) => item.type === "project");
    const count = weekItems.length;

    let intensity: "low" | "medium" | "high" | "crunch" = "low";
    if ((hasExam && hasProject) || (hasExam && count >= 2) || count >= 4) {
      intensity = "crunch";
    } else if (hasExam || (hasProject && count >= 2) || count >= 3) {
      intensity = "high";
    } else if (count >= 1 || hasProject) {
      intensity = "medium";
    }

    return {
      weekNum,
      label: `W${weekNum}`,
      items: weekItems,
      intensity,
      isCurrentWeek,
      isPastWeek,
    };
  });

  const activeWeekData = weeks.find((w) => w.weekNum === selectedWeek) || weeks[0];
  const getIntensityStyle = (intensity: string, isPast: boolean, isSelected: boolean) => {
    let base = "border-border bg-surface-raised/60 text-gray-400";

    switch (intensity) {
      case "crunch":
        base = "border-rose-500/50 bg-rose-950/40 text-rose-300 shadow-sm shadow-rose-950/50";
        break;
      case "high":
        base = "border-amber-500/40 bg-amber-950/30 text-amber-300";
        break;
      case "medium":
        base = "border-blue-500/30 bg-blue-950/20 text-blue-300";
        break;
      case "low":
      default:
        base = "border-border/60 bg-surface/50 text-gray-500";
        break;
    }

    if (isPast) {
      base = "border-gray-600/40 bg-gray-800/40 text-gray-400";
    }

    if (isSelected) {
      base += " ring-2 ring-emerald-400 scale-105 z-10 font-bold";
    }

    return base;
  };

  return (
    <div className="glass-panel rounded-xl p-5 border border-border">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <div className="flex items-center space-x-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Semester Workload & Crunch Week Heatmap
            </h2>
          </div>
          <p className="mt-2 text-xs text-white">
            Click or tap a week below to view its full assignment list.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400">
          <span className="flex items-center space-x-1">
            <History className="h-2.5 w-2.5" aria-hidden="true" />
            <span>Past</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-surface/80 border border-border" />
            <span>Light</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-500/30 border border-blue-500/50" />
            <span>Moderate</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/30 border border-amber-500/50" />
            <span>High</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/40 border border-rose-500/70" />
            <span>Crunch Week</span>
          </span>
        </div>
      </div>

      {/* 16-Week Heatmap Bars */}
      <div className="grid grid-cols-8 gap-1.5 pt-1 sm:grid-cols-16" data-testid="semester-workload-heatmap">
        {weeks.map((w) => {
          const isSelected = w.weekNum === selectedWeek;
          const style = getIntensityStyle(w.intensity, w.isPastWeek, isSelected);
          const weekState = w.isPastWeek ? "past" : w.isCurrentWeek ? "current" : "upcoming";

          return (
            <button
              key={w.weekNum}
              type="button"
              onClick={() => setSelectedWeek(previous => previous === w.weekNum ? null : w.weekNum)}
              aria-label={`Week ${w.weekNum}, ${w.isPastWeek ? "passed" : weekState}, ${w.items.length} scheduled ${w.items.length === 1 ? "deliverable" : "deliverables"}`}
              aria-current={w.isCurrentWeek ? "date" : undefined}
              aria-pressed={isSelected}
              aria-expanded={isSelected}
              aria-controls="weekly-deliverables"
              data-week-state={weekState}
              className={`relative flex h-20 cursor-pointer flex-col items-center justify-between rounded-lg border p-2 transition-all hover:border-emerald-400 ${style}`}
            >
              {w.isCurrentWeek && (
                <span className="absolute -top-1.5 -right-1 h-2.5 w-2.5 rounded-full border border-background bg-emerald-400 animate-pulse" title="Current Week" />
              )}
              <span className="text-[10px] font-mono font-bold tracking-tight">{w.label}</span>
              <div className="my-auto flex flex-col items-center">
                <span className="text-xs font-extrabold">{w.items.length}</span>
                <span className="text-[8px] uppercase">{w.items.length === 1 ? "item" : "items"}</span>
              </div>
              {w.isPastWeek ? (
                <span className="flex items-center gap-0.5 text-[8px] font-bold uppercase">
                  <History className="h-2.5 w-2.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Past</span>
                </span>
              ) : w.intensity === "crunch" && (
                <span className="text-[8px] font-bold uppercase text-rose-400">🔥 Heavy</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Week Detail Panel */}
      {selectedWeek !== null && <div id="weekly-deliverables" className="mt-4 flex flex-col gap-3 border-t border-border/80 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-white px-2 py-0.5 rounded bg-surface-raised border border-border">
            Week {activeWeekData.weekNum} Scheduled Deliverables ({activeWeekData.items.length})
          </span>
          {activeWeekData.isPastWeek && (
            <span className="flex items-center gap-1 rounded border border-gray-600/40 bg-gray-800/40 px-2 py-0.5 text-[10px] font-bold text-gray-400">
              <History className="h-3 w-3" aria-hidden="true" />
              Past week
            </span>
          )}
          {activeWeekData.isCurrentWeek && (
            <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              📍 Current Active Week
            </span>
          )}
          {activeWeekData.intensity === "crunch" && (
            <span className="text-[10px] font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 flex items-center space-x-1">
              <AlertTriangle className="w-3 h-3 text-rose-400" />
              <span>Crunch Week: Overlapping Deliverables</span>
            </span>
          )}
          <button type="button" onClick={() => { setSelectedWeek(null); document.querySelector<HTMLButtonElement>(`[data-testid="semester-workload-heatmap"] button[aria-pressed="true"]`)?.focus(); }} className="ml-auto flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-gray-300 hover:bg-surface-hover"><ChevronUp className="h-3 w-3" />Collapse deliverables</button>
        </div>
        <p className="text-xs text-gray-400">Check off finished work here. This does not submit it to Canvas.</p>
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}

        <div
          aria-label={`Week ${activeWeekData.weekNum} scheduled deliverables`}
          className="w-full min-w-0"
          data-testid="semester-workload-assignment-strip"
          role="region"
        >
          {activeWeekData.items.length === 0 ? (
            <span className="text-xs text-gray-500">No major exams or deliverables this week.</span>
          ) : (
            <div className="flex flex-col gap-2">
              {activeWeekData.items.map((item) => (
                <div
                  key={item.id}
                  className={`flex w-full min-w-0 items-start gap-3 rounded-lg border border-border p-3 ${item.done ? "bg-surface/50 text-gray-500" : "bg-surface-raised"}`}
                  data-testid="semester-workload-assignment-card"
                  data-completed={item.done}
                >
                  <button type="button" role="checkbox" aria-checked={item.done} disabled={item.canvasDone || pending.has(item.id)} onClick={() => void toggleCompletion(item.id, !item.done)} aria-label={`${item.canvasDone ? "Completed in Canvas:" : item.done ? "Mark incomplete:" : "Mark complete:"} ${item.name}`} title={item.canvasDone ? "Submitted or graded in Canvas" : "Personal completion tracking"} className="mt-1 shrink-0 text-gray-400 hover:text-emerald-400 transition-colors disabled:cursor-default">
                    {item.done ? <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-emerald-400 fill-emerald-500/20" /> : <Circle aria-hidden="true" className="h-5 w-5" />}
                  </button>
                  <button type="button" onClick={() => onSelectAssignment(item.id)} aria-label={`View assignment: ${item.name}`} className="min-w-0 flex-1 space-y-1 rounded text-left hover:bg-surface-hover focus-visible:outline focus-visible:outline-emerald-400">
                  <span
                    className="block break-words font-bold text-[10px]"
                    style={{ color: item.done ? undefined : item.courseColor }}
                    title={item.courseCode}
                  >
                    {courseCodeLabel(item.courseCode)}
                  </span>
                  <span className={`block min-w-0 break-words text-sm font-medium ${item.done ? "line-through text-gray-500" : "text-gray-200"}`} title={item.name}>
                    {item.name}
                  </span>
                  <div className="flex flex-wrap gap-x-3 gap-y-1"><time dateTime={item.due_at} className={`text-xs ${item.done ? "text-gray-500" : "text-gray-400"}`}>Due {new Date(item.due_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
                  <span className={`text-[10px] font-semibold uppercase ${item.status === "Overdue" ? "text-rose-300" : item.done ? "text-gray-500" : "text-gray-400"}`} title={`${item.pointsLabel} · ${item.status}`}>
                    {item.pointsLabel} · {item.status}
                  </span>
                  </div></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>}
    </div>
  );
};
