"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Check, RefreshCw, X } from "lucide-react";
import { requestJSON } from "@/lib/client-api";

interface NotificationPreferences {
  assignmentsEnabled: boolean;
  leadMinutes: number;
  repeatMinutes: number;
  announcementsEnabled: boolean;
}

interface InboxNotification {
  id: string;
  kind: "assignment_due" | "announcement";
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  href: string;
}

interface NotificationResponse {
  preferences: NotificationPreferences;
  notifications: InboxNotification[];
  unreadCount: number;
  lastCheckedAt: string | null;
  processingError: string | null;
}

const defaults: NotificationPreferences = {
  assignmentsEnabled: false,
  leadMinutes: 120,
  repeatMinutes: 0,
  announcementsEnabled: false,
};

const fieldClass = "w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm text-white disabled:opacity-50";
const buttonClass = "rounded-lg border border-border px-3 py-2 text-xs font-medium text-gray-200 hover:bg-surface-hover disabled:opacity-50";

function displayTime(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : null;
}

export function NotificationCenter({ refreshKey }: { refreshKey?: string | null }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences>(defaults);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [markingRead, setMarkingRead] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dirtyRef = useRef(false);
  const inFlightRef = useRef(false);
  const lastProcessAttemptRef = useRef(0);
  const revisionRef = useRef(0);
  const mountedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (inFlightRef.current || document.visibilityState === "hidden") return;
    inFlightRef.current = true;
    const revision = revisionRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    let workerError: string | null = null;
    try {
      // Show the stored inbox immediately; remote Canvas checks must not block settings.
      const inbox = await requestJSON<NotificationResponse>("/api/notifications", { cache: "no-store", signal: controller.signal });
      if (mountedRef.current && revision === revisionRef.current) {
        setNotifications(inbox.notifications);
        setUnreadCount(inbox.unreadCount);
        setLastCheckedAt(inbox.lastCheckedAt);
        setProcessingError(inbox.processingError);
        if (!dirtyRef.current) setPreferences(inbox.preferences);
        setPreferencesLoaded(true);
        setLoadError(null);
      }
      // Focus, sync and opening the panel can refresh the inbox, but never
      // trigger background processing more than once per minute in this tab.
      if (Date.now() - lastProcessAttemptRef.current >= 60_000) {
        lastProcessAttemptRef.current = Date.now();
        try {
          await requestJSON("/api/notifications/process", { method: "POST", signal: controller.signal });
        } catch (error) {
          if (controller.signal.aborted) return;
          workerError = error instanceof Error ? error.message : "Could not check for new notifications.";
        }
      }
      const result = await requestJSON<NotificationResponse>("/api/notifications", { cache: "no-store", signal: controller.signal });
      if (!mountedRef.current || revision !== revisionRef.current) return;
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setLastCheckedAt(result.lastCheckedAt);
      setProcessingError(workerError || result.processingError);
      if (!dirtyRef.current) setPreferences(result.preferences);
      setPreferencesLoaded(true);
      setLoadError(null);
    } catch (error) {
      if (mountedRef.current && !controller.signal.aborted) {
        setLoadError(error instanceof Error ? error.message : "Could not load notifications.");
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      abortRef.current?.abort();
    };
  }, [refresh]);

  useEffect(() => { void refresh(); }, [refreshKey, refresh]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key !== "Tab") return;
      const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]',
      ) || []).filter(element => element.getClientRects().length > 0);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
    };
  }, [open]);

  function editPreferences(change: Partial<NotificationPreferences>) {
    dirtyRef.current = true;
    setSaved(false);
    setPreferences(current => ({ ...current, ...change }));
  }

  async function savePreferences(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    setSaveError(null);
    if (!Number.isInteger(preferences.leadMinutes) || preferences.leadMinutes < 5 || preferences.leadMinutes > 10080) {
      setSaveError("Choose a reminder time between 5 minutes and 7 days before the deadline.");
      return;
    }
    setSaving(true);
    revisionRef.current++;
    try {
      const result = await requestJSON<{ preferences: NotificationPreferences }>("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      if (!mountedRef.current) return;
      setPreferences(result.preferences);
      dirtyRef.current = false;
      setSaved(true);
      lastProcessAttemptRef.current = 0;
      void refresh();
    } catch (error) {
      if (mountedRef.current) setSaveError(error instanceof Error ? error.message : "Could not save notification preferences.");
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  }

  async function markRead(id?: string) {
    setMarkingRead(id || "all");
    setReadError(null);
    revisionRef.current++;
    try {
      await requestJSON("/api/notifications", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : { all: true }),
      });
      if (!mountedRef.current) return;
      const wasUnread = !id || notifications.some(item => item.id === id && !item.readAt);
      setNotifications(current => current.map(item => !id || item.id === id ? { ...item, readAt: item.readAt || new Date().toISOString() } : item));
      setUnreadCount(current => !id ? 0 : Math.max(0, current - (wasUnread ? 1 : 0)));
    } catch (error) {
      if (mountedRef.current) setReadError(error instanceof Error ? error.message : "Could not mark this notification as read.");
    } finally {
      if (mountedRef.current) setMarkingRead(null);
    }
  }

  return (
    <>
      <button ref={triggerRef} type="button" aria-label={unreadCount > 0 ? `Open notifications, ${unreadCount} unread` : "Open notifications"}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen(true); void refresh(); }}
        className="relative rounded-lg border border-border bg-surface-raised p-2 text-gray-300 transition-colors hover:bg-surface-hover hover:text-white">
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && <span aria-hidden="true" className="absolute -right-2 -top-2 min-w-4 rounded-full bg-emerald-500 px-1 text-center text-[10px] font-bold leading-4 text-black">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        {unreadCount === 0 && (loadError || processingError) && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400" />}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 sm:p-6" onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border p-4 sm:px-6">
              <div><h2 id={titleId} className="text-lg font-semibold text-white">Notifications</h2><p className="mt-1 text-xs text-gray-400">Your reminders and Canvas updates, in one inbox.</p></div>
              <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Close notifications" className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-surface-hover hover:text-white"><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <form onSubmit={savePreferences} className="min-w-0 space-y-4 rounded-xl border border-border bg-background/50 p-4">
                <h3 className="text-sm font-semibold text-white">Notification preferences</h3>
                <fieldset disabled={!preferencesLoaded || saving} className="min-w-0 space-y-4 disabled:opacity-60">
                  <label className="flex items-start justify-between gap-4 text-sm text-gray-200"><span>Unsubmitted assignments<span className="mt-1 block text-xs text-gray-400">Remind me about upcoming work that still needs a submission.</span></span><input role="switch" type="checkbox" checked={preferences.assignmentsEnabled} onChange={event => editPreferences({ assignmentsEnabled: event.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-emerald-500" /></label>
                  <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 text-xs text-gray-400">Minutes before the deadline<input type="number" min={5} max={10080} step={1} required value={Number.isNaN(preferences.leadMinutes) ? "" : preferences.leadMinutes} disabled={!preferences.assignmentsEnabled} onChange={event => editPreferences({ leadMinutes: event.target.valueAsNumber })} className={`${fieldClass} mt-1.5`} /><span className="mt-1.5 block">120 minutes = 2 hours. Up to 7 days.</span></label>
                    <label className="min-w-0 text-xs text-gray-400">Repeat while unsubmitted<select value={preferences.repeatMinutes} disabled={!preferences.assignmentsEnabled} onChange={event => editPreferences({ repeatMinutes: Number(event.target.value) })} className={`${fieldClass} mt-1.5`}><option value={0}>Once per assignment</option><option value={15}>Every 15 minutes</option><option value={30}>Every 30 minutes</option><option value={60}>Every hour</option><option value={180}>Every 3 hours</option><option value={360}>Every 6 hours</option><option value={1440}>Every day</option></select><span className="mt-1.5 block">Reminders stop when the deadline passes.</span></label>
                  </div>
                  <label className="flex items-start justify-between gap-4 border-t border-border pt-4 text-sm text-gray-200"><span>Announcements<span className="mt-1 block text-xs text-gray-400">One notification for each new course announcement.</span></span><input role="switch" type="checkbox" checked={preferences.announcementsEnabled} onChange={event => editPreferences({ announcementsEnabled: event.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-emerald-500" /></label>
                </fieldset>
                <p className="text-xs leading-relaxed text-gray-400">Delivered in this app. New reminders are checked while the app is open, using synced announcements and a fresh Canvas submission check for assignment reminders. Delivery while the app is closed is not configured yet.</p>
                {saveError && <p role="alert" className="text-sm text-red-300">{saveError}</p>}
                <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={!preferencesLoaded || saving} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">{saving ? "Saving…" : "Save preferences"}</button>{saved && <span role="status" className="text-xs text-emerald-300">Preferences saved</span>}</div>
              </form>

              <section aria-label="Notification inbox" className="mt-6 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-white">Inbox{unreadCount > 0 ? ` · ${unreadCount} unread` : ""}</h3><div className="flex flex-wrap items-center gap-2">{unreadCount > 0 && <button type="button" disabled={markingRead !== null} onClick={() => void markRead()} className={buttonClass}>Mark all read</button>}<button type="button" aria-label="Refresh notifications" disabled={loading} onClick={() => void refresh()} className={buttonClass}><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" /></button></div></div>
                {loadError && <div role="alert" className="mt-3 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{loadError}<button type="button" disabled={loading} onClick={() => void refresh()} className="ml-2 underline">Retry loading notifications</button></div>}
                {processingError && <p role="alert" className="mt-3 text-xs text-amber-300">New notifications could not be checked: {processingError} We will retry automatically while this tab is open.</p>}
                {readError && <p role="alert" className="mt-3 text-sm text-red-300">{readError}</p>}
                {!preferencesLoaded && loading && <p role="status" className="py-6 text-center text-sm text-gray-400">Loading notifications…</p>}
                {preferencesLoaded && notifications.length === 0 && <p className="py-6 text-center text-sm text-gray-400">No notifications yet. Enabled reminders appear when an assignment enters your reminder window or a new announcement is synced.</p>}
                <p className="mt-2 text-xs text-gray-500">Times use your local timezone. Showing the latest 100 notifications. Assignment reminders expire at the deadline; announcements remain for 30 days.</p>
                <ul className="mt-3 space-y-2">{notifications.map(item => <li key={item.id} className={`min-w-0 rounded-xl border p-3 ${item.readAt ? "border-border bg-background/30" : "border-emerald-500/20 bg-emerald-500/5"}`}>
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{item.kind === "assignment_due" ? "Assignment reminder" : "Announcement"}{!item.readAt && <span className="ml-2 text-emerald-300">Unread</span>}</p><p className="mt-1 break-words text-sm font-medium text-gray-100">{item.title}</p></div>{!item.readAt && <button type="button" aria-label={`Mark ${item.title} as read`} title="Mark as read" disabled={markingRead !== null} onClick={() => void markRead(item.id)} className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-surface-hover hover:text-emerald-300 disabled:opacity-50"><Check className="h-4 w-4" aria-hidden="true" /></button>}</div>
                  <p className="mt-2 whitespace-pre-line break-words text-xs leading-relaxed text-gray-400">{item.body.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, value => displayTime(value) || value)}</p><div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500"><time dateTime={item.createdAt}>{displayTime(item.createdAt) || "Time unavailable"}</time>{(item.href.startsWith("#") || (item.href.startsWith("/") && !item.href.startsWith("//"))) && <a href={item.href} onClick={() => setOpen(false)} className="text-emerald-300 underline-offset-2 hover:underline">View {item.kind === "assignment_due" ? "assignment" : "announcement"}</a>}</div>
                </li>)}</ul>
                {displayTime(lastCheckedAt) && <p className="mt-4 text-[11px] text-gray-500">Last checked: {displayTime(lastCheckedAt)}</p>}
              </section>
            </div>
          </div>
        </div>, document.body,
      )}
    </>
  );
}
