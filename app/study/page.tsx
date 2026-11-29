import { knowledgeMirrorEnabled } from "@/lib/knowledge-mirror-release";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { studyBuddyEnabled } from "@/lib/study-buddy-release";
import { CourseStudyWorkspace } from "@/components/CourseStudyWorkspace";
import { StudyWorkspace } from "@/components/StudyWorkspace";
export default async function StudyPage({ searchParams }: { searchParams: Promise<{ assignment?: string; concept?: string; course?: string }> }) {
  if (!studyBuddyEnabled()) notFound();
  if (!getSession(new Request("http://app.internal", { headers: await headers() }))) redirect("/");
  const { assignment, concept, course } = await searchParams;
  if (!assignment && typeof course === "string" && course) return <CourseStudyWorkspace key={course} courseId={course} />;
  if (typeof assignment !== "string" || !assignment) return <main className="p-8"><h1>Study Buddy</h1><p>Open an assignment and choose Study this assignment.</p><Link href="/" className="underline">Return to dashboard</Link></main>;
  return <StudyWorkspace key={assignment} assignmentId={assignment} knowledgeEnabled={knowledgeMirrorEnabled()} conceptId={knowledgeMirrorEnabled() && typeof concept === "string" ? concept : undefined} />;
}
