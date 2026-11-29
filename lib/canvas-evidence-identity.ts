import { createHash } from "node:crypto";

/** Server-only connection identity. Never expose token-derived fingerprints in
 * course responses, model input or diagnostics. Rotation requires a new sync. */
export const canvasConnectionFingerprint = (domain: string, token: string) =>
  createHash("sha256").update(JSON.stringify(["canvas-evidence-connection-v1", domain, token])).digest("hex");
