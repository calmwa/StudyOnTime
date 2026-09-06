#!/usr/bin/env node

const Database = require("better-sqlite3");
const { PrismaClient } = require("@prisma/client");

const sqlitePath = process.env.SQLITE_PATH || "academic_copilot.db";
const sqlite = new Database(sqlitePath, { readonly: true });
const prisma = new PrismaClient();

const tables = new Set(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name));
const rows = (table) => tables.has(table) ? sqlite.prepare(`SELECT * FROM ${table}`).all() : [];
const dateOrNull = (value) => value ? new Date(value) : null;
const bool = (value) => Boolean(Number(value));

async function migrate() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL must point to the target MySQL database");
  const users = rows("users");
  console.log(`Migrating ${users.length} users from ${sqlitePath} to MySQL`);
  for (const row of users) {
    await prisma.user.upsert({ where: { id: row.id }, update: { email: row.email || `${row.id}@local.invalid`, name: row.name || null, tier: row.tier || "free" }, create: { id: row.id, email: row.email || `${row.id}@local.invalid`, name: row.name || null, tier: row.tier || "free", createdAt: dateOrNull(row.created_at) || undefined } });
  }
  for (const row of rows("user_settings")) {
    await prisma.userSettings.upsert({ where: { userId: row.user_id }, update: { appMode: row.app_mode || "demo", canvasDomain: row.canvas_domain || "https://uncc.instructure.com", encryptedCanvasToken: row.encrypted_canvas_token || null, aiCreditsUsed: Number(row.ai_credits_used || 0), schedulerPrefsJson: row.scheduler_prefs_json || null, lastSyncedAt: dateOrNull(row.last_synced_at) }, create: { userId: row.user_id, appMode: row.app_mode || "demo", canvasDomain: row.canvas_domain || "https://uncc.instructure.com", encryptedCanvasToken: row.encrypted_canvas_token || null, aiCreditsUsed: Number(row.ai_credits_used || 0), schedulerPrefsJson: row.scheduler_prefs_json || null, lastSyncedAt: dateOrNull(row.last_synced_at) } });
  }
  for (const row of rows("courses")) {
    await prisma.course.upsert({ where: { id: row.id }, update: { code: row.code, name: row.name, instructor: row.instructor || null, term: row.term || null, color: row.color || "#10B981", targetGrade: Number(row.target_grade ?? 90), currentGrade: row.current_grade == null ? null : Number(row.current_grade), isHidden: bool(row.is_hidden), gradingScaleJson: row.grading_scale_json || null }, create: { id: row.id, userId: row.user_id, canvasId: row.canvas_id == null ? null : Number(row.canvas_id), code: row.code, name: row.name, instructor: row.instructor || null, term: row.term || null, color: row.color || "#10B981", targetGrade: Number(row.target_grade ?? 90), currentGrade: row.current_grade == null ? null : Number(row.current_grade), isHidden: bool(row.is_hidden), gradingScaleJson: row.grading_scale_json || null } });
  }
  for (const row of rows("assignment_categories")) {
    await prisma.assignmentCategory.upsert({ where: { id: row.id }, update: { name: row.name, weight: Number(row.weight || 0) }, create: { id: row.id, userId: row.user_id, courseId: row.course_id, canvasId: row.canvas_id == null ? null : Number(row.canvas_id), name: row.name, weight: Number(row.weight || 0) } });
  }
  for (const row of rows("assignments")) {
    await prisma.assignment.upsert({ where: { id: row.id }, update: { name: row.name, description: row.description || null, dueAt: dateOrNull(row.due_at), pointsPossible: Number(row.points_possible ?? 100), scoreReceived: row.score_received == null ? null : Number(row.score_received), isSubmitted: bool(row.is_submitted), isGraded: bool(row.is_graded), difficultyRating: Number(row.difficulty_rating || 3), simulatedScore: row.simulated_score == null ? null : Number(row.simulated_score), assignmentType: row.assignment_type || "assignment" }, create: { id: row.id, userId: row.user_id, courseId: row.course_id, categoryId: row.category_id || null, canvasId: row.canvas_id == null ? null : Number(row.canvas_id), name: row.name, description: row.description || null, dueAt: dateOrNull(row.due_at), pointsPossible: Number(row.points_possible ?? 100), scoreReceived: row.score_received == null ? null : Number(row.score_received), isSubmitted: bool(row.is_submitted), isGraded: bool(row.is_graded), difficultyRating: Number(row.difficulty_rating || 3), simulatedScore: row.simulated_score == null ? null : Number(row.simulated_score), assignmentType: row.assignment_type || "assignment" } });
  }
  for (const row of rows("study_tasks")) {
    await prisma.studyTask.upsert({ where: { id: row.id }, update: { title: row.title, scheduledDate: new Date(`${row.scheduled_date}T00:00:00.000Z`), plannedMinutes: Number(row.planned_minutes || 45), actualMinutes: Number(row.actual_minutes || 0), isCompleted: bool(row.is_completed), taskType: row.task_type || "study", notes: row.notes || null }, create: { id: row.id, userId: row.user_id, courseId: row.course_id, assignmentId: row.assignment_id || null, title: row.title, scheduledDate: new Date(`${row.scheduled_date}T00:00:00.000Z`), plannedMinutes: Number(row.planned_minutes || 45), actualMinutes: Number(row.actual_minutes || 0), isCompleted: bool(row.is_completed), taskType: row.task_type || "study", notes: row.notes || null, createdAt: dateOrNull(row.created_at) || undefined } });
  }
  for (const row of rows("announcements")) {
    await prisma.announcement.upsert({ where: { id: row.id }, update: { title: row.title, message: row.message, postedAt: dateOrNull(row.posted_at) || undefined, authorName: row.author_name || null, isRead: bool(row.is_read) }, create: { id: row.id, userId: row.user_id, courseId: row.course_id, canvasId: row.canvas_id == null ? null : Number(row.canvas_id), title: row.title, message: row.message, postedAt: dateOrNull(row.posted_at) || undefined, authorName: row.author_name || null, isRead: bool(row.is_read) } });
  }
  for (const row of rows("documents")) {
    await prisma.document.upsert({ where: { id: row.id }, update: { fileName: row.file_name, fileHash: row.file_hash, canvasUrl: row.canvas_url || null, contentType: row.content_type || null, sizeBytes: row.size_bytes == null ? null : Number(row.size_bytes), storedPath: row.stored_path || null, vectorIndexedAt: dateOrNull(row.vector_indexed_at) }, create: { id: row.id, userId: row.user_id, courseId: row.course_id, canvasFileId: row.canvas_file_id == null ? null : Number(row.canvas_file_id), fileName: row.file_name, fileHash: row.file_hash, canvasUrl: row.canvas_url || null, contentType: row.content_type || null, sizeBytes: row.size_bytes == null ? null : Number(row.size_bytes), storedPath: row.stored_path || null, vectorIndexedAt: dateOrNull(row.vector_indexed_at) } });
  }
  for (const row of rows("document_chunks")) {
    await prisma.documentChunk.upsert({ where: { id: row.id }, update: { content: row.content, tokenCount: Number(row.token_count || 0) }, create: { id: row.id, userId: row.user_id, documentId: row.document_id, courseId: row.course_id, chunkIndex: Number(row.chunk_index), content: row.content, tokenCount: Number(row.token_count || 0), createdAt: dateOrNull(row.created_at) || undefined } });
  }
  console.log("Migration completed successfully.");
}

migrate().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { sqlite.close(); await prisma.$disconnect(); });
