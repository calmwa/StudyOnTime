"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Calendar, ChevronRight, Info } from "lucide-react";
import { CourseData } from "./CourseCard";

interface CrunchWeekHeatmapProps {
  courses: CourseData[];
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
  }[];
  intensity: "low" | "medium" | "high" | "crunch";
  isCurrentWeek: boolean;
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

export const CrunchWeekHeatmap: React.FC<CrunchWeekHeatmapProps> = ({ courses }) => {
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

    const reference = assignmentDates[Math.floor(assignmentDates.length / 2)] || new Date();
    const isFall = reference.getMonth() >= 6;
    const start = new Date(reference.getFullYear(), isFall ? 7 : 0, isFall ? 15 : 5);
    const daysUntilMonday = (8 - start.getDay()) % 7;
    start.setDate(start.getDate() + daysUntilMonday);
    return start;
  }, [assignmentDates]);

  const semesterStartTime = semesterStart.getTime();
  const currentWeek = Math.min(16, Math.max(1,
    Math.floor((Date.now() - semesterStartTime) / (7 * 24 * 60 * 60 * 1000)) + 1
  ));
  const isDuringSemester = Date.now() >= semesterStartTime
    && Date.now() < semesterStartTime + 16 * 7 * 24 * 60 * 60 * 1000;
  const [selectedWeek, setSelectedWeek] = useState<number>(1);

  useEffect(() => {
    setSelectedWeek(isDuringSemester ? currentWeek : 1);
  }, [semesterStartTime, currentWeek, isDuringSemester]);

  const weeks: WeekData[] = Array.from({ length: 16 }, (_, i) => {
    const weekNum = i + 1;
    const weekStart = new Date(semesterStart.getTime() + i * 7 * 24 * 60 * 60 * 1000);
    const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);

    const now = new Date();
    const isCurrentWeek = now >= weekStart && now < weekEnd;

    // Find all assignments in this week
    const weekItems: any[] = [];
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
          });
        }
      });
    });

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
    };
  });

  const activeWeekData = weeks.find((w) => w.weekNum === selectedWeek) || weeks[0];
  const crunchWeeks = weeks.filter((w) => w.intensity === "crunch" || w.intensity === "high");

  const getIntensityStyle = (intensity: string, isCurrent: boolean, isSelected: boolean) => {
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

    if (isSelected) {
      base += " ring-2 ring-emerald-400 scale-105 z-10 font-bold";
    }

    return base;
  };

  return (
    <div className="glass-panel rounded-xl p-5 border border-border">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div className="flex items-center space-x-2">
          <Activity className="w-5 h-5 text-emerald-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Semester Workload & Crunch Week Heatmap
          </h2>
        </div>
        <div className="flex items-center space-x-3 text-[11px] text-gray-400">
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

      {/* Keep each week readable; the timeline scrolls within the panel instead of shrinking or wrapping. */}
      <div
        aria-describedby="semester-workload-scroll-hint"
        aria-label="Semester workload timeline"
        className="overflow-x-auto overscroll-x-contain pb-2 pt-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        data-testid="semester-workload-timeline"
        role="region"
        tabIndex={0}
        onKeyDown={(event) => {
          const scrollAmount = 96;
          if (event.key === "ArrowLeft") {
            event.currentTarget.scrollBy({ left: -scrollAmount });
          } else if (event.key === "ArrowRight") {
            event.currentTarget.scrollBy({ left: scrollAmount });
          } else if (event.key === "Home") {
            event.currentTarget.scrollTo({ left: 0 });
          } else if (event.key === "End") {
            event.currentTarget.scrollTo({ left: event.currentTarget.scrollWidth });
          } else {
            return;
          }
          event.preventDefault();
        }}
      >
        <p id="semester-workload-scroll-hint" className="sr-only">
          Sixteen weekly workload blocks. Use the left and right arrow keys to scroll the timeline.
        </p>
        <div className="flex min-w-max gap-1.5">
          {weeks.map((w) => {
            const isSelected = w.weekNum === selectedWeek;
            const style = getIntensityStyle(w.intensity, w.isCurrentWeek, isSelected);

            return (
              <button
                key={w.weekNum}
                aria-pressed={isSelected}
                onClick={() => setSelectedWeek(w.weekNum)}
                className={`relative flex h-20 w-[4.75rem] shrink-0 cursor-pointer flex-col items-center justify-between rounded-lg border p-2 transition-all hover:border-emerald-400 ${style}`}
              >
                {w.isCurrentWeek && (
                  <span className="absolute -right-1 -top-1.5 h-2.5 w-2.5 rounded-full border border-background bg-emerald-400 animate-pulse" title="Current Week" />
                )}
                <span className="text-[10px] font-mono font-bold tracking-tight">{w.label}</span>
                <div className="my-auto flex flex-col items-center">
                  <span className="text-xs font-extrabold">{w.items.length}</span>
                  <span className="text-[8px] uppercase">{w.items.length === 1 ? "item" : "items"}</span>
                </div>
                {w.intensity === "crunch" && (
                  <span className="text-[8px] font-bold uppercase text-rose-400">🔥 Heavy</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Week Detail Panel */}
      <div className="mt-4 pt-3 border-t border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-extrabold text-white px-2 py-0.5 rounded bg-surface-raised border border-border">
            Week {activeWeekData.weekNum} Scheduled Deliverables ({activeWeekData.items.length})
          </span>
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
        </div>

        <div className="flex flex-wrap gap-2">
          {activeWeekData.items.length === 0 ? (
            <span className="text-xs text-gray-500">No major exams or deliverables this week.</span>
          ) : (
            activeWeekData.items.map((item) => (
              <div
                key={item.id}
                className="flex min-w-0 max-w-full items-center space-x-1.5 rounded-md border border-border bg-surface-raised px-2.5 py-1 text-xs"
              >
                <span
                  className="max-w-[6rem] shrink truncate font-bold text-[10px] sm:max-w-[10rem]"
                  style={{ color: item.courseColor }}
                  title={item.courseCode}
                >
                  {item.courseCode}:
                </span>
                <span className="max-w-[7.5rem] truncate font-medium text-gray-200 sm:max-w-[180px]" title={item.name}>
                  {item.name}
                </span>
                <span className="max-w-[4.5rem] truncate text-[10px] font-semibold uppercase text-gray-400" title={item.type}>
                  ({item.type})
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
