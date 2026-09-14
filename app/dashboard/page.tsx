import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import Dashboard from "@/components/Dashboard";

export default async function DashboardPage() {
  if (!getSession(new Request("http://app.internal", { headers: await headers() }))) redirect("/sign-in");
  return <Dashboard />;
}
