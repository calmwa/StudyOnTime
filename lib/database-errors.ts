const unavailableCodes = new Set(["P1000", "P1001", "P1002", "P1003", "P1008", "P1011", "P1017", "P2024", "P2037"]);
const connectionCodes = new Set(["1040", "1042", "1043", "1044", "1045", "1049", "1203", "2002", "2003", "2006", "2013", "45001", "45009", "45012", "45028"]);

/** Prisma wraps MariaDB connection failures as P2010, with the driver code in meta. */
export function databaseErrorResponse(error: unknown): Response | null {
  if (!error || typeof error !== "object") return null;
  const failure = error as { code?: unknown; meta?: { code?: unknown } };
  if (failure.code === "P2021" || failure.code === "P2022") {
    return Response.json({ success: false, code: "DATABASE_SCHEMA_MISMATCH", error: "The site's database needs an update. Please contact the site administrator." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const unavailable = unavailableCodes.has(String(failure.code)) ||
    (failure.code === "P2010" && connectionCodes.has(String(failure.meta?.code)));
  if (!unavailable) return null;

  // Never send SQL, connection credentials, or the internal driver message to the browser.
  return Response.json({
    success: false,
    code: "DATABASE_UNAVAILABLE",
    error: "The app cannot reach its database right now. Please try again shortly. If this continues, contact support.",
  }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } });
}
