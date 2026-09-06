import { getDb, DEFAULT_USER_ID } from "./db";
import { decryptToken, hashFile } from "./crypto";
import { isMysqlConfigured, prisma } from "./prisma";

export interface CanvasUser {
  id: number;
  name: string;
  short_name: string;
  primary_email: string;
  avatar_image_url?: string;
}

export interface CanvasCourse {
  id: number;
  name: string;
  course_code: string;
  enrollment_term_id?: number;
  term?: { name: string };
  enrollments?: { type: string; computed_current_score?: number; computed_current_grade?: string }[];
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
  submission?: {
    score?: number;
    workflow_state?: string;
    submitted_at?: string;
    graded_at?: string;
  };
}

export interface CanvasAnnouncement {
  id: number;
  title: string;
  message: string;
  posted_at: string;
  author?: { display_name: string };
  context_code: string;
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
  return `https://${hostname}`;
}

function canvasHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, Accept: "application/json" };
}

function nextLink(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(",")) {
    const match = part.match(/^\s*<([^>]+)>\s*;\s*rel=(?:"next"|next)(?:\s*;.*)?$/i);
    if (match) return match[1];
  }
}

async function errorMessage(res: Response): Promise<string> {
  const status = `${res.status}${res.statusText ? ` ${res.statusText}` : ""}`;
  try {
    const payload: unknown = await res.json();
    if (payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string") {
      return `${status}: ${payload.message.slice(0, 300)}`;
    }
  } catch {
    // Canvas error pages are not guaranteed to be JSON.
  }
  return status;
}

