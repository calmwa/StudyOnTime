import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE, verifyDemoSession } from "@/lib/public-demo-session";
import { createPublicDemoCourses } from "@/lib/public-demo-data";
import { DemoWorkspace } from "@/components/DemoWorkspace";

export default async function DemoPreviewPage() {
  if (!verifyDemoSession((await cookies()).get(DEMO_COOKIE)?.value)) redirect("/demo");
  return <DemoWorkspace initialCourses={createPublicDemoCourses()} />;
}
