"use client";

import React, { useEffect, useRef } from "react";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { GraduationCap, RefreshCw, Settings, ShieldCheck, School } from "lucide-react";
import { NotificationCenter } from "@/components/NotificationCenter";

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

function AccountControls() {
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="redirect">
          <button type="button" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20">
            Sign in
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in"><UserButton /></Show>
    </>
  );
}

export const Navbar: React.FC<NavbarProps> = ({
  appMode,
  lastSyncedAt,
  hasToken,
  universityName = "Your university",
  onToggleMode,
  onSyncCanvas,
  onOpenSettings,
  onOpenOnboarding,
  isSyncing,
}) => {
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty("--app-header-height", `${header.getBoundingClientRect().height}px`);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--app-header-height");
    };
  }, []);

  return (
    <header ref={headerRef} data-app-header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-400 shadow-glow-green">
            <GraduationCap className="h-6 w-6 text-black" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-white sm:text-lg">Canvas CoursePilot</span>
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="mt-0.5 flex max-w-[220px] items-center gap-1.5 text-xs text-gray-400 transition-colors hover:text-emerald-300"
              title="Change university or reconnect Canvas"
            >
              <School className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{universityName}</span>
            </button>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end sm:gap-3">
          <div role="group" aria-label="Data mode" className="flex items-center rounded-lg border border-border bg-surface-raised p-1">
            {!hasToken && <button
              type="button"
              aria-pressed={appMode === "demo"}
              onClick={() => onToggleMode("demo")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${appMode === "demo" ? "bg-emerald-500/20 text-emerald-300" : "text-gray-400 hover:text-gray-200"}`}
            >
              Demo Mode
            </button>}
            <button
              type="button"
              aria-pressed={appMode === "live"}
              onClick={() => hasToken ? onToggleMode("live") : onOpenOnboarding()}
              className={`flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${appMode === "live" ? "bg-blue-500/20 text-blue-300" : "text-gray-400 hover:text-gray-200"}`}
            >
              Live Canvas
              {hasToken && <ShieldCheck className="h-3 w-3 text-blue-400" aria-hidden="true" />}
            </button>
          </div>

          {!hasToken && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="hidden items-center gap-1.5 rounded-lg bg-emerald-600/90 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 md:flex"
            >
              <School className="h-3.5 w-3.5" aria-hidden="true" />
              Connect school
            </button>
          )}

          {appMode === "live" && (
            <button
              type="button"
              onClick={onSyncCanvas}
              disabled={isSyncing}
              aria-label={isSyncing ? "Syncing Canvas" : "Sync Canvas"}
              className="flex items-center gap-2 rounded-lg border border-border bg-surface-raised p-2 text-xs font-medium text-gray-200 transition-colors hover:bg-surface-hover disabled:opacity-50 sm:px-3.5"
              title={lastSyncedAt ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}` : "Sync with your university's Canvas"}
            >
              <RefreshCw className={`h-4 w-4 text-blue-400 ${isSyncing ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              <span className="hidden sm:inline">{isSyncing ? "Syncing…" : "Sync Canvas"}</span>
            </button>
          )}

          <NotificationCenter refreshKey={lastSyncedAt} />

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="relative ml-auto rounded-lg border border-border bg-surface-raised p-2 text-gray-300 transition-colors hover:bg-surface-hover hover:text-white sm:ml-0"
            title="Canvas connection and settings"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            {!hasToken && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />}
          </button>
          {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? <AccountControls /> : null}
        </div>
      </div>
    </header>
  );
};
