import type { NextRequest } from "next/server";
import { serve } from "inngest/next";
import { inngest, inngestConfigured } from "@/lib/inngest/client";
import { importCourseMaterials, reconcileImports, indexStudyMaterial, reconcileStudyIndexes, reconcileUsage } from "@/lib/inngest/study-functions";
import { extractKnowledge, reconcileKnowledge } from "@/lib/inngest/knowledge-functions";
import { knowledgeMirrorEnabled } from "@/lib/knowledge-mirror-release";

export const maxDuration = 120;
const handlers = serve({ client: inngest, functions: [importCourseMaterials,reconcileImports,indexStudyMaterial,reconcileStudyIndexes,reconcileUsage,...(knowledgeMirrorEnabled() ? [extractKnowledge,reconcileKnowledge] : [])] });
function unavailable() { return Response.json({ error: "Background imports unavailable" }, { status: 404 }); }
// Worker calls use Inngest signature verification, not a student's browser session.
export async function GET(request: NextRequest, context: unknown) {
  return inngestConfigured() ? handlers.GET(request,context) : unavailable();
}
export async function POST(request: NextRequest, context: unknown) {
  if (!inngestConfigured()) return unavailable();
  if (process.env.NODE_ENV === "production" && !request.headers.get("x-inngest-signature")) return Response.json({ error: "Worker signature required" }, { status: 401 });
  return handlers.POST(request,context);
}
export async function PUT(request: NextRequest, context: unknown) {
  if (!inngestConfigured()) return unavailable();
  if (process.env.NODE_ENV === "production" && !request.headers.get("x-inngest-signature")) return Response.json({ error: "Worker signature required" }, { status: 401 });
  return handlers.PUT(request,context);
}
