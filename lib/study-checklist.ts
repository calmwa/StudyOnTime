import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { assignmentOverview } from "./assignment-overview";

export class ChecklistError extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status; } }
export interface ChecklistItem { id: string; title: string; origin: "student" | "assignment"; quote: string; instructionRevision: string; done: boolean; taskIds: string[]; }
interface Stored { items: ChecklistItem[]; receipts: { id: string; fingerprint: string; taskIds: string[] }[]; }
interface Facts { id: string; courseId: string; name: string; description: string | null; dueAt: Date | string | null; courseHidden: boolean | number; prefs: string | null; }
interface Task { id: string; title: string; scheduledDate: string; plannedMinutes: number; isCompleted: boolean; }
interface Snapshot { facts: Facts; state: Stored; revision: number; tasks: Task[]; }
export interface ChecklistCommand { assignment: string; action?: "add" | "update" | "remove" | "preview" | "confirm"; revision?: number; itemId?: string; title?: string; origin?: "student" | "assignment"; quote?: string; done?: boolean; blocks?: { itemId: string; date: string; minutes: number }[]; requestId?: string; previewToken?: string; }
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const rowId = (user: string, assignment: string) => hash([user, assignment]);
const day = (value: Date | string) => (value instanceof Date ? value.toISOString() : value).slice(0, 10);
const instructionRevision = (facts: Facts) => hash([facts.id, facts.courseId, facts.name, facts.description, facts.dueAt ? day(facts.dueAt) : null]);
const empty = (): Stored => ({ items: [], receipts: [] });
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
export function parseChecklistCommand(value: unknown): ChecklistCommand {
  const b = value as ChecklistCommand;
  if (!b || typeof b !== "object" || Array.isArray(b) || Object.keys(b).some(key => !["assignment", "action", "revision", "itemId", "title", "origin", "quote", "done", "blocks", "requestId", "previewToken"].includes(key)) || typeof b.assignment !== "string" || !b.assignment || b.assignment.length > 191) throw new ChecklistError("Choose an assignment");
  if (!b.action) { if (Object.keys(b).length !== 1) throw new ChecklistError("Choose an action"); return b; }
  if (!["add", "update", "remove", "preview", "confirm"].includes(b.action) || !Number.isInteger(b.revision) || b.revision! < 0) throw new ChecklistError("Choose an action and current revision");
  const actionKeys: Record<string, string[]> = { add: ["title", "origin", "quote"], update: ["itemId", "title", "origin", "quote", "done"], remove: ["itemId"], preview: ["blocks"], confirm: ["blocks", "requestId", "previewToken"] };
  if (Object.keys(b).some(key => !["assignment", "action", "revision", ...actionKeys[b.action!]].includes(key))) throw new ChecklistError("Unexpected fields for this action");
  if (b.itemId !== undefined && (typeof b.itemId !== "string" || b.itemId.length > 64)) throw new ChecklistError("Invalid step");
  if (b.title !== undefined && (typeof b.title !== "string" || !b.title.trim() || b.title.length > 300)) throw new ChecklistError("Step titles need 1–300 characters");
  if (b.origin !== undefined && !["student", "assignment"].includes(b.origin) || b.quote !== undefined && (typeof b.quote !== "string" || b.quote.length > 1000) || b.done !== undefined && typeof b.done !== "boolean") throw new ChecklistError("Invalid step details");
  if (["preview", "confirm"].includes(b.action)) {
    if (!Array.isArray(b.blocks) || !b.blocks.length || b.blocks.length > 10 || b.blocks.some(block => !block || Object.keys(block).sort().join() !== "date,itemId,minutes" || typeof block.itemId !== "string" || typeof block.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(block.date) || !Number.isInteger(block.minutes) || block.minutes < 5 || block.minutes > 240)) throw new ChecklistError("Choose 1–10 study blocks of 5–240 minutes");
    for (const block of b.blocks) {
      const parsed = new Date(block.date + "T00:00:00Z"), today = new Date().toISOString().slice(0, 10);
      if (!Number.isFinite(parsed.getTime()) || day(parsed) !== block.date || block.date < today || parsed.getTime() > Date.now() + 366 * 86400000) throw new ChecklistError("Choose valid dates from today through the next year (UTC)");
    }
  }
  if (b.action === "confirm" && (typeof b.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(b.requestId) || typeof b.previewToken !== "string" || !/^[a-f0-9]{64}$/.test(b.previewToken))) throw new ChecklistError("Preview the plan before confirming");
  return b;
}
function decide(snapshot: Snapshot, command: ChecklistCommand, user: string) {
  const { facts, state, revision, tasks } = snapshot, factRevision = instructionRevision(facts);
  const fingerprint = hash([command.revision, command.blocks, command.previewToken]);
  const receipt = command.action === "confirm" ? state.receipts.find(receipt => receipt.id === command.requestId) : undefined;
  if (receipt) {
    if (receipt.fingerprint !== fingerprint) throw new ChecklistError("That confirmation ID was used for a different plan", 409);
    return { replay: receipt.taskIds };
  }
  if (command.action && command.revision !== revision) throw new ChecklistError("Checklist changed. Reload before continuing.", 409);
  if (!command.action) return {};
  const next: Stored = structuredClone(state);
  if (["preview", "confirm"].includes(command.action)) {
    if (facts.courseHidden) throw new ChecklistError("Unhide this course before scheduling study", 409);
    let hours = 4;
    try { const value = JSON.parse(facts.prefs || "{}").max_hours_per_day; if (typeof value === "number" && value >= 1 && value <= 16) hours = value; } catch { /* Existing scheduler default. */ }
    const blocks = command.blocks!.map(block => {
      const item = state.items.find(item => item.id === block.itemId);
      if (!item || item.done || item.origin === "assignment" && item.instructionRevision !== factRevision) throw new ChecklistError("Choose current unfinished steps; review changed instructions first", 409);
      if (item.taskIds.length >= 20) throw new ChecklistError("This step already has 20 linked study blocks");
      return { ...block, title: item.title };
    });
    const dates = [...new Set(blocks.map(block => block.date))].sort();
    const days = dates.map(date => ({ date, existingMinutes: tasks.filter(task => task.scheduledDate === date).reduce((sum, task) => sum + task.plannedMinutes, 0), proposedMinutes: blocks.filter(block => block.date === date).reduce((sum, block) => sum + block.minutes, 0), maximumMinutes: Math.round(hours * 60) }));
    if (days.some(date => date.existingMinutes + date.proposedMinutes > date.maximumMinutes)) throw new ChecklistError("This plan exceeds your daily study capacity. Choose another date or fewer minutes.", 409);
    const token = hash([revision, factRevision, blocks, days]);
    const preview = { blocks, days, token, warnings: facts.dueAt && dates.some(date => date > day(facts.dueAt!)) ? ["Some study blocks fall after the assignment due date. These may be useful for review but do not extend the deadline."] : [] };
    if (command.action === "preview") return { preview };
    if (token !== command.previewToken) throw new ChecklistError("Assignment, workload or plan changed. Preview again.", 409);
    if (state.receipts.length >= 100) throw new ChecklistError("This assignment reached the 100-plan preview limit");
    const created = blocks.map((block, index) => ({ ...block, id: `study-plan-${hash([user, facts.id, command.requestId, index])}` }));
    for (const item of next.items) item.taskIds.push(...created.filter(block => block.itemId === item.id).map(block => block.id));
    if (next.items.some(item => item.taskIds.length > 20)) throw new ChecklistError("A step supports up to 20 study blocks");
    next.receipts.push({ id: command.requestId!, fingerprint, taskIds: created.map(task => task.id) });
    return { next, created };
  }
  if (command.action === "add") {
    if (!command.title || next.items.length >= 30) throw new ChecklistError("Add a title; each assignment supports 30 steps");
    next.items.push({ id: randomUUID(), title: command.title.trim(), origin: command.origin || "student", quote: command.quote?.trim() || "", instructionRevision: factRevision, done: false, taskIds: [] });
  } else {
    const item = next.items.find(item => item.id === command.itemId);
    if (!item) throw new ChecklistError("Step unavailable", 404);
    if (command.action === "remove") next.items = next.items.filter(item => item.id !== command.itemId);
    else {
      if (command.title !== undefined) item.title = command.title.trim();
      if (command.done !== undefined) item.done = command.done;
      if (command.origin !== undefined) item.origin = command.origin;
      if (command.quote !== undefined) { item.quote = command.quote.trim(); item.instructionRevision = factRevision; }
    }
  }
  const instructions = assignmentOverview({ id: facts.id, name: facts.name, description: facts.description || "", points_possible: 0 }).text;
  for (const item of next.items) if (item.origin === "assignment" && item.instructionRevision === factRevision && (normalize(item.quote).length < 12 || !normalize(instructions).includes(normalize(item.quote)))) throw new ChecklistError("Assignment-based steps need an exact excerpt of at least 12 characters from the current instructions");
  return { next };
}
function publicResult(snapshot: Snapshot, result: ReturnType<typeof decide>) {
  return { revision: snapshot.revision + (result.next ? 1 : 0), instructionRevision: instructionRevision(snapshot.facts), items: (result.next || snapshot.state).items.map(item => ({ ...item, stale: item.origin === "assignment" && item.instructionRevision !== instructionRevision(snapshot.facts) })), tasks: snapshot.tasks.filter(task => snapshot.state.items.some(item => item.taskIds.includes(task.id))), ...(result.preview ? { preview: result.preview } : {}), ...(result.replay ? { replay: true, taskIds: result.replay } : {}), ...(result.created ? { taskIds: result.created.map(task => task.id) } : {}) };
}
export async function studyChecklist(user: string, raw: unknown) {
  const command = parseChecklistCommand(raw), id = rowId(user, command.assignment);
  const dates = command.blocks?.map(block => block.date) || [];
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    // Serialize checklist confirmations across instances; range reads below also
    // participate in Serializable isolation with existing task writers.
    await tx.$queryRaw`SELECT id FROM users WHERE id=${user} FOR UPDATE`;
    const assignment = await tx.assignment.findFirst({ where: { id: command.assignment, userId: user, course: { userId: user } }, select: { id: true, courseId: true, name: true, description: true, dueAt: true, course: { select: { isHidden: true } } } });
    if (!assignment) throw new ChecklistError("Assignment unavailable", 404);
    const row = await tx.studyChecklist.findUnique({ where: { id } });
    const state: Stored = row ? JSON.parse(row.stateJson) : empty();
    const linked = state.items.flatMap(item => item.taskIds);
    const tasks = await tx.studyTask.findMany({ where: { userId: user, OR: [{ id: { in: linked } }, { scheduledDate: { in: dates.map(date => new Date(date + "T00:00:00Z")) } }] }, take: 2001 });
    if (tasks.length > 2000) throw new ChecklistError("Too many blocks on the selected dates. Choose a smaller plan.");
    const settings = await tx.userSettings.findUnique({ where: { userId: user }, select: { schedulerPrefsJson: true } });
    const snapshot: Snapshot = { facts: { ...assignment, courseHidden: assignment.course.isHidden, prefs: settings?.schedulerPrefsJson || null }, state, revision: row?.revision || 0, tasks: tasks.map(task => ({ id: task.id, title: task.title, scheduledDate: day(task.scheduledDate), plannedMinutes: task.plannedMinutes, isCompleted: task.isCompleted })) };
    const result = decide(snapshot, command, user);
    if (result.next) {
      await tx.studyChecklist.upsert({ where: { id }, update: { stateJson: JSON.stringify(result.next), revision: { increment: 1 } }, create: { id, userId: user, courseId: assignment.courseId, assignmentId: assignment.id, revision: 1, stateJson: JSON.stringify(result.next) } });
      if (result.created?.length) await tx.studyTask.createMany({ data: result.created.map(task => ({ id: task.id, userId: user, courseId: assignment.courseId, assignmentId: assignment.id, title: task.title, scheduledDate: new Date(task.date + "T00:00:00Z"), plannedMinutes: task.minutes, taskType: "study" })) });
    }
    return publicResult(snapshot, result);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  const db = getDb();
  return db.transaction(() => {
    const facts = db.prepare("SELECT a.id,a.course_id AS courseId,a.name,a.description,a.due_at AS dueAt,c.is_hidden AS courseHidden,s.scheduler_prefs_json AS prefs FROM assignments a JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id LEFT JOIN user_settings s ON s.user_id=a.user_id WHERE a.id=? AND a.user_id=?").get(command.assignment, user) as Facts | undefined;
    if (!facts) throw new ChecklistError("Assignment unavailable", 404);
    const row = db.prepare("SELECT revision,state_json AS stateJson FROM study_checklists WHERE id=? AND user_id=?").get(id, user) as { revision: number; stateJson: string } | undefined;
    const state: Stored = row ? JSON.parse(row.stateJson) : empty(), linked = state.items.flatMap(item => item.taskIds);
    const keys = [...linked, ...dates];
    const tasks = keys.length ? db.prepare(`SELECT id,title,scheduled_date AS scheduledDate,planned_minutes AS plannedMinutes,is_completed AS isCompleted FROM study_tasks WHERE user_id=? AND (id IN (${linked.map(() => "?").join(",") || "NULL"}) OR scheduled_date IN (${dates.map(() => "?").join(",") || "NULL"})) ORDER BY id LIMIT 2001`).all(user, ...keys) as Task[] : [];
    if (tasks.length > 2000) throw new ChecklistError("Too many blocks on selected dates");
    const snapshot: Snapshot = { facts, state, revision: row?.revision || 0, tasks: tasks.map(task => ({ ...task, isCompleted: Boolean(task.isCompleted) })) }, result = decide(snapshot, command, user);
    if (result.next) {
      db.prepare("INSERT INTO study_checklists(id,user_id,course_id,assignment_id,revision,state_json) VALUES (?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET revision=revision+1,state_json=excluded.state_json").run(id, user, facts.courseId, facts.id, JSON.stringify(result.next));
      for (const task of result.created || []) db.prepare("INSERT INTO study_tasks(id,user_id,course_id,assignment_id,title,scheduled_date,planned_minutes,task_type) VALUES (?,?,?,?,?,?,?,'study')").run(task.id, user, facts.courseId, facts.id, task.title, task.date, task.minutes);
    }
    return publicResult(snapshot, result);
  }).immediate();
}
