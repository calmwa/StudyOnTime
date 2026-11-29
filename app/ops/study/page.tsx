import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { studyBuddyEnabled } from "@/lib/study-buddy-release";
import { StudyOperations } from "@/components/StudyOperations";
export default async function StudyOperationsPage() {
  if (!studyBuddyEnabled()) notFound();
  const session = getSession(new Request("http://app.internal", {headers:await headers()}));
  if (!session) redirect("/");
  const owner = process.env.STUDY_OPERATOR_USER_ID?.trim() || process.env.KNOWLEDGE_PRACTICE_OWNER_ID?.trim();
  if (!owner || session.userId !== owner) notFound();
  return <StudyOperations />;
}
