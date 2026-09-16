"use client";

import React, { useState } from "react";
import { X, Key, Globe, CheckCircle2, AlertTriangle, RefreshCw, ExternalLink, ShieldCheck, Eye, EyeOff, School } from "lucide-react";
import { UNIVERSITIES, searchUniversities, findUniversityByDomain } from "@/lib/universities";
import { requestJSON } from "@/lib/client-api";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  canvasDomain: string;
  hasToken: boolean;
  tokenPreview: string;
  onSaveToken: (token: string, domain: string) => Promise<void>;
  onTestConnection: (token: string, domain: string) => Promise<{ success: boolean; user?: any; error?: string }>;
  onSyncCourses: (selectedCourseIds?: number[]) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  canvasDomain,
  hasToken,
  tokenPreview,
  onSaveToken,
  onTestConnection,
  onSyncCourses,
}) => {
  const [token, setToken] = useState("");
  const [domain, setDomain] = useState(canvasDomain || "https://uncc.instructure.com");
  const [showToken, setShowToken] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [connectionStage, setConnectionStage] = useState("Verifying token…");
  const [isSyncing, setIsSyncing] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; user?: any; error?: string } | null>(null);
  const [availableCourses, setAvailableCourses] = useState<any[]>([]);
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);

  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [dataError, setDataError] = useState("");
  const deleteData = async () => {
    setDeleting(true);
    setDataError("");
    try {
      const response = await fetch("/api/account/data", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: deleteConfirmation }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Deletion failed");
      window.location.reload();
    } catch (error) { setDataError(error instanceof Error ? error.message : "Deletion failed"); }
    finally { setDeleting(false); }
  };

  if (!isOpen) return null;

  const activeUni = findUniversityByDomain(domain);

  const handleTest = async () => {
    setIsTesting(true);
    setConnectionStage("Verifying token…");
    setTestResult(null);
    setAvailableCourses([]);
    setSelectedCourseIds([]);
    try {
      const res = await onTestConnection(token, domain);
      if (!res.success) { setTestResult(res); return; }
      setConnectionStage("Token verified. Saving connection…");
      await onSaveToken(token, domain);
      setConnectionStage("Token verified and saved. Loading courses…");
      await fetchCoursesForSelection();
      setTestResult(res);
    } catch (error) {
      setTestResult({ success: false, error: error instanceof Error && error.name === "TimeoutError" ? "Token verified, but saving or loading courses took too long. Please retry; your token is still in the field." : error instanceof Error ? error.message : "Unable to save Canvas connection. Please try again." });
    } finally {
      setIsTesting(false);
    }
  };

  const fetchCoursesForSelection = async () => {
    setIsLoadingCourses(true);
    try {
      const data = await requestJSON<{ courses: any[]; selectedCourseIds?: number[] | null }>("/api/canvas/courses", { signal: AbortSignal.timeout(20_000) });
      if (!Array.isArray(data.courses)) throw new Error("Unable to load Canvas courses. Please try again.");
      setAvailableCourses(data.courses);
      setSelectedCourseIds(data.selectedCourseIds ?? data.courses.map((c: any) => c.id));
    } finally {
      setIsLoadingCourses(false);
    }
  };

  const toggleCourseSelection = (id: number) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id]
    );
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try { await onSyncCourses(selectedCourseIds); onClose(); }
    catch (error) { setTestResult({ success: false, error: error instanceof Error ? error.message : "Canvas sync failed. Please try again." }); }
    finally { setIsSyncing(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-surface border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-border bg-surface-raised flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
              <Key className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Canvas LMS & University Settings</h2>
              <p className="text-xs text-gray-400">{activeUni?.name || "Multi-University Integration"}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Instructions */}
          <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/20 text-xs text-gray-300 space-y-2">
            <div className="flex items-center space-x-1.5 font-semibold text-blue-300">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              <span>How to generate your Canvas API Token:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-gray-400 pl-1">
              <li>Log in to <a href={domain} target="_blank" rel="noreferrer" className="text-blue-400 underline inline-flex items-center">{domain.replace(/^https?:\/\//, "")} <ExternalLink className="w-2.5 h-2.5 ml-0.5" /></a></li>
              <li>Click <strong>Account</strong> (top left) → <strong>Settings</strong></li>
              <li>Scroll down to <strong>Approved Integrations</strong> and click <strong>+ New Access Token</strong></li>
              <li>Give it a purpose (e.g. &quot;Canvas CoursePilot&quot;) and paste the generated token below.</li>
            </ol>
            <p className="text-[11px] text-emerald-400 font-medium">Note: Your Canvas token is encrypted with AES-256-GCM at rest and never exposed in plaintext.</p>
          </div>

          {/* Form Fields */}
          <div className="space-y-4">
            {/* Quick University Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1.5">
                Select Your Institution
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                  <School className="w-4 h-4" />
                </div>
                <select
                  value={UNIVERSITIES.some(u => u.domain === domain) ? domain : "custom"}
                  onChange={(e) => {
                    if (e.target.value !== "custom") {
                      setDomain(e.target.value);
                    }
                  }}
                  className="w-full pl-9 pr-3 py-2 bg-surface-raised border border-border rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500 appearance-none cursor-pointer"
                >
                  {UNIVERSITIES.map((u) => (
                    <option key={u.id} value={u.domain} className="bg-surface text-white">
                      {u.shortName} ({u.state}) — {u.domain}
                    </option>
                  ))}
                  <option value="custom" className="bg-surface text-white">Custom Canvas Domain...</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1.5">
                Canvas Domain URL
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                  <Globe className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-surface-raised border border-border rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                  placeholder="https://uncc.instructure.com"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-300">
                  Canvas Personal Access Token
                </label>
                {hasToken && (
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Active: {tokenPreview}
                  </span>
                )}
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                  <Key className="w-4 h-4" />
                </div>
                <input
                  type={showToken ? "text" : "password"}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder={hasToken ? "Enter new token to replace existing" : "e.g. 19283~abcdef..."}
                  className="w-full pl-9 pr-10 py-2 bg-surface-raised border border-border rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-white"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Test Connection Button */}
            <div className="flex items-center space-x-3 pt-1">
              <button
                onClick={handleTest}
                disabled={isTesting || (!token && !hasToken)}
                className="px-4 py-2 bg-surface-raised hover:bg-surface-hover border border-border rounded-lg text-xs font-semibold text-white flex items-center space-x-2 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? "animate-spin" : ""}`} />
                <span>{isTesting ? (isLoadingCourses ? "Loading courses…" : "Connecting…") : "Test Connection"}</span>
              </button>

              {isTesting && <p role="status" className="text-xs text-emerald-400">{connectionStage}</p>}
              {testResult && (
                <div role={testResult.success ? "status" : "alert"} className={`text-xs flex items-center space-x-1.5 ${testResult.success ? "text-emerald-400" : "text-rose-400"}`}>
                  {testResult.success ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Connected as {testResult.user?.name || "Student"}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4" />
                      <span>{testResult.error || "Connection failed"}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Course Discovery & Selection */}
          {availableCourses.length > 0 && (
            <div className="p-4 rounded-xl bg-surface-raised border border-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-200">
                  Select Active Courses to Sync ({selectedCourseIds.length} of {availableCourses.length})
                </span>
                <button
                  onClick={() => {
                    if (selectedCourseIds.length === availableCourses.length) {
                      setSelectedCourseIds([]);
                    } else {
                      setSelectedCourseIds(availableCourses.map((c) => c.id));
                    }
                  }}
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  {selectedCourseIds.length === availableCourses.length ? "Deselect All" : "Select All"}
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {availableCourses.map((course) => {
                  const isSelected = selectedCourseIds.includes(course.id);
                  return (
                    <label
                      key={course.id}
                      className={`flex items-center space-x-3 p-2.5 rounded-lg border cursor-pointer transition-all ${
                        isSelected
                          ? "bg-surface border-emerald-500/40 text-white"
                          : "bg-surface/50 border-border/50 text-gray-400"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleCourseSelection(course.id)}
                        className="accent-emerald-500 rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold">{course.course_code || "Course"}</span>
                          <span className="text-[10px] text-gray-500">{course.term?.name}</span>
                        </div>
                        <p className="text-[11px] text-gray-300 truncate">{course.name}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-border space-y-2">
          <a href="/api/account/export" className="text-sm text-emerald-400">Export my data</a>
          <p className="text-xs text-gray-400">Delete your courses, tasks, documents, and saved Canvas token. Your login remains available.</p>
          <div className="flex gap-2">
            <input aria-label="Type DELETE to confirm" placeholder="Type DELETE to confirm" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} className="bg-surface-raised border border-border rounded px-2 text-sm" />
            <button disabled={deleting || deleteConfirmation !== "DELETE"} onClick={deleteData} className="text-sm text-rose-400 disabled:opacity-40">{deleting ? "Deleting…" : "Delete my data"}</button>
          </div>
          {dataError && <p role="alert" className="text-xs text-rose-400">{dataError}</p>}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-surface-raised flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs text-gray-400 hover:text-white"
          >
            Close
          </button>

          {availableCourses.length > 0 ? (
            <button
              onClick={handleSync}
              disabled={isSyncing || selectedCourseIds.length === 0}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-lg shadow-emerald-950 flex items-center space-x-2 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
              <span>{isSyncing ? "Syncing Courses..." : `Sync ${selectedCourseIds.length} Courses to App`}</span>
            </button>
          ) : (
            <button
              onClick={handleTest}
              disabled={isTesting || (!token && !hasToken)}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50"
            >
              Verify & Discover Courses
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
