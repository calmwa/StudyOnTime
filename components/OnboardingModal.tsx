"use client";

import React, { useState, useMemo } from "react";
import {
  X,
  School,
  Key,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Eye,
  EyeOff,
  Search,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { UNIVERSITIES, University, searchUniversities, findUniversityByDomain } from "@/lib/universities";
import { requestJSON } from "@/lib/client-api";

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDomain?: string;
  onSaveToken: (token: string, domain: string) => Promise<void>;
  onTestConnection: (token: string, domain: string) => Promise<{ success: boolean; user?: any; error?: string }>;
  onSyncCourses: (selectedCourseIds?: number[]) => Promise<void>;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  initialDomain = "https://uncc.instructure.com",
  onSaveToken,
  onTestConnection,
  onSyncCourses,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUni, setSelectedUni] = useState<University | null>(() => {
    return findUniversityByDomain(initialDomain) || UNIVERSITIES[0];
  });
  const [customDomain, setCustomDomain] = useState(initialDomain);
  const [useCustomDomain, setUseCustomDomain] = useState(false);

  // Step 2 State
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [connectionStage, setConnectionStage] = useState("Verifying token…");
  const [testResult, setTestResult] = useState<{ success: boolean; user?: any; error?: string } | null>(null);

  // Step 3 State
  const [isSyncing, setIsSyncing] = useState(false);
  const [availableCourses, setAvailableCourses] = useState<any[]>([]);
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);

  const filteredUniversities = useMemo(() => {
    return searchUniversities(searchQuery);
  }, [searchQuery]);

  if (!isOpen) return null;

  const activeDomain = useCustomDomain ? customDomain : (selectedUni?.domain || "https://uncc.instructure.com");

  const handleSelectUniversity = (uni: University) => {
    setSelectedUni(uni);
    setCustomDomain(uni.domain);
    setUseCustomDomain(false);
  };

  const handleTestAndProceed = async () => {
    setIsTesting(true);
    setConnectionStage("Verifying token…");
    setTestResult(null);
    setAvailableCourses([]);
    setSelectedCourseIds([]);
    try {
      const res = await onTestConnection(token, activeDomain);
      if (!res.success) { setTestResult(res); return; }
      setConnectionStage("Token verified. Saving connection…");
      await onSaveToken(token, activeDomain);
      setConnectionStage("Token verified and saved. Loading courses…");
      setIsLoadingCourses(true);
      const cData = await requestJSON<{ courses: any[]; selectedCourseIds?: number[] | null }>("/api/canvas/courses", { signal: AbortSignal.timeout(20_000) });
      if (!Array.isArray(cData.courses)) throw new Error("Unable to load Canvas courses. Please try again.");
      setAvailableCourses(cData.courses);
      setSelectedCourseIds(cData.selectedCourseIds ?? cData.courses.map((c: any) => c.id));
      setTestResult(res);
      setStep(3);
    } catch (error) {
      setTestResult({ success: false, error: error instanceof Error && error.name === "TimeoutError" ? "Token verified, but saving or loading courses took too long. Please retry; your token is still in the field." : error instanceof Error ? error.message : "Unable to save Canvas connection. Please try again." });
    } finally {
      setIsTesting(false);
      setIsLoadingCourses(false);
    }
  };

  const toggleCourseSelection = (id: number) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id]
    );
  };

  const handleFinalSync = async () => {
    setIsSyncing(true);
    try { await onSyncCourses(selectedCourseIds); onClose(); }
    catch (error) { setTestResult({ success: false, error: error instanceof Error ? error.message : "Canvas sync failed. Please try again." }); }
    finally { setIsSyncing(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-surface border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-border bg-surface-raised flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-950">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Connect Your University Canvas</h2>
              <p className="text-xs text-gray-400">Step {step} of 3: {step === 1 ? "Choose School" : step === 2 ? "Verify Access Token" : "Select Courses"}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-surface-raised h-1">
          <div
            className="bg-emerald-500 h-1 transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* STEP 1: Choose University */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by university name, state (NC, GA, TX...), or domain..."
                  className="w-full pl-9 pr-4 py-2.5 bg-surface-raised border border-border rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* University Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {filteredUniversities.map((uni) => {
                  const isSelected = !useCustomDomain && selectedUni?.id === uni.id;
                  return (
                    <button
                      key={uni.id}
                      onClick={() => handleSelectUniversity(uni)}
                      className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                        isSelected
                          ? "bg-emerald-500/10 border-emerald-500/50 shadow-md shadow-emerald-950/20"
                          : "bg-surface-raised border-border/70 hover:border-border hover:bg-surface-hover"
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-white truncate">{uni.shortName}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface border border-border text-gray-400">
                            {uni.state}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 truncate mt-0.5">{uni.name}</p>
                      </div>
                      {isSelected ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-border flex-shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Custom Domain Toggle */}
              <div className="pt-2 border-t border-border">
                <button
                  onClick={() => setUseCustomDomain(!useCustomDomain)}
                  className="text-xs text-emerald-400 hover:underline flex items-center space-x-1"
                >
                  <span>{useCustomDomain ? "← Choose from registered universities" : "Don't see your school? Enter custom Canvas domain"}</span>
                </button>

                {useCustomDomain && (
                  <div className="mt-3">
                    <label className="block text-xs font-bold text-gray-300 mb-1">
                      Custom Canvas Domain URL
                    </label>
                    <input
                      type="text"
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                      placeholder="https://canvas.myschool.edu"
                      className="w-full px-3 py-2 bg-surface-raised border border-border rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: Connect Canvas API Token */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Instructions Box */}
              <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/20 text-xs text-gray-300 space-y-2">
                <div className="flex items-center space-x-1.5 font-semibold text-blue-300">
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                  <span>How to generate your {selectedUni?.shortName || "Canvas"} Access Token:</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-gray-400 pl-1">
                  <li>
                    Log in to{" "}
                    <a
                      href={activeDomain}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-400 underline font-medium inline-flex items-center"
                    >
                      {activeDomain.replace(/^https?:\/\//, "")} <ExternalLink className="w-2.5 h-2.5 ml-1" />
                    </a>
                  </li>
                  <li>Click <strong>Account</strong> (top left profile picture) → <strong>Settings</strong></li>
                  <li>Scroll down to the <strong>Approved Integrations</strong> section</li>
                  <li>Click <strong>+ New Access Token</strong>, name it (e.g. <em>Copilot</em>), and click Generate</li>
                  <li>Copy and paste the token string below.</li>
                </ol>
                <div className="flex items-center space-x-1.5 pt-1 text-[11px] text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Your token is encrypted with AES-256-GCM at rest and never exposed in plaintext.</span>
                </div>
              </div>

              {/* Token Input */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1.5">
                  Canvas Personal Access Token
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                    <Key className="w-4 h-4" />
                  </div>
                  <input
                    type={showToken ? "text" : "password"}
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="e.g. 19283~abcdef987654321..."
                    className="w-full pl-9 pr-10 py-2.5 bg-surface-raised border border-border rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-mono"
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

              {/* Test Result Message */}
              {isTesting && <p role="status" className="text-xs text-emerald-400">{connectionStage}</p>}
              {testResult && (
                <div className={`p-3 rounded-xl border text-xs flex items-center space-x-2 ${testResult.success ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" : "bg-rose-500/10 border-rose-500/30 text-rose-300"}`}>
                  {testResult.success ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Authenticated successfully as <strong>{testResult.user?.name || "Student"}</strong>!</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                      <span>{testResult.error || "Connection failed. Please check token."}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Discover & Select Courses */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Discovered Active Courses ({selectedCourseIds.length} of {availableCourses.length})
                  </h3>
                  <p className="text-[11px] text-gray-400">Select the academic courses you want to track</p>
                </div>
                <button
                  onClick={() => {
                    if (selectedCourseIds.length === availableCourses.length) {
                      setSelectedCourseIds([]);
                    } else {
                      setSelectedCourseIds(availableCourses.map((c) => c.id));
                    }
                  }}
                  className="text-xs text-emerald-400 hover:underline"
                >
                  {selectedCourseIds.length === availableCourses.length ? "Deselect All" : "Select All"}
                </button>
              </div>

              {isLoadingCourses ? (
                <div className="p-8 text-center space-y-2">
                  <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin mx-auto" />
                  <p className="text-xs text-gray-400">Discovering active courses from Canvas...</p>
                </div>
              ) : availableCourses.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {availableCourses.map((course) => {
                    const isSelected = selectedCourseIds.includes(course.id);
                    return (
                      <label
                        key={course.id}
                        className={`flex items-center space-x-3 p-3 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? "bg-surface-raised border-emerald-500/50 text-white shadow-sm"
                            : "bg-surface-raised/40 border-border/40 text-gray-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleCourseSelection(course.id)}
                          className="accent-emerald-500 rounded w-4 h-4"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center space-x-2">
                            <span className="text-xs font-bold">{course.course_code || "Course"}</span>
                            <span className="text-[10px] text-gray-500">{course.term?.name || "Current Term"}</span>
                          </div>
                          <p className="text-[11px] text-gray-300 truncate">{course.name}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-surface-raised border border-border text-center">
                  <BookOpen className="w-6 h-6 text-gray-500 mx-auto mb-2" />
                  <p className="text-xs text-gray-400">No courses discovered. You can still complete setup and sync later.</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="p-4 border-t border-border bg-surface-raised flex items-center justify-between">
          {step > 1 ? (
            <button
              onClick={() => setStep((s) => (s - 1) as any)}
              className="px-4 py-2 bg-surface hover:bg-surface-hover border border-border text-xs font-semibold text-gray-300 rounded-lg flex items-center space-x-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs text-gray-400 hover:text-white"
            >
              Skip for now
            </button>
          )}

          {step === 1 && (
            <button
              onClick={() => setStep(2)}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-emerald-950 transition-all"
            >
              <span>Continue to Token Setup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {step === 2 && (
            <button
              onClick={handleTestAndProceed}
              disabled={isTesting || !token.trim()}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-emerald-950 transition-all disabled:opacity-50"
            >
              {isTesting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>{isLoadingCourses ? "Loading courses…" : "Connecting…"}</span>
                </>
              ) : (
                <>
                  <span>Verify & Discover Courses</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}

          {step === 3 && (
            <button
              onClick={handleFinalSync}
              disabled={isSyncing || selectedCourseIds.length === 0}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-emerald-950 transition-all disabled:opacity-50"
            >
              {isSyncing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Syncing Your Courses...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Complete Setup & Sync</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
