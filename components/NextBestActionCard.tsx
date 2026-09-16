"use client";

import { courseTitleLabel, courseCodeLabel } from "@/lib/course-display";

import React from "react";
import { Flame, Play, CheckCircle2 } from "lucide-react";
import { CourseData } from "./CourseCard";
import { categoryPriorityWeight, isActionableAssignment } from "@/lib/assignment-eligibility";

interface NextBestActionCardProps {
  courses: CourseData[];
  onSelectAssignment: (assignmentId: string) => void;
  onStartFocus: (title: string, courseCode: string, courseId: string, minutes: number, assignmentId: string) => void;
}

interface PrioritizedAction {
  courseCode: string;
  courseName: string;
  courseColor: string;
  courseId: string;
  assignmentName: string;
  assignmentId: string;
  categoryWeight: number;
  categoryWeightBasis: "group" | "points";
  daysRemaining: number;
  hoursRemaining: number;
  priorityScore: number;
}

export const NextBestActionCard: React.FC<NextBestActionCardProps> = ({ courses, onStartFocus, onSelectAssignment }) => {
  const now = Date.now();
  let bestAction: PrioritizedAction | null = null;

  for (const c of courses) {
    for (const cat of c.categories as any[]) {
      const courseWithSettings = c as CourseData & { apply_assignment_group_weights?: boolean };
      const categoryPriority = categoryPriorityWeight(cat, c.categories as any[], courseWithSettings.apply_assignment_group_weights);
      for (const a of (cat.assignments || [])) {
        if (isActionableAssignment(a) && a.due_at) {
          const dueTime = new Date(a.due_at).getTime();
          const diffMs = dueTime - now;
          const hoursRemaining = diffMs / (1000 * 60 * 60);
          const daysRemaining = Math.max(0.1, hoursRemaining / 24);

          if (hoursRemaining >= -12) {
            const urgencyMultiplier = daysRemaining <= 2 ? 4 : daysRemaining <= 7 ? 2 : 1;
            const priorityScore = (categoryPriority.percent * urgencyMultiplier) / daysRemaining;

            if (!bestAction || priorityScore > bestAction.priorityScore) {
              bestAction = {
                courseCode: c.code,
                courseName: c.name,
                courseColor: c.color,
                courseId: c.id,
                assignmentName: a.name,
                assignmentId: a.id,
                categoryWeight: categoryPriority.percent,
                categoryWeightBasis: categoryPriority.basis,
                daysRemaining: Math.ceil(daysRemaining),
                hoursRemaining: Math.round(hoursRemaining),
                priorityScore,
              };
            }
          }
        }
      }
    }
  }

  if (!bestAction) {
    return (
      <div className="glass-panel rounded-xl p-4 border border-border flex flex-col justify-between relative overflow-hidden bg-gradient-to-br from-surface to-surface-raised h-full min-h-[140px]">
        <div className="flex items-center justify-between text-gray-400 mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center space-x-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Next Best Action</span>
          </span>
          <span className="text-[10px] text-gray-500">Auto-Prioritized</span>
        </div>
        <div className="mt-1">
          <h4 className="text-sm font-bold text-white">All Caught Up!</h4>
          <p className="text-xs text-gray-400 mt-0.5">No urgent deliverables due in the next 48 hours. Enjoy the breather or review notes!</p>
        </div>
        <div className="mt-3 flex items-center space-x-2 text-xs text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Ahead of Semester Schedule</span>
        </div>
      </div>
    );
  }

  const isUrgent = bestAction.hoursRemaining <= 48;

  return (
      <div className={`glass-panel rounded-xl p-4 border min-w-0 flex flex-col justify-between relative overflow-hidden transition-all h-full min-h-[140px] ${
      isUrgent ? "border-amber-500/50 bg-gradient-to-br from-amber-950/20 via-surface to-surface-raised shadow-lg shadow-amber-950/20" : "border-border bg-surface"
    }`}>
      {/* Background Glow */}
      <div className="absolute top-0 right-0 w-28 h-28 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
      <button
        type="button"
        aria-label={`View assignment summary: ${bestAction.assignmentName}`}
        aria-haspopup="dialog"
        onClick={() => onSelectAssignment(bestAction!.assignmentId)}
        className="absolute inset-0 z-10 rounded-xl cursor-pointer hover:bg-white/[0.02] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-400"
      />

      {/* Header */}
      <div className="flex items-center justify-between text-gray-400 mb-1.5">
        <div className="flex items-center space-x-1.5">
          <Flame className="w-4 h-4 text-amber-400 animate-bounce" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
            Top Study Priority
          </span>
        </div>
        <span className="text-[10px] text-gray-400 bg-surface-raised px-2 py-0.5 rounded border border-border">
          {bestAction.categoryWeight.toFixed(1)}% {bestAction.categoryWeightBasis === "group" ? "group weight" : "group point share"}
        </span>
      </div>

      {/* Content */}
      <div className="my-1 min-w-0">
        <div className="flex items-center space-x-1.5 mb-1">
          <span
            className="text-[10px] font-bold px-1.5 py-0.2 rounded border max-w-[9rem] truncate inline-block align-bottom"
            style={{
              color: bestAction.courseColor,
              borderColor: `${bestAction.courseColor}33`,
              backgroundColor: `${bestAction.courseColor}15`,
            }}
          >
            {courseCodeLabel(bestAction.courseCode)}
          </span>
          <span className="text-[11px] font-semibold text-gray-400 truncate">
            {courseTitleLabel(bestAction.courseName, bestAction.courseCode)}
          </span>
        </div>
        <h4 className="text-sm font-black text-white truncate group-hover:text-amber-300 transition-colors">
          {bestAction.assignmentName}
        </h4>
        <div className="flex items-center space-x-2 text-xs text-gray-300 mt-1">
          <span className={`font-semibold ${isUrgent ? "text-amber-400" : "text-gray-300"}`}>
            ⏰ {bestAction.hoursRemaining < 0 ? `Overdue by ${Math.abs(bestAction.hoursRemaining)} hrs` : bestAction.hoursRemaining <= 24 ? `Due in ${bestAction.hoursRemaining} hrs` : `Due in ${bestAction.daysRemaining} days`}
          </span>
          <span className="text-gray-500">•</span>
          <span className="text-gray-400">Est. 50m focus</span>
        </div>
      </div>

      {/* Action CTA */}
      <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between">
        <span className="text-[11px] text-gray-400">High exam/homework weight</span>
        <button
          type="button"
          onClick={() => onStartFocus(bestAction!.assignmentName, bestAction!.courseCode, bestAction!.courseId, 50, bestAction!.assignmentId)}
          className="relative z-20 flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold shadow-md shadow-amber-950 transition-transform active:scale-95 cursor-pointer"
        >
          <Play className="w-3 h-3 fill-black" />
          <span>Start Focus (50m)</span>
        </button>
      </div>
    </div>
  );
};
