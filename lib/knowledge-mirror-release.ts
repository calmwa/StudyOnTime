import { studyBuddyEnabled } from "./study-buddy-release";
export const knowledgeMirrorEnabled = () => process.env.KNOWLEDGE_MIRROR_ENABLED === "true" && studyBuddyEnabled();
export function knowledgeMirrorUnavailable() {
  return knowledgeMirrorEnabled() ? null : Response.json({ error: "Knowledge Mirror is not available in this release." }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
