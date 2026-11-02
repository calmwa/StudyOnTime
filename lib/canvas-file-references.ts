import { createHash } from "node:crypto";

export const MAX_ASSIGNMENT_FILE_LINKS = 50;
export interface CanvasFileReference { canvasFileId: number; upstreamReference: string; }

export function assignmentInstructionsHash(description: string, domain: string, courseCanvasId: number): string {
  return createHash("sha256").update(JSON.stringify(["assignment-links-v1", domain, courseCanvasId, description])).digest("hex");
}

function decodeAttribute(value: string): string {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, entity => {
    const named: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">" };
    if (entity[1] !== "#") return named[entity.toLowerCase()] || entity;
    const code = entity[2].toLowerCase() === "x" ? parseInt(entity.slice(3, -1), 16) : parseInt(entity.slice(2, -1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

/** Extract references only; never fetch an instructor-provided URL. A link is
 * association evidence, not proof of access or a requirement to read the file. */
export function canvasAssignmentFileReferences(description: string, domain: string, courseCanvasId: number): CanvasFileReference[] {
  let base: URL;
  try { base = new URL(domain); } catch { return []; }
  if (base.protocol !== "https:" || base.origin !== domain || !Number.isSafeInteger(courseCanvasId) || courseCanvasId < 1) return [];
  // Bound work; oversized/unsupported instruction bodies produce no associations.
  if (description.length > 200_000) return [];
  const html = description.replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ");
  const references = new Map<number, CanvasFileReference>();
  for (const match of html.matchAll(/<a\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)) {
    const attributes = [...match[0].slice(2, -1).matchAll(/([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s'"=<>`]+)))?/g)];
    const hrefs = attributes.filter(attribute => attribute[1].toLowerCase() === "href");
    if (hrefs.length !== 1) continue;
    const href = decodeAttribute(hrefs[0][2] ?? hrefs[0][3] ?? hrefs[0][4] ?? "").trim();
    if (!href || /[\u0000-\u0020\\]/.test(href)) continue;
    if (/\/(?:\.|%2e){1,2}(?:\/|$)/i.test(href.split(/[?#]/, 1)[0])) continue;
    let url: URL;
    try { url = new URL(href, domain); } catch { continue; }
    if (url.origin !== domain || url.username || url.password) continue;
    const file = /^\/(?:api\/v1\/)?(?:courses\/(\d+)\/)?files\/(\d+)(?:\/(?:download|preview))?\/?$/.exec(url.pathname);
    if (!file || (file[1] && Number(file[1]) !== courseCanvasId)) continue;
    const canvasFileId = Number(file[2]);
    // Canvas file IDs currently use the existing signed-Int storage contract.
    if (!Number.isSafeInteger(canvasFileId) || canvasFileId < 1 || canvasFileId > 2_147_483_647) continue;
    references.set(canvasFileId, { canvasFileId, upstreamReference: `/courses/${courseCanvasId}/files/${canvasFileId}` });
    if (references.size === MAX_ASSIGNMENT_FILE_LINKS) break;
  }
  return [...references.values()];
}
