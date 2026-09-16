"use client";

import { courseTitleLabel, courseCodeLabel, dueDateLabel } from "@/lib/course-display";

import React from "react";
import { Sliders, Calendar, ArrowRight, CheckCircle2, User, ChevronRight } from "lucide-react";
import { CourseGradeResult } from "@/lib/grades";

export interface CourseData {
  id: string;
  canvas_url?: string | null;
  code: string;
  name: string;
  instructor?: string;
  term: string;
  color: string;
  target_grade: number;
  apply_assignment_group_weights?: boolean | null;
  canvas_grade_status?: string | null;
  canvas_current_grade?: string | null;
  grades: CourseGradeResult;
  categories: {
    id: string;
    name: string;
    weight: number;
    assignments?: {
      id: string;
      name: string;
      points_possible: number;
    points_possible_known?: boolean | number;
      score_received: number | null;
      simulated_score?: number | null;
      is_graded: boolean | number;
      is_submitted?: boolean | number;
    is_completed_locally?: boolean | number;
      is_excused?: boolean;
      omit_from_final_grade?: boolean;
    }[];
  }[];
  upcomingAssignments: {
    id: string;
    name: string;
    due_at: string;
    points_possible: number;
    points_possible_known?: boolean | number;
    assignment_type: string;
  }[];
  assignments?: {
    id: string;
    name: string;
    canvas_url?: string | null;
    description?: string | null;
    due_at: string | null;
    points_possible: number;
    points_possible_known?: boolean | number;
    score_received: number | null;
    is_graded: boolean | number;
    is_submitted?: boolean | number;
    is_completed_locally?: boolean | number;
    is_excused?: boolean | number;
    omit_from_final_grade?: boolean | number;
    assignment_type: string;
  }[];
  requiredForA: {
    requiredAveragePercent: number | null;
    isAchievable: boolean;
  };
}

interface CourseCardProps {
  course: CourseData;
  onOpenDetails: (course: CourseData) => void;
}

export const CourseCard: React.FC<CourseCardProps> = ({ course, onOpenDetails }) => {
  const { grades, requiredForA, upcomingAssignments } = course;
  const gradePct = grades.currentGradePercent;
  const letter = grades.currentLetterGrade;

  // Grade color theme
  let gradeBadgeColor = "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
  if (letter.startsWith("B")) gradeBadgeColor = "text-blue-400 bg-blue-500/10 border-blue-500/20";
  if (letter.startsWith("C")) gradeBadgeColor = "text-amber-400 bg-amber-500/10 border-amber-500/20";
  if (["U", "D", "F"].includes(letter[0])) gradeBadgeColor = "text-rose-400 bg-rose-500/10 border-rose-500/20";

  const nextUpcoming = upcomingAssignments[0];
  let daysUntil: number | null = null;
  if (nextUpcoming?.due_at) {
    const diff = new Date(nextUpcoming.due_at).getTime() - Date.now();
    daysUntil = Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  return (
    <div
      onClick={() => onOpenDetails(course)}
      className="glass-panel min-w-0 rounded-xl p-5 border border-border hover:border-gray-600 transition-all cursor-pointer group flex flex-col justify-between relative overflow-hidden"
    >
      {/* Top Accent bar */}
      <div
        className="absolute top-0 left-0 right-0 h-1"
        style={{ backgroundColor: course.color }}
      />

      {/* Header: Course Code & Instructor */}
      <div>
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center space-x-2">
              <span
                className="max-w-full truncate text-xs font-bold px-2 py-0.5 rounded border"
                style={{
                  color: course.color,
                  borderColor: `${course.color}33`,
                  backgroundColor: `${course.color}15`,
                }}
              >
                {courseCodeLabel(course.code)}
              </span>
              <span className="truncate text-[11px] text-gray-400">{course.term}</span>
            </div>
            <h3 className="text-sm font-bold text-white mt-1.5 line-clamp-1 group-hover:text-emerald-300 transition-colors">
              {courseTitleLabel(course.name, course.code)}
            </h3>
            {course.instructor && (
              <p className="text-[11px] text-gray-400 flex items-center space-x-1 mt-0.5">
                <User className="w-3 h-3 text-gray-500" />
                <span>{course.instructor}</span>
              </p>
            )}
          </div>

          {/* Current Grade Badge */}
          <div className="shrink-0 text-right">
            <div className="flex items-baseline space-x-1 justify-end">
              <span className="text-2xl font-black text-white">
                {gradePct !== null ? `${gradePct}%` : "—"}
              </span>
              {letter !== "N/A" && <span className={`text-xs font-extrabold px-1.5 py-0.5 rounded border ${gradeBadgeColor}`}>
                {letter}
              </span>}
            </div>
            <span className="block text-[10px] text-gray-400">
              {grades.gradeSource === "canvas" ? "Current Canvas grade" : grades.gradeSource === "estimate" ? "Estimated from graded work" : grades.gradeStatus === "hidden" ? "Grade hidden in Canvas" : "Grade unavailable"}
            </span>
          </div>
        </div>

        {/* Category Weights Breakdown Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] text-gray-400 mb-1.5">
            <span>Grading Breakdown</span>
            <span>{grades.currentGradePercent !== null ? `${Math.round(grades.gradedWeightSum * 10) / 10}% ${grades.gradingMode === "points" ? "of points graded" : "group weight has grades"}` : "No graded result"}</span>
          </div>
          <div className="w-full bg-surface-raised h-2 rounded-full overflow-hidden flex border border-border/50">
            {grades.gradingMode === "weighted" && course.categories.map((cat, idx) => {
              const bgColors = ["#10B981", "#8B5CF6", "#3B82F6", "#F59E0B", "#EC4899"];
              const color = bgColors[idx % bgColors.length];
              return (
                <div
                  key={cat.id}
                  style={{ width: `${cat.weight}%`, backgroundColor: color }}
                  title={`${cat.name}: ${cat.weight}%`}
                  className="h-full border-r border-background/50 last:border-0 opacity-85 hover:opacity-100 transition-opacity"
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {course.categories.map((cat) => (
              <span key={cat.id} className="text-[10px] text-gray-400 bg-surface-raised px-1.5 py-0.5 rounded border border-border/60">
                {grades.gradingMode === "weighted" ? `${cat.name} (${cat.weight}%)` : cat.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Footer: Next deadline & Action CTA */}
      <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
        {nextUpcoming ? (
          <div className="text-[11px] text-gray-300 flex items-center space-x-1.5 truncate mr-2">
            <Calendar className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span className="truncate">
              {nextUpcoming.name}
            </span>
            <span className={`font-semibold flex-shrink-0 ${daysUntil !== null && daysUntil <= 2 ? "text-amber-400" : "text-gray-400"}`}>
              ({dueDateLabel(nextUpcoming.due_at)})
            </span>
          </div>
        ) : (
          <div className="text-[11px] text-gray-400 flex items-center space-x-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>No pending deliverables</span>
          </div>
        )}

        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetails(course);
          }}
          className="flex items-center space-x-1 text-xs font-semibold text-emerald-400 group-hover:text-emerald-300 transition-colors flex-shrink-0"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>What-If Sim</span>
          <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    </div>
  );
};
