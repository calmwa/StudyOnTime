import { participationEvidence, type Participation, type Enrollment } from "./canvas-participation";
import { canvasConnectionFingerprint } from "./canvas-evidence-identity";
import { parseCanvasAcademicEvidence } from "./academic-evidence-contract";
import { readBoundedResponse } from "./bounded-response";
import { saveCanvasGradebook } from "./canvas-prisma-snapshot";
import { replaceAssignmentFileLinksSqlite } from "./assignment-file-links";
import { getCanvasCourseSelection, saveCanvasCourseSelection } from "./canvas-course-selection";
import { logCanvasSyncFailure, canvasPersistenceMessage } from "./canvas-sync-errors";
import { UNIVERSITIES } from "./universities";
import { saveCanvasSyllabus } from "./syllabus-source";
import { getDb, DEFAULT_USER_ID } from "./db";
import { decryptToken, hashFile } from "./crypto";
import { isMysqlConfigured, prisma } from "./prisma";
import { canvasCourseGrade, canvasAssignmentStatus } from "./canvas-grades";

export interface CanvasUser {
  id: number;
  name: string;
  short_name: string;
  primary_email: string;
  avatar_image_url?: string;
}

export interface CanvasCourse extends Participation {
  syllabus_body?: string;
  id: number;
  name: string;
  course_code: string;
  enrollment_term_id?: number;
  apply_assignment_group_weights?: boolean;
  hide_final_grades?: boolean;
  enrollments?: (Enrollment & { computed_current_score?: number | null; computed_current_grade?: string | null })[];
}

export interface CanvasAssignmentGroup {
  id: number;
  name: string;
  group_weight: number;
  assignments?: CanvasAssignment[];
}

export interface CanvasAssignment {
  id: number;
  name: string;
  description?: string;
  due_at?: string;
  points_possible?: number;
  omit_from_final_grade?: boolean;
  grading_type?: string;
  submission?: {
    score?: number;
    workflow_state?: string;
    submitted_at?: string;
    graded_at?: string;
    excused?: boolean;
  };
}

export interface CanvasAnnouncement {
  id: number;
  title: string;
  message: string;
  posted_at: string;
  author?: { display_name: string };
  context_code: string;
  locked_for_user?: boolean;
}

export interface CanvasFile {
  id: number;
  folder_id: number;
  display_name: string;
  filename: string;
  content_type: string;
  url: string;
  size: number;
  created_at: string;
  updated_at: string;
  unlock_at?: string;
  locked?: boolean;
}

const DEFAULT_UNCC_DOMAIN = "https://uncc.instructure.com";

export class CanvasConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CanvasConfigurationError";
  }
}

export class CanvasApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "CanvasApiError";
    this.status = status;
  }
}

function isUnsafeIpv4(hostname: string): boolean {
  const parts = hostname.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return false;
  const octets = parts.map(Number);
  if (octets.some((part) => part > 255)) return true;
  const [a, b] = octets;
  return a === 0 || a === 10 || a === 127 ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || a >= 224;
}

function isUnsafeIpv6(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host.includes(":")) return false;
  return host === "::" || host === "::1" || host.startsWith("fc") ||
    host.startsWith("fd") || /^fe[89ab]/.test(host) || host.startsWith("ff");
}

/** Normalizes a user-supplied Canvas host to a public HTTPS origin. */
export function normalizeCanvasDomain(domain?: string): string {
  if (!domain || domain.trim() === "") return DEFAULT_UNCC_DOMAIN;
  let candidate = domain.trim();
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new CanvasConfigurationError("Enter a valid Canvas domain, such as canvas.example.edu.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  const unsafeName = hostname === "localhost" || hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") || hostname.endsWith(".internal");
  if (parsed.protocol !== "https:") {
    throw new CanvasConfigurationError("Canvas domains must use HTTPS.");
  }
  if (parsed.username || parsed.password || parsed.port || unsafeName || isUnsafeIpv4(hostname) || isUnsafeIpv6(hostname)) {
    throw new CanvasConfigurationError("Canvas domain must be a public HTTPS host without credentials or a custom port.");
  }
  if (!hostname.includes(".") || !/^[a-z0-9.-]+$/i.test(hostname)) {
    throw new CanvasConfigurationError("Canvas domain must be a valid public hostname.");
  }
  if ((parsed.pathname !== "/" && parsed.pathname !== "") || parsed.search || parsed.hash) {
    throw new CanvasConfigurationError("Canvas domain must not include a path, query, or fragment.");
  }
  const approved = new Set(UNIVERSITIES.map(university => new URL(university.domain).hostname));
  for (const host of (process.env.CANVAS_ALLOWED_HOSTS || "").split(",")) if (host.trim()) approved.add(host.trim().toLowerCase());
  if (!hostname.endsWith(".instructure.com") && !approved.has(hostname)) {
    throw new CanvasConfigurationError("This Canvas host is not approved. Ask the site administrator to add your institution's Canvas hostname.");
  }
  return `https://${hostname}`;
}

function canvasHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, Accept: "application/json" };
}

function nextLink(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(/,(?=\s*<)/)) {
    const link = part.match(/^\s*<([^>]+)>/);
    const relation = part.match(/;\s*rel\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
    if (link && (relation?.[1] || relation?.[2] || "").split(/\s+/).includes("next")) return link[1];
  }
}

async function errorMessage(res: Response): Promise<string> {
  // Upstream responses may echo tokens or other private request details.
  await res.body?.cancel();
  return String(res.status);
}

async function fetchCanvasPages<T>(initialUrl: string, token: string, resource: string, deadline = Date.now() + 45_000, maxRecords = 100_000): Promise<T[]> {
  const origin = new URL(initialUrl).origin;
  const visited = new Set<string>();
  const results: T[] = [];
  let url: string | undefined = initialUrl;

  while (url) {
    if (visited.size >= 100) throw new CanvasApiError(`Canvas returned too many pages for ${resource}.`, 502);
    const parsed = new URL(url, initialUrl);
    url = parsed.href;
    if (parsed.origin !== origin || !parsed.pathname.startsWith("/api/v1/")) {
      throw new CanvasApiError(`Canvas returned an unsafe pagination link for ${resource}.`, 502);
    }
    if (visited.has(url)) throw new CanvasApiError(`Canvas returned a pagination loop for ${resource}.`, 502);
    visited.add(url);

    let res: Response;
    for (let attempt = 0; ; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new CanvasApiError(`Canvas sync time limit reached while fetching ${resource}. Retry to continue.`, 504);
      try {
        res = await fetch(url, { headers: canvasHeaders(token), redirect: "error", signal: AbortSignal.timeout(Math.min(20_000, remaining)) });
      } catch {
        throw new CanvasApiError(`Canvas timed out or could not be reached for ${resource}. Existing data was preserved.`, 504);
      }
      if (attempt > 0 || ![429, 502, 503, 504].includes(res.status)) break;
      const retry = res.headers.get("retry-after");
      const delay = retry === null ? 500 : /^\d+$/.test(retry) ? Number(retry) * 1000 : Math.max(0, Date.parse(retry) - Date.now());
      // Respect longer provider cooldowns by surfacing the failure, not retrying early.
      if (!Number.isFinite(delay) || delay > 2000 || Date.now() + delay >= deadline) break;
      await res.body?.cancel();
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    if (!res.ok) throw new CanvasApiError(`Failed to fetch ${resource} (${await errorMessage(res)})`, res.status);
    let payload: unknown;
    try {
      payload = await res.json();
    } catch {
      throw new CanvasApiError(`Canvas returned invalid JSON for ${resource}.`, 502);
    }
    if (!Array.isArray(payload)) throw new CanvasApiError(`Canvas returned an invalid response for ${resource}.`, 502);
    if (results.length + payload.length > maxRecords) throw new CanvasApiError(`Canvas ${resource} exceeds preview limits. Existing data was preserved.`, 502);
    results.push(...payload as T[]);
    url = nextLink(res.headers.get("link"));
  }
  return results;
}

/**
 * Resolves and decrypts a Canvas token if it was passed in encrypted form
 */
function resolveToken(rawToken: string): string {
  if (!rawToken) return "";
  const trimmed = rawToken.trim();
  // If it's in encrypted format iv:authTag:cipher, decrypt it
  if (trimmed.split(":").length === 3) {
    return decryptToken(trimmed);
  }
  return trimmed;
}

/**
 * Tests Canvas Token against Canvas API
 */
export async function testCanvasConnection(
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN
): Promise<{ success: boolean; user?: CanvasUser; error?: string }> {
  try {
    const token = resolveToken(rawToken);
    const base = normalizeCanvasDomain(domain);
    const res = await fetch(`${base}/api/v1/users/self`, {
      headers: canvasHeaders(token),
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      if (res.status === 401) {
        return { success: false, error: "Invalid Canvas API Token. Please check your token in Canvas settings." };
      }
      return { success: false, error: `Canvas API returned error ${res.status}: ${res.statusText}` };
    }

    const user: unknown = await res.json();
    if (!user || typeof user !== "object" || !("id" in user) || typeof user.id !== "number" || !("name" in user) || typeof user.name !== "string") {
      return { success: false, error: "Canvas returned an invalid user response." };
    }
    return { success: true, user: user as CanvasUser };
  } catch (err: any) {
    if (err instanceof CanvasConfigurationError) throw err;
    return { success: false, error: "Canvas could not be reached. Check the connection and try again." };
  }
}

/**
 * Fetches all active courses for the authenticated user
 */
export async function fetchCanvasCourses(
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN,
  deadline?: number,
  warnings?: string[]
): Promise<CanvasCourse[]> {
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const courses = await fetchCanvasPages<CanvasCourse>(`${base}/api/v1/courses?enrollment_state=active&include[]=total_scores&include[]=term&include[]=sections&include[]=syllabus_body&per_page=100`, token, "Canvas courses", deadline);
  const valid = courses.filter(c => c && Number.isSafeInteger(c.id) && c.id > 0 && typeof c.name === "string" && (c.course_code == null || typeof c.course_code === "string"));
  if (valid.length !== courses.length) warnings?.push(`${courses.length - valid.length} Canvas course(s) were inaccessible or incomplete and were skipped. Existing courses were kept.`);
  return valid.map(course => ({ ...course, course_code: course.course_code || course.name, term: { ...course.term, name: typeof course.term?.name === "string" ? course.term.name : "Current Term" } }));
}

/**
 * Fetches assignment groups (categories) and assignments with student scores for a given course
 */
export async function fetchCourseAssignmentGroups(
  courseId: number,
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN,
  deadline?: number
): Promise<CanvasAssignmentGroup[]> {
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const url = `${base}/api/v1/courses/${courseId}/assignment_groups?include[]=assignments&include[]=submission&per_page=100`;

  const groups = await fetchCanvasPages<CanvasAssignmentGroup>(url, token, `assignment groups for course ${courseId}`, deadline);
  // Validate the entire snapshot before any database write. Missing embedded
  // assignments can mean the institution denied that API scope, not an empty course.
  for (const group of groups) {
    if (!group || !Number.isSafeInteger(group.id) || group.id <= 0 || typeof group.name !== "string" || !Number.isFinite(group.group_weight) || group.group_weight < 0 || !Array.isArray(group.assignments)) {
      throw new CanvasApiError("Canvas returned incomplete assignment groups. Check course access and assignment permissions; existing data was kept.", 502);
    }
    for (const assignment of group.assignments) {
      const validDate = (value: unknown) => value == null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
      const validNumber = (value: unknown) => value == null || (typeof value === "number" && Number.isFinite(value));
      if (!assignment || !Number.isSafeInteger(assignment.id) || assignment.id <= 0 || typeof assignment.name !== "string" || !assignment.name.trim() ||
        !('due_at' in assignment) || !('points_possible' in assignment) || !validDate(assignment.due_at) || !validNumber(assignment.points_possible) || (assignment.points_possible != null && assignment.points_possible < 0) ||
        (assignment.description != null && typeof assignment.description !== "string") ||
        (assignment.submission != null && (typeof assignment.submission !== "object" || !validNumber(assignment.submission.score) || !validDate(assignment.submission.submitted_at) || !validDate(assignment.submission.graded_at)))) {
        throw new CanvasApiError("Canvas returned an invalid assignment. Existing course data was kept; retry after checking Canvas.", 502);
      }
    }
  }
  return groups;
}

/**
 * Fetches announcements for a list of course IDs
 */
export async function fetchCanvasAnnouncements(
  courseIds: number[],
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN,
  deadline?: number,
  warnings?: string[]
): Promise<CanvasAnnouncement[]> {
  if (courseIds.length === 0) return [];
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const announcements: CanvasAnnouncement[] = [];
  // Canvas requires announcement access to every requested course. Isolate each
  // course so one permission restriction cannot hide the others' announcements.
  for (const courseId of courseIds) {
    try {
      const params = new URLSearchParams({ per_page: "100", "context_codes[]": `course_${courseId}`, active_only: "true" });
      const snapshot = await fetchCanvasPages<CanvasAnnouncement>(`${base}/api/v1/announcements?${params}`, token, `announcements for course ${courseId}`, deadline);
      const visible = snapshot.filter(item => item?.locked_for_user !== true);
      // Locked topics legitimately have null posted_at. Never invent a date or
      // reveal locked content; validate every accessible record before saving.
      if (visible.some(item => !item || !Number.isSafeInteger(item.id) || item.id <= 0 || typeof item.title !== "string" || item.context_code !== `course_${courseId}` || typeof item.message !== "string" || !Number.isFinite(Date.parse(item.posted_at)))) {
        throw new CanvasApiError("Canvas returned incomplete announcements. Existing announcements were kept.", 502);
      }
      announcements.push(...visible);
    } catch (error) {
      if (!warnings) throw error;
      warnings.push(`Announcements for course ${courseId}: ${error instanceof CanvasApiError ? error.message : "Unable to retrieve announcements; existing data was kept."}`);
    }
  }
  return announcements;
}

/**
 * Fetches course files (syllabi, slides, PDFs) for automated ingestion
 */
export async function fetchCanvasCourseFiles(
  courseId: number,
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN,
  strictListing = false
): Promise<CanvasFile[]> {
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const url = `${base}/api/v1/courses/${courseId}/files?sort=updated_at&order=desc&per_page=50`;

  const files = await fetchCanvasPages<CanvasFile>(url, token, `files for course ${courseId}`);
  if (strictListing && files.some(f => !f || !Number.isSafeInteger(f.id) || f.id < 1 || typeof f.display_name !== "string")) {
    throw new CanvasApiError("Canvas returned incomplete file metadata.", 502);
  }
  // Filter for relevant learning documents
  return files.filter((f) => {
    if (!f || typeof f.id !== "number" || typeof f.display_name !== "string") return false;
    const name = f.display_name.toLowerCase();
    return (
      name.endsWith(".pdf") ||
      name.endsWith(".pptx") ||
      name.endsWith(".docx") ||
      name.endsWith(".txt")
    );
  });
}

const COURSE_PALETTE = [
  "#10B981", // Emerald
  "#8B5CF6", // Purple
  "#3B82F6", // Blue
  "#06B6D4", // Cyan
  "#F59E0B", // Amber
  "#EC4899", // Pink
];

/**
 * Syncs selected active Canvas courses and announcements into multi-tenant database
 * Enforces Just-In-Time (JIT) rate limiting to avoid hitting Canvas API limits.
 */

export interface CanvasModuleItem { id: number; type: string; content_id?: number; page_url?: string; published?: boolean; content_details?: { locked_for_user?: boolean; hidden?: boolean }; }
export interface CanvasModuleSnapshot { id: number; items: CanvasModuleItem[]; }
/** Complete bounded snapshot; never trust API-provided items_url or external URLs. */
export async function fetchCanvasModules(courseId: number, rawToken: string, domain: string): Promise<CanvasModuleSnapshot[]> {
  const base = normalizeCanvasDomain(domain), token = resolveToken(rawToken), deadline = Date.now() + 45_000;
  const modules = await fetchCanvasPages<{ id: number; items_count: number; items?: CanvasModuleItem[]; state?: string; published?: boolean; unlock_at?: string }>(`${base}/api/v1/courses/${courseId}/modules?include[]=items&include[]=content_details&per_page=50`, token, "course modules", deadline, 30);
  if (new Set(modules.map(courseModule => courseModule.id)).size !== modules.length) throw new CanvasApiError("Duplicate Canvas modules", 502);
  const snapshots: CanvasModuleSnapshot[] = [];
  for (const courseModule of modules) {
    if (!Number.isSafeInteger(courseModule.id) || courseModule.id < 1 || !Number.isInteger(courseModule.items_count) || courseModule.items_count < 0 || courseModule.items_count > 200) throw new CanvasApiError("Incomplete or oversized Canvas module", 502);
    if (courseModule.state === "locked" || courseModule.published === false || courseModule.unlock_at && Date.parse(courseModule.unlock_at) > Date.now()) continue;
    const items = Array.isArray(courseModule.items) && courseModule.items.length === courseModule.items_count ? courseModule.items : await fetchCanvasPages<CanvasModuleItem>(`${base}/api/v1/courses/${courseId}/modules/${courseModule.id}/items?include[]=content_details&per_page=100`, token, "module items", deadline, 200);
    if (items.length !== courseModule.items_count || new Set(items.map(item => item.id)).size !== items.length || items.some(item => !item || !Number.isSafeInteger(item.id) || typeof item.type !== "string")) throw new CanvasApiError("Incomplete Canvas module items", 502);
    snapshots.push({ id: courseModule.id, items: items.filter(item => item.published !== false && !item.content_details?.locked_for_user && !item.content_details?.hidden) });
  }
  return snapshots;
}
export async function fetchCanvasPageBody(courseId: number, slug: string, rawToken: string, domain: string, deadline: number): Promise<string> {
  if (!slug || slug.length > 255 || /[/?#\\]/.test(slug)) throw new CanvasApiError("Invalid Canvas page reference", 502);
  const remaining = deadline - Date.now(); if (remaining <= 0) throw new CanvasApiError("Module page time limit reached", 504);
  const response = await fetch(`${normalizeCanvasDomain(domain)}/api/v1/courses/${courseId}/pages/${encodeURIComponent(slug)}`, { headers: canvasHeaders(resolveToken(rawToken)), redirect: "error", signal: AbortSignal.timeout(Math.min(20000, remaining)) });
  if ([403,404].includes(response.status)) { await response.body?.cancel(); return ""; }
  if (!response.ok) { await response.body?.cancel(); throw new CanvasApiError("Canvas page unavailable", response.status); }
  const page = JSON.parse((await readBoundedResponse(response, 300000)).toString("utf8"));
  if (page.locked_for_user || page.published === false) return "";
  if (typeof page.body !== "string" || page.body.length > 200000) throw new CanvasApiError("Incomplete or oversized Canvas page", 502);
  return page.body;
}

/** A complete course listing can still omit a selected course after enrollment
 * or access changes. Preserve its stored work, but never certify a full sync. */
function selectedCanvasCourses(courses: CanvasCourse[], selectedIds: number[] | undefined, errors: string[]) {
  if (selectedIds === undefined) return courses;
  const returned = new Set(courses.map(course => course.id));
  const missing = selectedIds.filter(id => !returned.has(id));
  if (missing.length) errors.push(`${missing.length} selected course(s) were not returned by Canvas. Refresh your course selection or check course access, then retry. Existing data was kept.`);
  return courses.filter(course => selectedIds.includes(course.id));
}

export async function syncCanvasToDatabase(
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN,
  selectedCourseIds?: number[],
  userId: string = DEFAULT_USER_ID,
  forceSync: boolean = false
): Promise<{ syncedCoursesCount: number; savedCoursesCount?: number; cached?: boolean; errors: string[] }> {
  domain = normalizeCanvasDomain(domain);
  const savedSelection = await getCanvasCourseSelection(userId, domain);
  const selectionChanged = selectedCourseIds !== undefined && JSON.stringify([...new Set(selectedCourseIds)].sort((a, b) => a - b)) !== JSON.stringify(savedSelection?.slice().sort((a, b) => a - b));
  selectedCourseIds = selectedCourseIds ?? savedSelection ?? undefined;
  // Persist before fetching so partial failures and background retries retain
  // the user's intent, including an explicitly empty selection.
  if (selectedCourseIds !== undefined) await saveCanvasCourseSelection(userId, domain, selectedCourseIds, selectionChanged);
  if (isMysqlConfigured()) return syncCanvasToPrisma(rawToken, domain, selectedCourseIds, userId, forceSync, selectionChanged);
  const db = getDb();
  const token = resolveToken(rawToken);

  // 1. Just-In-Time (JIT) Sync Check
  if (!forceSync && !selectionChanged) {
    const userSetting = db.prepare("SELECT last_synced_at FROM user_settings WHERE user_id = ?").get(userId) as { last_synced_at: string } | undefined;
    if (userSetting?.last_synced_at) {
      const lastSync = new Date(userSetting.last_synced_at).getTime();
      const now = Date.now();
      const tenMinutes = 10 * 60 * 1000;
      if (now - lastSync < tenMinutes) {
        // Return cached indication without hammering Canvas
        return { syncedCoursesCount: 0, cached: true, errors: [] };
      }
    }
  }

  const deadline = Date.now() + (forceSync ? 240_000 : 45_000);
  const errors: string[] = [];
  const allCourses = await fetchCanvasCourses(token, domain, deadline, errors);
  // A first-time legacy sync can discover courses; freeze that initial set.
  if (selectedCourseIds === undefined) await saveCanvasCourseSelection(userId, domain, allCourses.map(course => course.id));
  const coursesToSync = selectedCanvasCourses(allCourses, selectedCourseIds, errors);

  let syncedCount = 0;
  let savedCoursesCount = 0;

  for (let i = 0; i < coursesToSync.length; i++) {
    if (Date.now() >= deadline) { errors.push(`${coursesToSync.length - i} course(s) remain after the sync time limit. Retry to continue.`); break; }
    const c = coursesToSync[i];
    try {
      let courseLocalId = `course-canvas-${c.id}-${userId}`;
      const color = COURSE_PALETTE[i % COURSE_PALETTE.length];
      const termName = c.term?.name || "Current Term";
      const canvasGrade = canvasCourseGrade(c);

      // Match the MySQL path: validated course metadata remains available when
      // its gradebook is denied or fails. Only assignment writes roll back.
      db.prepare(`
          INSERT INTO courses (id, user_id, canvas_id, code, name, term, color, current_grade, canvas_current_grade, canvas_grade_status, apply_assignment_group_weights, canvas_participation)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, canvas_id) DO UPDATE SET
            code=excluded.code,
            name=excluded.name,
            term=excluded.term,
            canvas_participation=COALESCE(excluded.canvas_participation, courses.canvas_participation),
            current_grade=excluded.current_grade,
            canvas_current_grade=excluded.canvas_current_grade,
            canvas_grade_status=excluded.canvas_grade_status,
            apply_assignment_group_weights=excluded.apply_assignment_group_weights
      `).run(courseLocalId, userId, c.id, c.course_code, c.name, termName, color, canvasGrade.currentGrade, canvasGrade.canvasCurrentGrade, canvasGrade.canvasGradeStatus, canvasGrade.applyAssignmentGroupWeights === null ? null : Number(canvasGrade.applyAssignmentGroupWeights), participationEvidence(c) ?? null);
      courseLocalId = (db.prepare("SELECT id FROM courses WHERE user_id=? AND canvas_id=?").get(userId, c.id) as { id: string }).id;
      savedCoursesCount++;

      const groups = await fetchCourseAssignmentGroups(c.id, token, domain, deadline);
      db.transaction(() => {
        for (const grp of groups) {
          const catLocalId = `cat-canvas-${grp.id}-${userId}`;
          db.prepare(`
            INSERT INTO assignment_categories (id, user_id, course_id, canvas_id, name, weight)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name=excluded.name,
              weight=excluded.weight
          `).run(catLocalId, userId, courseLocalId, grp.id, grp.name, grp.group_weight || 0);

          if (grp.assignments && grp.assignments.length > 0) {
            for (const asg of grp.assignments) {
              const asgLocalId = `asg-canvas-${asg.id}-${userId}`;
              const isGraded = asg.submission?.score !== undefined && asg.submission?.score !== null ? 1 : 0;
              const assignmentStatus = canvasAssignmentStatus(asg);
              const isSubmitted = assignmentStatus.isSubmitted ? 1 : 0;
              const scoreReceived = isGraded ? asg.submission!.score : null;

              const lowerName = asg.name.toLowerCase();
              let asgType = "assignment";
              if (lowerName.includes("exam") || lowerName.includes("midterm") || lowerName.includes("final")) {
                asgType = "exam";
              } else if (lowerName.includes("quiz")) {
                asgType = "quiz";
              } else if (lowerName.includes("project")) {
                asgType = "project";
              } else if (lowerName.includes("reading") || lowerName.includes("critique")) {
                asgType = "reading";
              }

              db.prepare(`
                INSERT INTO assignments (id, user_id, course_id, category_id, canvas_id, name, description, due_at, points_possible, score_received, is_submitted, is_graded, assignment_type, is_excused, omit_from_final_grade)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, canvas_id) DO UPDATE SET
                  name=excluded.name,
                  category_id=excluded.category_id,
                  description=CASE WHEN ? THEN excluded.description ELSE assignments.description END,
                  due_at=excluded.due_at,
                  points_possible=excluded.points_possible,
                  score_received=CASE WHEN ? THEN excluded.score_received ELSE assignments.score_received END,
                  is_submitted=CASE WHEN ? THEN excluded.is_submitted ELSE assignments.is_submitted END,
                  is_graded=CASE WHEN ? THEN excluded.is_graded ELSE assignments.is_graded END,
                  is_excused=CASE WHEN ? THEN excluded.is_excused ELSE assignments.is_excused END,
                  omit_from_final_grade=CASE WHEN ? THEN excluded.omit_from_final_grade ELSE assignments.omit_from_final_grade END,
                  assignment_type=excluded.assignment_type
              `).run(
                asgLocalId,
                userId,
                courseLocalId,
                catLocalId,
                asg.id,
                asg.name,
                asg.description || "",
                asg.due_at || null,
                asg.points_possible ?? 0,
                scoreReceived,
                isSubmitted,
                isGraded,
                asgType,
                Number(assignmentStatus.isExcused || false),
                Number(assignmentStatus.omitFromFinalGrade || false),
                Number("description" in asg),
                asg.submission && "score" in asg.submission ? 1 : 0,
                "isSubmitted" in assignmentStatus ? 1 : 0,
                asg.submission && "score" in asg.submission ? 1 : 0,
                "isExcused" in assignmentStatus ? 1 : 0,
                "omitFromFinalGrade" in assignmentStatus ? 1 : 0
              );
              db.prepare("UPDATE assignments SET points_possible_known = ? WHERE canvas_id = ? AND course_id = ? AND user_id = ?").run(Number(asg.points_possible != null), asg.id, courseLocalId, userId);
              if ("description" in asg) {
                const saved = db.prepare("SELECT id FROM assignments WHERE user_id=? AND course_id=? AND canvas_id=?").get(userId, courseLocalId, asg.id) as { id: string } | undefined;
                if (saved) replaceAssignmentFileLinksSqlite(db, { userId, courseId: courseLocalId, courseCanvasId: c.id, domain,
                  assignments: [{ id: saved.id, description: asg.description || "" }] });
              }
            }
          }
        }
        db.prepare("UPDATE courses SET canvas_snapshot_domain=?,canvas_snapshot_connection=?,canvas_snapshot_at=? WHERE id=? AND user_id=?")
          .run(domain, canvasConnectionFingerprint(domain, token), new Date().toISOString(), courseLocalId, userId);
      })();
      await saveCanvasSyllabus(userId, courseLocalId, c.id, normalizeCanvasDomain(domain), c.syllabus_body);
      syncedCount++;
    } catch (err: any) {
      logCanvasSyncFailure(err, { userId, courseId: c.id, courseName: c.name, operation: "sqlite.course_snapshot" });
      errors.push(`Course ${c.name}: ${err instanceof CanvasApiError ? err.message : canvasPersistenceMessage(err)}`);
    }
  }

  // Fetch announcements
  try {
    const rawIds = coursesToSync.map((c) => c.id);
    const announcements = await fetchCanvasAnnouncements(rawIds, token, domain, deadline, errors);
    for (const ann of announcements) {
      const courseCanvasId = parseInt(ann.context_code.replace("course_", ""), 10);
      const courseRow = db.prepare("SELECT id FROM courses WHERE user_id = ? AND canvas_id = ?").get(userId, courseCanvasId) as { id: string } | undefined;
      if (courseRow) {
        db.prepare(`
          INSERT INTO announcements (id, user_id, course_id, canvas_id, title, message, posted_at, author_name)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, canvas_id) DO UPDATE SET
            title=excluded.title,
            message=excluded.message,
            posted_at=excluded.posted_at
        `).run(
          `ann-canvas-${ann.id}-${userId}`,
          userId,
          courseRow.id,
          ann.id,
          ann.title,
          ann.message.replace(/<[^>]*>?/gm, ""), // strip HTML tags
          ann.posted_at,
          ann.author?.display_name || "Course Instructor"
        );
      }
    }
  } catch (err: any) {
    logCanvasSyncFailure(err, { userId, operation: "sqlite.announcements" });
    errors.push(`Announcements: ${err instanceof CanvasApiError ? err.message : canvasPersistenceMessage(err)}`);
  }

  if (errors.length === 0) {
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO user_settings (user_id, last_synced_at, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_synced_at=excluded.last_synced_at, updated_at=excluded.updated_at
    `).run(userId, nowIso, nowIso);

    // Maintain legacy settings timestamp as well
    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('last_synced_at', ?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value
    `).run(nowIso);

  }
  return { syncedCoursesCount: syncedCount, savedCoursesCount, errors };
}

async function syncCanvasToPrisma(rawToken: string, domain: string, selectedCourseIds: number[] | undefined, userId: string, forceSync: boolean, selectionChanged: boolean): Promise<{ syncedCoursesCount: number; savedCoursesCount?: number; cached?: boolean; errors: string[] }> {
  const token = resolveToken(rawToken);
  const setting = await prisma.userSettings.findUnique({ where: { userId }, select: { lastSyncedAt: true } });
  if (!forceSync && !selectionChanged && setting?.lastSyncedAt && Date.now() - setting.lastSyncedAt.getTime() < 10 * 60 * 1000) return { syncedCoursesCount: 0, cached: true, errors: [] };
  const deadline = Date.now() + (forceSync ? 240_000 : 45_000);
  const errors: string[] = [];
  const allCourses = await fetchCanvasCourses(token, domain, deadline, errors);
  if (selectedCourseIds === undefined) await saveCanvasCourseSelection(userId, domain, allCourses.map(course => course.id));
  const coursesToSync = selectedCanvasCourses(allCourses, selectedCourseIds, errors);
  let syncedCoursesCount = 0;
  let savedCoursesCount = 0;
  for (let i = 0; i < coursesToSync.length; i++) {
    if (Date.now() >= deadline) { errors.push(`${coursesToSync.length - i} course(s) remain after the sync time limit. Retry to continue.`); break; }
    const c = coursesToSync[i];
    const context = { userId, courseId: c.id, courseName: c.name, operation: "course.upsert", resourceId: c.id, fields: {} as Record<string, number | string | boolean | null> };
    try {
      const canvasGrade = canvasCourseGrade(c);
      const courseData = { canvasParticipation: participationEvidence(c), code: c.course_code, name: c.name, term: c.term?.name || "Current Term", ...canvasGrade };
      context.fields = { codeBytes: Buffer.byteLength(c.course_code), nameBytes: Buffer.byteLength(c.name), termBytes: Buffer.byteLength(courseData.term) };
      // Resolve by Canvas identity AND owner. Existing/migrated local IDs are
      // retained and a different student can import the same Canvas course.
      const course = await prisma.course.upsert({
        where: { userId_canvasId: { userId, canvasId: c.id } }, update: courseData,
        create: { id: `course-canvas-${c.id}-${userId}`, userId, canvasId: c.id, color: COURSE_PALETTE[i % COURSE_PALETTE.length], ...courseData },
      });
      savedCoursesCount++;
      context.operation = "assignment_groups.fetch";
      const groups = await fetchCourseAssignmentGroups(c.id, token, domain, deadline);
      // Keep the complete gradebook snapshot atomic, but preserve the course
      // itself if its assignments are inaccessible or cannot be saved.
      await prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe("SELECT id FROM courses WHERE id=? AND user_id=? FOR UPDATE", course.id, userId);
        await saveCanvasGradebook(tx, userId, course.id, groups, (operation, resourceId, fields) => {
          context.operation = operation; context.resourceId = resourceId; context.fields = fields;
        }, { domain, courseCanvasId: c.id });
        await tx.$executeRawUnsafe("UPDATE courses SET canvas_snapshot_domain=?,canvas_snapshot_connection=?,canvas_snapshot_at=? WHERE id=? AND user_id=?",
          domain, canvasConnectionFingerprint(domain, token), new Date(), course.id, userId);
        context.operation = "gradebook.transaction.commit";
      }, { maxWait: 5_000, timeout: Math.max(1, Math.min(30_000, deadline - Date.now())) });
      context.operation = "syllabus.save"; context.resourceId = c.id;
      context.fields = { syllabusBytes: Buffer.byteLength(c.syllabus_body || "") };
      await saveCanvasSyllabus(userId, course.id, c.id, normalizeCanvasDomain(domain), c.syllabus_body);
      syncedCoursesCount++;
    } catch (error) {
      logCanvasSyncFailure(error, context);
      errors.push(`Course ${c.name}: ${error instanceof CanvasApiError ? error.message : canvasPersistenceMessage(error)}`);
    }
  }
  const announcements = await fetchCanvasAnnouncements(coursesToSync.map((c) => c.id), token, domain, deadline, errors);
  for (const ann of announcements) {
    const canvasId = Number(ann.context_code.replace("course_", ""));
    try {
      const course = await prisma.course.findUnique({ where: { userId_canvasId: { userId, canvasId } } });
      if (!course) continue;
      const data = { title: ann.title, message: ann.message.replace(/<[^>]*>?/gm, ""), postedAt: new Date(ann.posted_at), authorName: ann.author?.display_name || "Course Instructor" };
      await prisma.announcement.upsert({ where: { userId_canvasId: { userId, canvasId: ann.id }, courseId: course.id }, update: data, create: { id: `ann-canvas-${ann.id}-${userId}`, userId, courseId: course.id, canvasId: ann.id, ...data } });
    } catch (error) {
      logCanvasSyncFailure(error, { userId, courseId: canvasId, resourceId: ann.id, operation: "announcement.upsert", fields: { titleBytes: Buffer.byteLength(ann.title), messageBytes: Buffer.byteLength(ann.message) } });
      errors.push(`Announcements for course ${canvasId}: ${canvasPersistenceMessage(error)}`);
    }
  }
  if (errors.length === 0) await prisma.userSettings.upsert({ where: { userId }, update: { lastSyncedAt: new Date(), appMode: "live" }, create: { userId, lastSyncedAt: new Date(), appMode: "live" } });
  return { syncedCoursesCount, savedCoursesCount, errors };
}

/** Deliberate, bounded own-submission read. No list-all-students, quiz answers,
 * submission bodies, attachments or read_status requests are issued. */
export async function fetchCanvasAcademicEvidence(courseId: number, assignmentId: number, rawToken: string, domain: string, expected?: { name: string; description: string; dueAt: string | null }) {
  if (![courseId,assignmentId].every(value => Number.isSafeInteger(value) && value > 0)) throw new CanvasApiError("Choose a current Canvas assignment",400);
  const base = normalizeCanvasDomain(domain), token = resolveToken(rawToken), deadline = Date.now() + 30000;
  async function get(path: string): Promise<unknown> {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new CanvasApiError("Canvas feedback timed out",504);
    let response: Response;
    try { response = await fetch(base + path, { headers: canvasHeaders(token), redirect: "error", signal: AbortSignal.timeout(Math.min(12000,remaining)) }); }
    catch { throw new CanvasApiError("Canvas feedback could not be reached",504); }
    if (!response.ok) { await response.body?.cancel(); throw new CanvasApiError("Canvas feedback is unavailable",response.status); }
    if (!response.body) throw new CanvasApiError("Canvas returned no feedback response",502);
    const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
    try {
      for (;;) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.byteLength;
        if (size > 256000) { await reader.cancel(); throw new CanvasApiError("Canvas feedback exceeds preview bounds",502); }
        chunks.push(chunk.value);
      }
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch (error) { if (error instanceof CanvasApiError) throw error; throw new CanvasApiError("Canvas returned invalid feedback",502); }
    finally { reader.releaseLock(); }
  }
  const [user, assignment] = await Promise.all([get("/api/v1/users/self"),get(`/api/v1/courses/${courseId}/assignments/${assignmentId}`)]);
  if (expected && (!assignment || typeof assignment !== "object" || !("name" in assignment) || assignment.name !== expected.name ||
    !("description" in assignment) || (assignment.description || "") !== expected.description || !("due_at" in assignment) ||
    (assignment.due_at ? new Date(String(assignment.due_at)).toISOString() : null) !== expected.dueAt)) throw new CanvasApiError("Sync changed assignment details before refreshing feedback",409);
  if (!user || typeof user !== "object" || !("id" in user) || !Number.isSafeInteger(user.id) || Number(user.id) <= 0) throw new CanvasApiError("Canvas returned an invalid identity",502);
  const submission = await get(`/api/v1/courses/${courseId}/assignments/${assignmentId}/submissions/${user.id}?include[]=submission_comments&include[]=rubric_assessment&include[]=visibility`);
  const snapshot = parseCanvasAcademicEvidence(user,assignment,submission,{courseId,assignmentId,domain:base});
  if (!snapshot) throw new CanvasApiError("Canvas feedback is hidden, changed or unsupported",403);
  return snapshot;
}