async function fetchCanvasPages<T>(initialUrl: string, token: string, resource: string): Promise<T[]> {
  const origin = new URL(initialUrl).origin;
  const visited = new Set<string>();
  const results: T[] = [];
  let url: string | undefined = initialUrl;

  while (url) {
    if (visited.size >= 100) throw new CanvasApiError(`Canvas returned too many pages for ${resource}.`, 502);
    const parsed = new URL(url);
    if (parsed.origin !== origin || !parsed.pathname.startsWith("/api/v1/")) {
      throw new CanvasApiError(`Canvas returned an unsafe pagination link for ${resource}.`, 502);
    }
    if (visited.has(url)) throw new CanvasApiError(`Canvas returned a pagination loop for ${resource}.`, 502);
    visited.add(url);

    const res = await fetch(url, { headers: canvasHeaders(token), redirect: "error", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new CanvasApiError(`Failed to fetch ${resource} (${await errorMessage(res)})`, res.status);
    let payload: unknown;
    try {
      payload = await res.json();
    } catch {
      throw new CanvasApiError(`Canvas returned invalid JSON for ${resource}.`, 502);
    }
    if (!Array.isArray(payload)) throw new CanvasApiError(`Canvas returned an invalid response for ${resource}.`, 502);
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
    return { success: false, error: `Connection failed: ${err?.message || "Network error"}` };
  }
}

/**
 * Fetches all active courses for the authenticated user
 */
export async function fetchCanvasCourses(
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN
): Promise<CanvasCourse[]> {
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const courses = await fetchCanvasPages<CanvasCourse>(`${base}/api/v1/courses?enrollment_state=active&include[]=total_scores&include[]=term&per_page=100`, token, "Canvas courses");
  return courses.filter((c) => c && typeof c.id === "number" && typeof c.name === "string" && typeof c.course_code === "string");
}

/**
 * Fetches assignment groups (categories) and assignments with student scores for a given course
 */
export async function fetchCourseAssignmentGroups(
  courseId: number,
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN
): Promise<CanvasAssignmentGroup[]> {
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const url = `${base}/api/v1/courses/${courseId}/assignment_groups?include[]=assignments&include[]=submission&per_page=100`;

  const groups = await fetchCanvasPages<CanvasAssignmentGroup>(url, token, `assignment groups for course ${courseId}`);
  return groups.filter((group) => group && typeof group.id === "number" && typeof group.name === "string" && typeof group.group_weight === "number");
}

/**
 * Fetches announcements for a list of course IDs
 */
export async function fetchCanvasAnnouncements(
  courseIds: number[],
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN
): Promise<CanvasAnnouncement[]> {
  if (courseIds.length === 0) return [];
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const announcements: CanvasAnnouncement[] = [];
  // Bound URL size for users enrolled in unusually large numbers of courses.
  for (let offset = 0; offset < courseIds.length; offset += 50) {
    const params = new URLSearchParams({ per_page: "100" });
    for (const id of courseIds.slice(offset, offset + 50)) params.append("context_codes[]", `course_${id}`);
    announcements.push(...await fetchCanvasPages<CanvasAnnouncement>(
      `${base}/api/v1/announcements?${params.toString()}`,
      token,
      "Canvas announcements"
    ));
  }
  return announcements.filter((item) => item && typeof item.id === "number" && typeof item.title === "string" && typeof item.context_code === "string");
}

/**
 * Fetches course files (syllabi, slides, PDFs) for automated ingestion
 */
export async function fetchCanvasCourseFiles(
  courseId: number,
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN
): Promise<CanvasFile[]> {
  const token = resolveToken(rawToken);
  const base = normalizeCanvasDomain(domain);
  const url = `${base}/api/v1/courses/${courseId}/files?sort=updated_at&order=desc&per_page=50`;

  const files = await fetchCanvasPages<CanvasFile>(url, token, `files for course ${courseId}`);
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
export async function syncCanvasToDatabase(
  rawToken: string,
  domain: string = DEFAULT_UNCC_DOMAIN,
  selectedCourseIds?: number[],
  userId: string = DEFAULT_USER_ID,
  forceSync: boolean = false
): Promise<{ syncedCoursesCount: number; cached?: boolean; errors: string[] }> {
  if (isMysqlConfigured()) return syncCanvasToPrisma(rawToken, domain, selectedCourseIds, userId, forceSync);
  const db = getDb();
  const token = resolveToken(rawToken);

  // 1. Just-In-Time (JIT) Sync Check
  if (!forceSync) {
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

  const allCourses = await fetchCanvasCourses(token, domain);
  // Omitted selection means all courses; an explicit empty selection means none.
  const coursesToSync = selectedCourseIds === undefined
    ? allCourses
    : allCourses.filter((c) => selectedCourseIds.includes(c.id));

  const errors: string[] = [];
  let syncedCount = 0;

  for (let i = 0; i < coursesToSync.length; i++) {
    const c = coursesToSync[i];
    try {
      const courseLocalId = `course-canvas-${c.id}-${userId}`;
      const color = COURSE_PALETTE[i % COURSE_PALETTE.length];
      const termName = c.term?.name || "Current Term";

      // Upsert Course (Tenant-scoped)
      db.prepare(`
        INSERT INTO courses (id, user_id, canvas_id, code, name, term, color)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, canvas_id) DO UPDATE SET
          code=excluded.code,
          name=excluded.name,
          term=excluded.term
      `).run(courseLocalId, userId, c.id, c.course_code, c.name, termName, color);

      // Fetch assignment groups
      const groups = await fetchCourseAssignmentGroups(c.id, token, domain);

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
            const isSubmitted = asg.submission?.submitted_at ? 1 : 0;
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
              INSERT INTO assignments (id, user_id, course_id, category_id, canvas_id, name, description, due_at, points_possible, score_received, is_submitted, is_graded, assignment_type)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(user_id, canvas_id) DO UPDATE SET
                name=excluded.name,
                category_id=excluded.category_id,
                due_at=excluded.due_at,
                points_possible=excluded.points_possible,
                score_received=excluded.score_received,
                is_submitted=excluded.is_submitted,
                is_graded=excluded.is_graded,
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
              asg.points_possible !== undefined && asg.points_possible !== null ? asg.points_possible : 100,
              scoreReceived,
              isSubmitted,
              isGraded,
              asgType
            );
          }
        }
      }

      syncedCount++;
    } catch (err: any) {
      errors.push(`Course ${c.name}: ${err?.message || "Failed to sync"}`);
    }
  }

  // Fetch announcements
  try {
    const rawIds = coursesToSync.map((c) => c.id);
    const announcements = await fetchCanvasAnnouncements(rawIds, token, domain);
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
    errors.push(`Announcements: ${err?.message}`);
  }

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

  return { syncedCoursesCount: syncedCount, errors };
}

