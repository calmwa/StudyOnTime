"use client";

import { courseCodeLabel, dueDateLabel } from "@/lib/course-display";

import React from "react";
import { Calendar, Clock, AlertCircle, CheckCircle, FileText, Code, GraduationCap } from "lucide-react";

interface AssignmentItem {
  id: string;
  course_id: string;
  course_code: string;
  course_color: string;
  name: string;
  due_at: string;
  points_possible: number;
  assignment_type: string;
  difficulty_rating: number;
}

interface UpcomingTimelineProps {
  assignments: AssignmentItem[];
}

export const UpcomingTimeline: React.FC<UpcomingTimelineProps> = ({ assignments }) => {
  const now = Date.now();
  const fourteenDaysFromNow = now + 14 * 24 * 60 * 60 * 1000;
  const sorted = assignments
    .filter((assignment) => {
      const dueAt = new Date(assignment.due_at).getTime();
      return Number.isFinite(dueAt) && dueAt >= now && dueAt <= fourteenDaysFromNow;
    })
    .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "exam":
        return <GraduationCap className="w-3.5 h-3.5 text-rose-400" />;
      case "project":
        return <Code className="w-3.5 h-3.5 text-purple-400" />;
      case "reading":
        return <FileText className="w-3.5 h-3.5 text-blue-400" />;
      default:
        return <Calendar className="w-3.5 h-3.5 text-emerald-400" />;
    }
  };

  return (
    <div className="glass-panel rounded-xl p-5 border border-border flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Clock className="w-5 h-5 text-blue-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">Upcoming Timeline</h2>
        </div>
        <span className="text-xs text-gray-400 font-medium">Next 14 Days</span>
      </div>

      <div className="space-y-3 overflow-y-auto max-h-[480px] pr-1">
        {sorted.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-500 border border-dashed border-border rounded-lg">
            No upcoming assignments due in the next 14 days.
          </div>
        ) : (
          sorted.map((item) => {
            const dueDate = new Date(item.due_at);
            const diffHours = (dueDate.getTime() - Date.now()) / (1000 * 60 * 60);
            const daysRemaining = Math.ceil(diffHours / 24);

            let urgencyColor = "text-gray-400 bg-surface-raised border-border";
            let urgencyText = `In ${daysRemaining} days`;

            if (diffHours <= 0) {
              urgencyColor = "text-rose-400 bg-rose-500/10 border-rose-500/30 font-bold";
              urgencyText = "Due Today";
            } else if (diffHours <= 24) {
              urgencyColor = "text-rose-400 bg-rose-500/10 border-rose-500/30 font-bold";
              urgencyText = "Due Tomorrow";
            } else if (diffHours <= 48) {
              urgencyColor = "text-amber-400 bg-amber-500/10 border-amber-500/30";
              urgencyText = "In 2 days";
            }

            return (
              <div
                key={item.id}
                className="p-3 bg-surface-raised hover:bg-surface-hover rounded-lg border border-border transition-all flex items-start justify-between space-x-3 group"
              >
                <div className="flex items-start space-x-2.5 min-w-0">
                  <div className="p-1.5 rounded-md bg-background border border-border/80 mt-0.5">
                    {getTypeIcon(item.assignment_type)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center space-x-1.5">
                      <span
                        title={item.course_code}
                        className="min-w-0 max-w-full truncate text-[10px] font-bold px-1.5 py-0.2 rounded border"
                        style={{
                          color: item.course_color,
                          borderColor: `${item.course_color}33`,
                          backgroundColor: `${item.course_color}15`,
                        }}
                      >
                        {courseCodeLabel(item.course_code)}
                      </span>
                      <span className="text-[10px] uppercase font-semibold text-gray-400">
                        {item.assignment_type}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-gray-100 group-hover:text-emerald-300 transition-colors mt-0.5 truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      {dueDate.toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end flex-shrink-0">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${urgencyColor}`}>
                    {dueDateLabel(item.due_at)}
                  </span>
                  <span className="text-[10px] text-gray-500 mt-1">
                    {item.points_possible} pts
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
