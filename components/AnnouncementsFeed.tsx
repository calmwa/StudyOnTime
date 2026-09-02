"use client";

import React, { useState, useEffect } from "react";
import { Megaphone, Bell, CheckCircle2, ChevronDown, ChevronUp, User, ExternalLink } from "lucide-react";

export interface AnnouncementItem {
  id: string;
  course_id: string;
  course_code: string;
  course_name: string;
  course_color: string;
  title: string;
  message: string;
  posted_at: string;
  author_name: string;
  is_read: number;
}

interface AnnouncementsFeedProps {
  onRefresh?: () => void;
}

export const AnnouncementsFeed: React.FC<AnnouncementsFeedProps> = ({ onRefresh }) => {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const fetchAnnouncements = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/announcements");
      const data = await res.json();
      if (data.announcements) {
        setAnnouncements(data.announcements);
        // Expand first unread announcement by default
        const firstUnread = data.announcements.find((a: AnnouncementItem) => !a.is_read);
        if (firstUnread) setExpandedId(firstUnread.id);
      }
    } catch (e) {
      console.error("Failed to fetch announcements", e);
    }
    setIsLoading(false);
  };

  const handleMarkRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === id ? { ...a, is_read: 1 } : a))
    );
    await fetch("/api/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_read: true }),
    });
  };

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const coursesList = Array.from(new Set(announcements.map((a) => a.course_code)));

  const filtered = selectedCourseFilter === "all"
    ? announcements
    : announcements.filter((a) => a.course_code === selectedCourseFilter);

  const unreadCount = announcements.filter((a) => !a.is_read).length;

  return (
    <div className="glass-panel rounded-xl p-5 border border-border flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Megaphone className="w-5 h-5 text-purple-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Canvas Announcements & Professor Updates
          </h2>
          {unreadCount > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
              {unreadCount} New
            </span>
          )}
        </div>

        {/* Filter */}
        <div className="flex items-center space-x-2">
          <select
            value={selectedCourseFilter}
            onChange={(e) => setSelectedCourseFilter(e.target.value)}
            className="px-2.5 py-1 bg-surface-raised border border-border rounded-lg text-xs text-gray-300 focus:outline-none"
          >
            <option value="all">All Courses</option>
            {coursesList.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Announcements List */}
      <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="py-6 text-center text-xs text-gray-500 border border-dashed border-border rounded-lg">
            No recent announcements from professors.
          </div>
        ) : (
          filtered.map((item) => {
            const isExpanded = expandedId === item.id;
            const isRead = Boolean(item.is_read);
            const postedDate = new Date(item.posted_at);

            return (
              <div
                key={item.id}
                onClick={() => toggleExpand(item.id)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                  !isRead
                    ? "bg-purple-950/20 border-purple-500/30 shadow-sm shadow-purple-950/30"
                    : "bg-surface-raised hover:bg-surface-hover border-border"
                }`}
              >
                {/* Top Title Bar */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-2.5 min-w-0">
                    <div className="mt-0.5">
                      {!isRead ? (
                        <span className="w-2 h-2 rounded-full bg-purple-400 block animate-pulse" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-gray-600 block" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.2 rounded border"
                          style={{
                            color: item.course_color,
                            borderColor: `${item.course_color}33`,
                            backgroundColor: `${item.course_color}15`,
                          }}
                        >
                          {item.course_code}
                        </span>
                        <span className="text-[11px] text-gray-400 flex items-center space-x-1">
                          <User className="w-2.5 h-2.5 text-gray-500" />
                          <span>{item.author_name}</span>
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-white mt-1 group-hover:text-purple-300 transition-colors line-clamp-1">
                        {item.title}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 flex-shrink-0">
                    <span className="text-[10px] text-gray-400 font-mono">
                      {postedDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                    {!isRead && (
                      <button
                        onClick={(e) => handleMarkRead(item.id, e)}
                        className="p-1 text-gray-400 hover:text-emerald-400 transition-colors"
                        title="Mark as read"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-gray-400" /> : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />}
                  </div>
                </div>

                {/* Expanded Message Body */}
                {isExpanded && (
                  <div className="mt-3 pt-2.5 border-t border-border/60 text-xs text-gray-300 space-y-2 animate-in fade-in duration-150">
                    <p className="leading-relaxed whitespace-pre-wrap">{item.message}</p>
                    <div className="flex items-center justify-between text-[10px] text-gray-500 pt-1">
                      <span>Posted at {postedDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
                      <span className="text-purple-400">Synced from UNCC Canvas</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
