/** Public build-time switch: Study Buddy remains paused until explicitly released. */
export function studyBuddyEnabled(): boolean {
  const override = process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED;
  if (override === "true") return true;
  if (override === "false") return false;
  return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
}

export function studyBuddyUnavailable(): Response | null {
  return studyBuddyEnabled() ? null : Response.json({ error: "Study Buddy is not available in this release." }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
