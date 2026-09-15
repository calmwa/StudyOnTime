type SyncContext = {
  userId: string;
  operation: string;
  courseId?: number;
  courseName?: string;
  resourceId?: number;
  fields?: Record<string, number | string | boolean | null>;
};

/** Deliberately omit raw exceptions: Prisma messages can embed SQL and values. */
export function logCanvasSyncFailure(error: unknown, context: SyncContext) {
  const failure = error as { name?: unknown; code?: unknown; meta?: Record<string, unknown> } | null;
  const identifier = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_. ()-]{1,150}$/.test(value) ? value : undefined;
  const meta: Record<string, unknown> = {};
  for (const key of ["modelName", "column", "column_name", "field_name", "code", "constraint"]) {
    const value = identifier(failure?.meta?.[key]);
    if (value) meta[key] = value;
  }
  const target = failure?.meta?.target;
  if (Array.isArray(target)) meta.target = target.map(identifier).filter(Boolean);
  else if (identifier(target)) meta.target = target;
  console.error("Canvas sync failure", JSON.stringify({ ...context, courseName: context.courseName?.slice(0, 300), errorName: identifier(failure?.name), code: identifier(failure?.code), meta }));
}

export function canvasPersistenceMessage(error: unknown): string {
  const failure = error as { code?: string; meta?: { code?: string } } | null;
  const code = failure?.code;
  const mysqlCode = code === "P2010" ? String(failure?.meta?.code) : "";
  if (code === "P2021" || code === "P2022" || ["1054", "1146"].includes(mysqlCode)) return "The site's database needs an update. Contact the site administrator, then retry sync.";
  if (code === "P2002" || mysqlCode === "1062") return "A saved Canvas resource conflicts with this import. Please retry; contact support if it continues.";
  if (code === "P2000" || mysqlCode === "1406") return "Course content exceeds a database field limit. Contact support; existing assignment data was kept.";
  if (code === "P2028" || code === "P2024") return "Saving this course timed out. Existing assignment data was kept; retry sync.";
  return "Unable to save this Canvas resource. Existing data was kept; retry sync.";
}
