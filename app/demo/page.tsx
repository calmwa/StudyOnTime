import Link from "next/link";
import { DemoLogin } from "@/components/DemoLogin";
import { DEMO_PASSWORD, DEMO_USERNAME } from "@/lib/public-demo-session";

export default function DemoPage() {
  return <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-12">
    <Link href="/welcome" className="text-sm text-emerald-300">← Study On Time</Link>
    <h1 className="mt-8 text-3xl font-bold">Explore the demo</h1>
    <p className="mt-3 leading-relaxed text-gray-400">Try sample courses, deadlines, study plans, and grade simulations. Everything here is fictional; your changes reset when you refresh.</p>
    <div className="my-6 rounded-xl border border-border bg-surface p-4 text-sm"><p>Username: <code className="font-bold text-emerald-300">{DEMO_USERNAME}</code></p><p className="mt-2">Password: <code className="font-bold text-emerald-300">{DEMO_PASSWORD}</code></p></div>
    <DemoLogin />
    <p className="mt-6 text-sm text-gray-400">To connect Canvas and use AI study tools, <Link href="/sign-up" className="text-emerald-300 underline">create your own account</Link>.</p>
  </main>;
}
