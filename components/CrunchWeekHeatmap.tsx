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

export const CrunchWeekHeatmap: React.FC<CrunchWeekHeatmapProps> = ({ courses }) => {
  const assignmentDates = useMemo(() => courses
    .flatMap((course) => course.assignments || [])
    .map((assignment) => new Date(assignment.due_at))
    .filter((date) => !Number.isNaN(date.getTime()))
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
        if (a.due_at) {
          const due = new Date(a.due_at);
          if (due >= weekStart && due < weekEnd) {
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

      {/* 16-Week Heatmap Bars */}
      <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5 pt-1">
        {weeks.map((w) => {
          const isSelected = w.weekNum === selectedWeek;
          const style = getIntensityStyle(w.intensity, w.isCurrentWeek, isSelected);

          return (
            <button
              key={w.weekNum}
              onClick={() => setSelectedWeek(w.weekNum)}
              className={`p-2 rounded-lg border flex flex-col items-center justify-between h-20 transition-all cursor-pointer hover:border-emerald-400 relative ${style}`}
            >
              {w.isCurrentWeek && (
                <span className="absolute -top-1.5 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full border border-background animate-pulse" title="Current Week" />
              )}
              <span className="text-[10px] font-mono font-bold tracking-tight">{w.label}</span>
              <div className="my-auto flex flex-col items-center">
                <span className="text-xs font-extrabold">{w.items.length}</span>
                <span className="text-[8px] uppercase">{w.items.length === 1 ? "item" : "items"}</span>
              </div>
              {w.intensity === "crunch" && (
                <span className="text-[8px] font-bold text-rose-400 uppercase">🔥 Heavy</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Week Detail Panel */}
      <div className="mt-4 pt-3 border-t border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-extrabold text-white px-2 py-0.5 rounded bg-surface-raised border border-border">
            Week {activeWeekData.weekNum} Deliverables ({activeWeekData.items.length})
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
                className="flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-surface-raised border border-border text-xs"
              >
                <span
                  className="font-bold text-[10px]"
                  style={{ color: item.courseColor }}
                >
                  {item.courseCode}:
                </span>
                <span className="text-gray-200 font-medium truncate max-w-[180px]">
                  {item.name}
                </span>
                <span className="text-[10px] text-gray-400 uppercase font-semibold">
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