async function syncCanvasToPrisma(rawToken: string, domain: string, selectedCourseIds: number[] | undefined, userId: string, forceSync: boolean): Promise<{ syncedCoursesCount: number; cached?: boolean; errors: string[] }> {
  const token = resolveToken(rawToken);
  const setting = await prisma.userSettings.findUnique({ where: { userId }, select: { lastSyncedAt: true } });
  if (!forceSync && setting?.lastSyncedAt && Date.now() - setting.lastSyncedAt.getTime() < 10 * 60 * 1000) return { syncedCoursesCount: 0, cached: true, errors: [] };
  const allCourses = await fetchCanvasCourses(token, domain);
  const coursesToSync = selectedCourseIds === undefined ? allCourses : allCourses.filter((c) => selectedCourseIds.includes(c.id));
  const errors: string[] = []; let syncedCoursesCount = 0;
  for (let i = 0; i < coursesToSync.length; i++) {
    const c = coursesToSync[i]; const courseLocalId = `course-canvas-${c.id}-${userId}`;
    try {
      const course = await prisma.course.upsert({ where: { id: courseLocalId }, update: { canvasId: c.id, code: c.course_code, name: c.name, term: c.term?.name || "Current Term" }, create: { id: courseLocalId, userId, canvasId: c.id, code: c.course_code, name: c.name, term: c.term?.name || "Current Term", color: COURSE_PALETTE[i % COURSE_PALETTE.length] } });
      const groups = await fetchCourseAssignmentGroups(c.id, token, domain);
      for (const group of groups) {
        const categoryId = `cat-canvas-${group.id}-${userId}`;
        await prisma.assignmentCategory.upsert({ where: { id: categoryId }, update: { name: group.name, weight: group.group_weight || 0 }, create: { id: categoryId, userId, courseId: course.id, canvasId: group.id, name: group.name, weight: group.group_weight || 0 } });
        for (const asg of group.assignments || []) {
          const name = asg.name.toLowerCase(); const assignmentType = name.includes("exam") || name.includes("midterm") || name.includes("final") ? "exam" : name.includes("quiz") ? "quiz" : name.includes("project") ? "project" : name.includes("reading") || name.includes("critique") ? "reading" : "assignment";
          await prisma.assignment.upsert({ where: { id: `asg-canvas-${asg.id}-${userId}` }, update: { name: asg.name, description: asg.description || "", categoryId, dueAt: asg.due_at ? new Date(asg.due_at) : null, pointsPossible: asg.points_possible ?? 100, scoreReceived: asg.submission?.score ?? null, isSubmitted: Boolean(asg.submission?.submitted_at), isGraded: asg.submission?.score != null, assignmentType }, create: { id: `asg-canvas-${asg.id}-${userId}`, userId, courseId: course.id, categoryId, canvasId: asg.id, name: asg.name, description: asg.description || "", dueAt: asg.due_at ? new Date(asg.due_at) : null, pointsPossible: asg.points_possible ?? 100, scoreReceived: asg.submission?.score ?? null, isSubmitted: Boolean(asg.submission?.submitted_at), isGraded: asg.submission?.score != null, assignmentType } });
        }
      }
      syncedCoursesCount++;
    } catch (error) { errors.push(`Course ${c.name}: ${error instanceof Error ? error.message : "Failed to sync"}`); }
  }
  try {
    const announcements = await fetchCanvasAnnouncements(coursesToSync.map((c) => c.id), token, domain);
    for (const ann of announcements) {
      const canvasId = Number(ann.context_code.replace("course_", "")); const course = await prisma.course.findFirst({ where: { userId, canvasId } }); if (!course) continue;
      await prisma.announcement.upsert({ where: { id: `ann-canvas-${ann.id}-${userId}` }, update: { title: ann.title, message: ann.message.replace(/<[^>]*>?/gm, ""), postedAt: new Date(ann.posted_at), authorName: ann.author?.display_name || "Course Instructor" }, create: { id: `ann-canvas-${ann.id}-${userId}`, userId, courseId: course.id, canvasId: ann.id, title: ann.title, message: ann.message.replace(/<[^>]*>?/gm, ""), postedAt: new Date(ann.posted_at), authorName: ann.author?.display_name || "Course Instructor" } });
    }
  } catch (error) { errors.push(`Announcements: ${error instanceof Error ? error.message : "Failed to sync"}`); }
  await prisma.userSettings.upsert({ where: { userId }, update: { lastSyncedAt: new Date(), appMode: "live" }, create: { userId, lastSyncedAt: new Date(), appMode: "live" } });
  return { syncedCoursesCount, errors };
}
