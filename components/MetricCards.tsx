"use client";

import React from "react";
import { BookOpen, Clock, AlertTriangle } from "lucide-react";
import { NextBestActionCard } from "./NextBestActionCard";
import { CourseData } from "./CourseCard";

interface MetricCardsProps {
  courses: CourseData[];
  totalCourses: number;
  todayPlannedMinutes: number;
  completedTasksCount: number;
  totalTasksCount: number;
  urgentCount: number;
  onOpenUrgent: () => void;
  onSelectAssignment: (assignmentId: string) => void;
  onStartFocus: (title: string, courseCode: string, courseId: string, minutes: number, assignmentId: string) => void;
}

export const MetricCards: React.FC<MetricCardsProps> = ({
  courses,
  totalCourses,
  todayPlannedMinutes,
  completedTasksCount,
  totalTasksCount,
  urgentCount,
  onOpenUrgent,
  onSelectAssignment,
  onStartFocus,
}) => {
  const hours = Math.floor(todayPlannedMinutes / 60);
  const mins = todayPlannedMinutes % 60;
  const timeFormatted = `${hours}h ${mins}m`;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. Next Best Action / Priority Hero Card (Replaces GPA Card) */}
      <div className="md:col-span-2">
        <NextBestActionCard courses={courses} onStartFocus={onStartFocus} onSelectAssignment={onSelectAssignment} />
      </div>

      {/* 2. Today's Study Budget */}
      <div role="region" aria-label="Today's Study Budget" className="glass-panel rounded-xl p-4 border border-border flex flex-col justify-between relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition-all" />
        <div className="flex items-center justify-between text-gray-400 mb-2">
          <span className="text-xs font-bold uppercase tracking-wider">Today&apos;s Study Budget</span>
          <Clock className="w-4 h-4 text-blue-400" />
        </div>
        <div className="flex items-baseline space-x-2">
          <span data-testid="total-study-budget" className="text-3xl font-extrabold text-white tracking-tight">{timeFormatted}</span>
          <span className="text-xs text-gray-400">budgeted</span>
        </div>
        {totalTasksCount === 0 && <p className="mt-2 text-xs text-gray-400">No study sessions scheduled today. <a href="#tasks" className="relative text-blue-300 underline">Plan study time</a></p>}
        <div className="mt-2 text-xs text-gray-400 flex items-center justify-between">
          <span>{completedTasksCount} of {totalTasksCount} tasks done</span>
          <div className="w-16 bg-surface-raised h-1.5 rounded-full overflow-hidden border border-border">
            <div
              className="bg-blue-500 h-full rounded-full transition-all"
              style={{ width: `${totalTasksCount > 0 ? (completedTasksCount / totalTasksCount) * 100 : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Urgent Deadlines (< 48 hrs) */}
      <button type="button" onClick={onOpenUrgent} aria-haspopup="dialog" aria-label={`Urgent Deliverables: ${urgentCount} assignments`} className={`glass-panel rounded-xl p-4 border text-left flex flex-col justify-between relative overflow-hidden group hover:border-amber-400 focus-visible:outline focus-visible:outline-emerald-400 ${
        urgentCount > 0 ? "border-amber-500/40 bg-amber-500/[0.03]" : "border-border"
      }`}>
        <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition-all" />
        <div className="flex items-center justify-between text-gray-400 mb-2">
          <span className="text-xs font-bold uppercase tracking-wider">Urgent Deliverables</span>
          <AlertTriangle className={`w-4 h-4 ${urgentCount > 0 ? "text-amber-400" : "text-gray-500"}`} />
        </div>
        <div className="flex items-baseline space-x-2">
          <span className="text-3xl font-extrabold text-white tracking-tight">{urgentCount}</span>
          <span className="text-xs text-gray-400">overdue or due within 48 hrs</span>
        </div>
        <div className="mt-2 text-xs font-medium text-amber-400">
          {urgentCount > 0 ? "View all urgent assignments →" : "No outstanding deadlines within 48 hours"}
        </div>
      </button>
    </div>
  );
};
