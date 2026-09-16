"use client";
import { compareAssignmentDeadlines } from "@/lib/assignment-order";

import { CoursePolicies } from "@/components/CoursePolicies";

import { courseTitleLabel, courseCodeLabel } from "@/lib/course-display";

import { assignmentStatus, assignmentPointsLabel } from "@/lib/assignment-overview";

import React, { useState, useEffect } from "react";
import { X, Sliders, RotateCcw, Target, Sparkles, CheckCircle2, AlertCircle, Award, ChevronDown } from "lucide-react";
import { CourseData } from "./CourseCard";
import { calculateCourseGrades } from "@/lib/grades";

interface CourseDetailModalProps {
  course: CourseData | null;
  onClose: () => void;
  onUpdateSimulatedScore: (assignmentId: string, simulatedScore: number | null) => Promise<void>;
  onResetSimulations: (courseId: string) => Promise<void>;
}

function gradedPercentageColor(percentage: number): string {
  if (percentage <= 0) return "bg-red-950/80 text-red-300 border-red-900/70";
  if (percentage < 60) return "bg-rose-500/10 text-rose-400 border-rose-500/20";
  if (percentage < 70) return "bg-orange-500/10 text-orange-400 border-orange-500/20";
  if (percentage < 80) return "bg-amber-500/10 text-amber-400 border-amber-500/20";
  if (percentage < 90) return "bg-lime-500/10 text-lime-400 border-lime-500/20";
  return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
}

