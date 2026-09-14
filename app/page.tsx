import { headers } from "next/headers";
import { getSession } from "@/lib/auth";
import Dashboard from "@/components/Dashboard";
import { Welcome } from "@/components/Welcome";

export default async function HomePage() {
  const session = getSession(new Request("http://app.internal", { headers: await headers() }));
  return session ? <Dashboard /> : <Welcome />;
}
