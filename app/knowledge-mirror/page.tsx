import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { knowledgeMirrorEnabled } from "@/lib/knowledge-mirror-release";
import { KnowledgeMirror } from "@/components/KnowledgeMirror";
export default async function KnowledgeMirrorPage({ searchParams }: { searchParams: Promise<{ courseId?: string; assignment?: string }> }) {
  if (!knowledgeMirrorEnabled()) notFound();
  if (!getSession(new Request("http://app.internal", { headers: await headers() }))) redirect("/");
  const params = await searchParams;
  return <KnowledgeMirror initialCourseId={typeof params.courseId === "string" ? params.courseId : ""} initialAssignmentId={typeof params.assignment === "string" ? params.assignment : ""} />;
}