export const CourseDetailModal: React.FC<CourseDetailModalProps> = ({
  course,
  onClose,
  onUpdateSimulatedScore,
  onResetSimulations,
}) => {
  // Local state for interactive simulated slider values
  const [simScores, setSimScores] = useState<Record<string, number>>({});
  const [isUpdating, setIsUpdating] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSimulatorExpanded, setIsSimulatorExpanded] = useState(false);

  // Initialize sliders with existing simulated score or default 85%
  useEffect(() => {
    if (course) {
      const initial: Record<string, number> = {};
      course.categories.forEach((cat: any) => {
        cat.assignments?.forEach((a: any) => {
          if (!a.is_graded && !a.is_excused && !a.omit_from_final_grade && a.points_possible > 0) {
            initial[a.id] = a.simulated_score !== null && a.simulated_score !== undefined
              ? a.simulated_score
              : Math.round(a.points_possible * 0.85); // default 85%
          }
        });
      });
      setSimScores(initial);
      setSaveError(null);
    }
  }, [course]);

  if (!course) return null;
  const now = Date.now();

  const liveGrades = calculateCourseGrades(course.categories.map((category) => ({
    ...category,
    assignments: (category.assignments || []).map((assignment) => ({
      ...assignment,
      is_graded: Boolean(assignment.is_graded),
      is_submitted: Boolean(assignment.is_submitted),
      simulated_score: !assignment.is_graded && simScores[assignment.id] !== undefined ? simScores[assignment.id] : assignment.simulated_score,
    })),
  })), undefined, { weighted: course.apply_assignment_group_weights ?? undefined });

  const handleSliderChange = (assignmentId: string, value: number) => {
    setSimScores((prev) => ({ ...prev, [assignmentId]: value }));
  };

  const handleSliderCommit = async (assignmentId: string, value: number) => {
    setIsUpdating(true);
    setSaveError(null);
    try {
      await onUpdateSimulatedScore(assignmentId, value);
    } catch {
      setSaveError("Could not save that simulated score. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleReset = async () => {
    setIsUpdating(true);
    setSaveError(null);
    try {
      await onResetSimulations(course.id);
      const resetValues: Record<string, number> = {};
      course.categories.forEach((cat) => cat.assignments?.forEach((a) => {
        if (!a.is_graded && !a.is_excused && !a.omit_from_final_grade && a.points_possible > 0) resetValues[a.id] = Math.round(a.points_possible * 0.85);
      }));
      setSimScores(resetValues);
    } catch {
      setSaveError("Could not reset the simulation. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-surface border border-border rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-6 border-b border-border bg-surface-raised flex items-start justify-between">
          <div className="flex min-w-0 items-start space-x-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-white shadow-md text-lg"
              style={{ backgroundColor: course.color }}
            >
              {course.code.split(" ")[1] || course.code.slice(0, 4)}
            </div>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center space-x-2">
                <span className="max-w-full truncate text-xs font-bold px-2 py-0.5 rounded bg-surface border border-border text-gray-200">
                  {courseCodeLabel(course.code)}
                </span>
                <span className="truncate text-xs text-gray-400">{course.term}</span>
              </div>
              <h2 className="break-words text-lg font-extrabold text-white mt-0.5">{courseTitleLabel(course.name, course.code)}</h2>
              {course.instructor && <p className="text-xs text-gray-400">Instructor: {course.instructor}</p>}
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close course details"
            className="shrink-0 p-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {course.canvas_url && <a href={course.canvas_url} target="_blank" rel="noreferrer" className="text-sm text-blue-300 underline">Open course in Canvas</a>}
          <CoursePolicies courseId={course.id} />
          {/* Top Grade Projections Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Current Standing */}
            <div className="p-4 rounded-xl bg-surface-raised border border-border flex flex-col justify-between">
              <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">Current Standing</span>
              <div className="flex items-baseline space-x-2 mt-1">
                <span className="text-3xl font-black text-white">
                  {course.grades.currentGradePercent !== null ? `${course.grades.currentGradePercent}%` : "—"}
                </span>
                {course.grades.currentLetterGrade !== "N/A" && <span className="text-sm font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  {course.grades.currentLetterGrade}
                </span>}
              </div>
              <span className="text-[11px] text-gray-500 mt-2">
                {course.grades.gradeSource === "canvas" ? "Current grade reported by Canvas" : course.grades.gradeSource === "estimate" ? "Estimated from graded coursework" : course.grades.gradeStatus === "hidden" ? "Current grade is hidden in Canvas" : "Current grade is unavailable"}
              </span>
            </div>

            {/* Simulated Projected Final Grade */}
            <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between text-emerald-400">
                <span className="text-xs font-semibold uppercase tracking-wider flex items-center space-x-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Estimated What-If Grade</span>
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                  Grade: {liveGrades.projectedLetterGrade}
                </span>
              </div>
              <div className="flex items-baseline space-x-2 mt-1">
                <span className="text-3xl font-black text-emerald-300">{liveGrades.projectedGradePercent !== null ? `${liveGrades.projectedGradePercent}%` : "—"}</span>
                <span className="text-xs text-gray-400">based on available assignments</span>
              </div>
              <span className="text-[11px] text-emerald-400/80 mt-2">
                {liveGrades.projectedGradePercent !== null && liveGrades.projectedGradePercent >= 90 ? "✨ On track for an A!" : liveGrades.projectedGradePercent !== null ? "Adjust sliders below to simulate target" : "No graded or simulated points available"}
              </span>
            </div>

            {/* Target Grade Requirement */}
            <div className="p-4 rounded-xl bg-surface-raised border border-border flex flex-col justify-between">
              <span className="text-xs text-gray-400 font-medium uppercase tracking-wider flex items-center space-x-1">
                <Target className="w-3.5 h-3.5 text-purple-400" />
                <span>Target: A (90.0%)</span>
              </span>
              <div className="mt-1">
                {course.requiredForA.requiredAveragePercent !== null ? (
                  <div>
                    <span className="text-2xl font-black text-white">
                      {course.requiredForA.requiredAveragePercent}%
                    </span>
                    <span className="text-xs text-gray-400 ml-1.5">avg needed on remaining</span>
                  </div>
                ) : (
                  <span className="text-sm font-semibold text-gray-300">{course.requiredForA.isAchievable ? "Target met for available work" : "Not enough remaining graded work to calculate"}</span>
                )}
              </div>
              <span className="text-[11px] text-gray-500 mt-2">
                {course.requiredForA.requiredAveragePercent === null ? "Estimate uses the assignments currently available in Canvas." : course.requiredForA.isAchievable ? "Target is achievable" : "Target exceeds the available remaining points"}
              </span>
            </div>
          </div>

          {/* Interactive What-If Simulator Section */}
          <div className="p-5 rounded-xl bg-surface-raised/70 border border-border space-y-4">
            {saveError && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{saveError}</div>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="min-w-0 flex-1">
                <button
                  type="button"
                  aria-expanded={isSimulatorExpanded}
                  aria-controls="what-if-simulator-content"
                  onClick={() => setIsSimulatorExpanded((expanded) => !expanded)}
                  className="flex w-full items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Sliders aria-hidden="true" className="w-5 h-5 shrink-0 text-emerald-400" />
                  <span className="flex-1">
                    <span className="block text-sm font-bold text-white">&quot;What-If&quot; Grade Simulator</span>
                    <span className="block text-xs font-normal text-gray-400">{isSimulatorExpanded ? "Drag sliders on upcoming assignments to simulate your final grade" : "Expand to adjust your simulated grades"}</span>
                  </span>
                  <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${isSimulatorExpanded ? "rotate-180" : ""}`} />
                </button>
              </h3>
              {isSimulatorExpanded && (
              <button
                type="button"
                onClick={handleReset}
                disabled={isUpdating}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs font-medium text-gray-300 hover:text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Simulation</span>
              </button>
              )}
            </div>

            {/* Sliders for uncompleted assignments */}
            <div id="what-if-simulator-content" hidden={!isSimulatorExpanded} className="space-y-4 pt-2">
              {course.categories.map((cat: any) => {
                const uncompleted = cat.assignments?.filter((a: any) => !a.is_graded && !a.is_excused && !a.omit_from_final_grade && a.points_possible > 0) || [];
                uncompleted.sort((a: any, b: any) => compareAssignmentDeadlines(a, b, now));
                if (uncompleted.length === 0) return null;

                return (
                  <div key={cat.id} className="space-y-2">
                    <div className="text-xs font-semibold text-gray-300 flex items-center justify-between border-b border-border/50 pb-1">
                      <span>{course.grades.gradingMode === "weighted" ? `${cat.name} (${cat.weight}% of Course)` : cat.name}</span>
                      <span className="text-[10px] text-gray-500">{uncompleted.length} pending</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 pt-1">
                      {uncompleted.map((asg: any) => {
                        const currentVal = simScores[asg.id] !== undefined ? simScores[asg.id] : Math.round(asg.points_possible * 0.85);
                        const pct = Math.round((currentVal / asg.points_possible) * 100);

                        return (
                          <div
                            key={asg.id}
                            className="p-3 bg-surface rounded-lg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-semibold text-gray-200 block truncate">{asg.name}</span>
                              <span className="text-[11px] text-gray-500">Max: {asg.points_possible} pts</span>
                            </div>

                            {/* Slider */}
                            <div className="flex items-center space-x-3 w-full sm:w-64">
                              <input
                                type="range"
                                aria-label={`Simulated score for ${asg.name}`}
                                disabled={isUpdating}
                                min="0"
                                max={asg.points_possible}
                                step="1"
                                value={currentVal}
                                onChange={(e) => handleSliderChange(asg.id, Number(e.target.value))}
                                onMouseUp={(e) => handleSliderCommit(asg.id, Number((e.target as HTMLInputElement).value))}
                                onTouchEnd={(e) => handleSliderCommit(asg.id, Number((e.target as HTMLInputElement).value))}
                                onKeyUp={(e) => {
                                  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(e.key)) {
                                    void handleSliderCommit(asg.id, Number(e.currentTarget.value));
                                  }
                                }}
                                className="w-full accent-emerald-500 bg-surface-raised cursor-pointer"
                              />
                              <div className="w-20 text-right font-mono text-xs font-bold text-emerald-400">
                                {currentVal} <span className="text-gray-500 font-normal">({pct}%)</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Complete Course Gradebook Table */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">All Course Deliverables</h3>
            <div className="space-y-3">
              {course.categories.map((cat: any) => (
                <div key={cat.id} className="border border-border rounded-xl overflow-hidden bg-surface-raised">
                  <div className="p-3 bg-surface flex items-center justify-between border-b border-border">
                    <span className="text-xs font-bold text-white">{cat.name}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-surface-raised border border-border text-emerald-400">
                      {course.grades.gradingMode === "weighted" ? `${cat.weight}% of Grade` : "Points-based"}
                    </span>
                  </div>

                  <div className="divide-y divide-border/60">
                    {cat.assignments?.length === 0 ? (
                      <div className="p-3 text-xs text-gray-500">No assignments listed in this category.</div>
                    ) : (
                      [...(cat.assignments || [])].sort((a, b) => compareAssignmentDeadlines(a, b, now)).map((asg: any) => {
                        const isGraded = Boolean(asg.is_graded);
                        const pct = isGraded && Number.isFinite(asg.score_received) && asg.points_possible > 0
                          ? Math.round((asg.score_received / asg.points_possible) * 100)
                          : null;

                        return (
                          <div key={asg.id} className="p-3 flex items-center justify-between text-xs hover:bg-surface/50 transition-colors">
                            <div className="flex items-center space-x-2.5 min-w-0">
                              {isGraded ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                              ) : (
                                <div className="w-4 h-4 rounded-full border border-gray-600 flex-shrink-0" />
                              )}
                              <span className={`font-medium truncate ${isGraded ? "text-gray-200" : "text-gray-400"}`}>
                                {asg.name}
                                <span className="ml-2 text-xs text-gray-500">{asg.due_at ? new Date(asg.due_at).toLocaleString() : "No due date"}</span>
                                {assignmentStatus(asg) === "Overdue" && <span className="ml-2 text-rose-400">Overdue</span>}
                              </span>
                            </div>

                            <div className="flex items-center space-x-3 flex-shrink-0 font-mono">
                              {isGraded ? (
                                <div className="text-right">
                                  <span className="font-bold text-white">{asg.score_received}</span>
                                  <span className="text-gray-500"> / {asg.points_possible}</span>
                                  {pct !== null && (
                                    <span className={`ml-1.5 inline-block rounded border px-1.5 py-0.5 font-semibold ${gradedPercentageColor(pct)}`}>
                                      {pct}%
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-amber-400/90 font-sans px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                                  {asg.is_excused ? "Excused" : asg.is_submitted ? "Submitted — awaiting grade" : asg.omit_from_final_grade ? "Not counted toward grade" : `Pending (${assignmentPointsLabel(asg)})`}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
