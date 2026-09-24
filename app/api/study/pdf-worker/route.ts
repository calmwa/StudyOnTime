import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    requireTenantUserId(request);
    const require = createRequire(`${process.cwd()}/package.json`);
    const worker = await readFile(require.resolve("pdfjs-dist/build/pdf.worker.min.mjs"), "utf8");
    return new Response(worker, { headers: { "Content-Type": "text/javascript", "Cache-Control": "private, no-store" } });
  } catch (error) { return authErrorResponse(error) || Response.json({ error: "Viewer unavailable" }, { status: 503 }); }
}
