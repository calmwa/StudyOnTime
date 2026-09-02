"use client";

import React from "react";
import { GraduationCap, RefreshCw, Settings, Sparkles, ShieldCheck, School } from "lucide-react";

interface NavbarProps {
  appMode: "demo" | "live";
  lastSyncedAt: string | null;
  hasToken: boolean;
  universityName?: string;
  onToggleMode: (newMode: "demo" | "live") => void;
  onSyncCanvas: () => Promise<void>;
  onOpenSettings: () => void;
  onOpenOnboarding: () => void;
  isSyncing: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  appMode,
  lastSyncedAt,
  hasToken,
  universityName = "UNC Charlotte",
  onToggleMode,
  onSyncCanvas,
  onOpenSettings,
  onOpenOnboarding,
  isSyncing,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Left: Branding & University Badge */}
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center shadow-glow-green">
            <GraduationCap className="w-6 h-6 text-black font-bold" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-lg tracking-tight text-white">Academic Copilot</span>
              <button
                onClick={onOpenOnboarding}
                className="flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
                title="Click to change university or reconnect Canvas"
              >
                <School className="w-2.5 h-2.5" />
                <span>{universityName}</span>
              </button>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20 flex items-center space-x-1">
                <Sparkles className="w-2.5 h-2.5 text-purple-400" />
                <span>PRO</span>
              </span>
            </div>
            <p className="text-xs text-gray-400">Next-Gen LMS & AI Study Command Center</p>
          </div>
        </div>

        {/* Right: Controls, Mode switch, Canvas Sync, Settings */}
        <div className="flex items-center space-x-3">
          {/* Quick Connect University Wizard Button */}
          {!hasToken && (
            <button
              onClick={onOpenOnboarding}
              className="hidden sm:flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-xs font-bold text-white shadow-md shadow-emerald-950 transition-all"
            >
              <School className="w-3.5 h-3.5" />
              <span>Connect School</span>
            </button>
          )}

          {/* Mode switch */}
          <div className="flex items-center bg-surface-raised p-1 rounded-lg border border-border">
            <button
              onClick={() => onToggleMode("demo")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                appMode === "demo"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-sm"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              Demo Mode
            </button>
            <button
              onClick={() => {
                if (!hasToken) {
                  onOpenOnboarding();
                } else {
                  onToggleMode("live");
                }
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center space-x-1 ${
                appMode === "live"
                  ? "bg-blue-500/20 text-blue-300 border border-blue-500/30 shadow-sm"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              <span>Live Canvas</span>
              {hasToken && <ShieldCheck className="w-3 h-3 text-blue-400" />}
            </button>
          </div>

          {/* Sync Button */}
          {appMode === "live" && (
            <button
              onClick={onSyncCanvas}
              disabled={isSyncing}
              className="flex items-center space-x-2 px-3.5 py-1.5 rounded-lg bg-surface-raised hover:bg-surface-hover border border-border text-xs font-medium text-gray-200 transition-colors disabled:opacity-50"
              title={lastSyncedAt ? `Last synced: ${new Date(lastSyncedAt).toLocaleTimeString()}` : "Sync with University Canvas"}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${isSyncing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">{isSyncing ? "Syncing..." : "Sync Canvas"}</span>
            </button>
          )}

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-lg bg-surface-raised hover:bg-surface-hover border border-border text-gray-300 hover:text-white transition-colors relative"
            title="Configure Canvas API Token & Settings"
          >
            <Settings className="w-4 h-4" />
            {!hasToken && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full animate-pulse" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
