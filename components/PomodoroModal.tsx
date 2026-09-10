"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Play, Pause, RotateCcw, CheckCircle2, Clock, Coffee, History, Sparkles } from "lucide-react";
import { StudyTask } from "./TodayTasks";

interface PomodoroModalProps {
  task: StudyTask | null;
  onClose: () => void;
  onLogTime: (taskId: string, actualMinutes: number) => Promise<void>;
  onMarkComplete: (taskId: string) => Promise<void>;
}

type TimerMode = "focus" | "break";

interface SessionRecord {
  duration: number; // minutes
  completedAt: string; // HH:MM
  mode: TimerMode;
}

export const PomodoroModal: React.FC<PomodoroModalProps> = ({
  task,
  onClose,
  onLogTime,
  onMarkComplete,
}) => {
  const [sessionDuration, setSessionDuration] = useState(25);
  const [secondsRemaining, setSecondsRemaining] = useState(25 * 60);
  const [isActive, setIsActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mode, setMode] = useState<TimerMode>("focus");
  const [sessionHistory, setSessionHistory] = useState<SessionRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [ringDone, setRingDone] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    let interval: any = null;
    if (isActive && secondsRemaining > 0) {
      interval = setInterval(() => {
        setSecondsRemaining((prev) => prev - 1);
        if (mode === "focus") {
          setElapsedSeconds((prev) => prev + 1);
        }
      }, 1000);
    } else if (secondsRemaining === 0 && isActive) {
      setIsActive(false);
      handleSessionComplete();
    }
    return () => clearInterval(interval);
  }, [isActive, secondsRemaining]);

  const playDing = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      /* AudioContext not available */
    }
  };

  const handleSessionComplete = () => {
    playDing();
    setRingDone(true);

    const now = new Date();
    const label = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    if (mode === "focus") {
      setSessionCount((c) => c + 1);
      setSessionHistory((prev) => [
        { duration: sessionDuration, completedAt: label, mode: "focus" },
        ...prev.slice(0, 4),
      ]);
    } else {
      setSessionHistory((prev) => [
        { duration: 5, completedAt: label, mode: "break" },
        ...prev.slice(0, 4),
      ]);
    }

    setTimeout(() => setRingDone(false), 2000);
  };

  if (!task) return null;

  const toggleTimer = () => {
    setRingDone(false);
    setIsActive(!isActive);
  };

  const resetTimer = (mins: number = sessionDuration, newMode: TimerMode = mode) => {
    setIsActive(false);
    setSecondsRemaining(mins * 60);
    setMode(newMode);
    setSessionDuration(mins);
    setRingDone(false);
  };

  const startBreak = () => {
    resetTimer(5, "break");
    setIsActive(true);
  };

  const handleFinishSession = async (markDone: boolean = false) => {
    if (saving) return;
    setSaving(true); setIsActive(false); setSaveError("");
    try {
      const minutesLogged = Math.ceil(elapsedSeconds / 60);
      if (minutesLogged > 0) await onLogTime(task.id, (task.actual_minutes || 0) + minutesLogged);
      if (markDone) await onMarkComplete(task.id);
      onClose();
    } catch (error) { setSaveError(error instanceof Error ? error.message : "Unable to save your session. Please try again."); }
    finally { setSaving(false); }
  };

  const mins = Math.floor(secondsRemaining / 60);
  const secs = secondsRemaining % 60;
  const totalSeconds = sessionDuration * 60;
  const progressPercent = ((totalSeconds - secondsRemaining) / totalSeconds) * 100;

  const totalLoggedMinutes = (task.actual_minutes || 0) + Math.ceil(elapsedSeconds / 60);
  const plannedMinutes = task.planned_minutes || 0;
  const plannedPercent = plannedMinutes > 0
    ? Math.min(100, Math.round((totalLoggedMinutes / plannedMinutes) * 100))
    : 0;

  const isBreak = mode === "break";
  const accentColor = isBreak ? "text-sky-400" : "text-emerald-400";
  const accentBg = isBreak ? "bg-sky-400 shadow-sky-950" : "bg-emerald-400 shadow-emerald-950";
  const accentRing = isBreak ? "text-sky-400 stroke-current" : "text-emerald-400 stroke-current";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className={`bg-surface border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col items-center text-center relative overflow-hidden transition-all duration-500 ${
          ringDone ? "ring-2 ring-emerald-400/30" : ""
        }`}
      >
        {/* Ambient glow on completion */}
        {ringDone && (
          <div className="absolute inset-0 bg-emerald-500/5 pointer-events-none animate-pulse" />
        )}

        {/* Close Button */}
        <div className="absolute top-4 right-4 flex items-center space-x-2">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`p-1.5 rounded-lg border text-gray-400 hover:text-white transition-colors ${showHistory ? "bg-surface-raised border-violet-500/30" : "bg-surface-raised border-border"}`}
            title="Session history"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white bg-surface-raised border border-border"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Session History Panel */}
        {showHistory && (
          <div className="absolute top-16 right-4 w-52 bg-surface-raised border border-border rounded-xl p-3 shadow-xl z-10 text-left space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Session History</p>
            {sessionHistory.length === 0 ? (
              <p className="text-[11px] text-gray-500 italic">No sessions yet this task</p>
            ) : (
              sessionHistory.map((s, i) => (
                <div key={i} className="flex items-center justify-between text-[11px]">
                  <span className={s.mode === "break" ? "text-sky-400" : "text-emerald-400"}>
                    {s.mode === "break" ? <Coffee className="w-3 h-3 inline mr-1" /> : <Sparkles className="w-3 h-3 inline mr-1" />}
                    {s.duration}m {s.mode}
                  </span>
                  <span className="text-gray-500">{s.completedAt}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Mode Badge */}
        <div className="mt-2 mb-4">
          <div className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold mb-2 transition-all ${
            isBreak
              ? "bg-sky-500/10 border-sky-500/30 text-sky-400"
              : "bg-blue-500/10 border-blue-500/30 text-blue-400"
          }`}>
            {isBreak ? <Coffee className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            <span>{isBreak ? "Break Time" : "Focus Session"}</span>
            {sessionCount > 0 && !isBreak && (
              <span className="ml-1 text-[9px] bg-blue-500/20 px-1 rounded">#{sessionCount + 1}</span>
            )}
          </div>
          <h3 className="text-base font-bold text-white max-w-xs truncate">{task.title}</h3>
          <p className="text-xs text-gray-400 mt-0.5">{task.course_code || "Academic Study Block"}</p>
        </div>

        {/* Circular Timer */}
        <div className="relative w-48 h-48 flex items-center justify-center my-2">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50" cy="50" r="44"
              className="text-surface-raised stroke-current"
              strokeWidth="6" fill="transparent"
            />
            <circle
              cx="50" cy="50" r="44"
              className={`${accentRing} transition-all duration-1000`}
              strokeWidth="6"
              strokeDasharray={276}
              strokeDashoffset={276 - (276 * progressPercent) / 100}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>

          <div className="absolute flex flex-col items-center">
            <span className="text-4xl font-mono font-black text-white tracking-wider">
              {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
            </span>
            <span className={`text-[10px] uppercase font-bold mt-1 ${
              isActive ? accentColor : "text-gray-400"
            }`}>
              {ringDone ? "Done! 🎉" : isActive ? (isBreak ? "Resting..." : "Focusing...") : "Paused"}
            </span>
          </div>
        </div>

        {/* Progress vs planned */}
        {plannedMinutes > 0 && (
          <div className="w-full mb-2">
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>Progress vs planned</span>
              <span className={plannedPercent >= 100 ? "text-emerald-400 font-bold" : "text-gray-400"}>
                {totalLoggedMinutes}m / {plannedMinutes}m ({plannedPercent}%)
              </span>
            </div>
            <div className="h-1.5 bg-surface rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                style={{ width: `${plannedPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Duration Selectors */}
        <div className="flex items-center space-x-2 my-3">
          {[25, 50].map((dur) => (
            <button
              key={dur}
              onClick={() => resetTimer(dur, "focus")}
              className={`px-2.5 py-1 rounded border text-xs transition-colors ${
                sessionDuration === dur && !isBreak
                  ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                  : "bg-surface-raised hover:bg-surface-hover border-border text-gray-300"
              }`}
            >
              {dur}m {dur === 25 ? "Pomodoro" : "Deep Work"}
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="flex items-center space-x-3 mt-1">
          <button
            onClick={toggleTimer}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-black font-bold transition-transform active:scale-95 shadow-lg ${
              isActive ? "bg-amber-400 shadow-amber-950" : accentBg
            }`}
          >
            {isActive ? <Pause className="w-5 h-5 fill-black" /> : <Play className="w-5 h-5 fill-black ml-0.5" />}
          </button>

          <button
            onClick={() => resetTimer(sessionDuration, mode)}
            className="p-3 rounded-full bg-surface-raised hover:bg-surface-hover border border-border text-gray-300"
            title="Reset timer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Break button — shown after a session finishes or while active */}
          {(sessionCount > 0 || secondsRemaining === 0) && !isBreak && (
            <button
              onClick={startBreak}
              className="p-3 rounded-full bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-400"
              title="Take a 5-minute break"
            >
              <Coffee className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sessions completed indicator */}
        {sessionCount > 0 && (
          <div className="mt-3 flex items-center space-x-1">
            {Array.from({ length: Math.min(sessionCount, 4) }).map((_, i) => (
              <div key={i} className="w-2 h-2 rounded-full bg-emerald-400" />
            ))}
            {sessionCount > 4 && (
              <span className="text-[10px] text-gray-400">+{sessionCount - 4}</span>
            )}
          </div>
        )}

        {saveError && <p role="alert" className="mt-3 text-xs text-amber-300">{saveError}</p>}
        {/* Finish / Complete Buttons */}
        <div className="w-full grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-border">
          <button
            disabled={saving}
            onClick={() => handleFinishSession(false)}
            className="px-3 py-2 rounded-lg bg-surface-raised hover:bg-surface-hover border border-border text-xs text-gray-300 font-semibold"
          >
            Log & Close
          </button>
          <button
            disabled={saving}
            onClick={() => handleFinishSession(true)}
            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center space-x-1.5 shadow-md shadow-emerald-950"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Mark Complete</span>
          </button>
        </div>
      </div>
    </div>
  );
};
