import { headers } from "next/headers";
import { notFound,redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { knowledgeMirrorEnabled } from "@/lib/knowledge-mirror-release";
import { practiceOwnerAllowed } from "@/lib/knowledge-mirror-practice-review";
import { KnowledgePracticeReview } from "@/components/KnowledgePracticeReview";
export default async function PracticeReviewPage() {
 if(!knowledgeMirrorEnabled())notFound();
 const session=getSession(new Request("http://app.internal",{headers:await headers()}));
 if(!session)redirect("/");
 if(!practiceOwnerAllowed(session.userId))notFound();
 return <KnowledgePracticeReview />;
}
