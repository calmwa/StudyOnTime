import Link from "next/link";
import { BookOpen, CalendarDays, GraduationCap, Timer } from "lucide-react";

export function Welcome() {
  return <div className="min-h-screen bg-background">
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
      <Link href="/" className="flex items-center gap-2 font-bold text-lg"><GraduationCap className="text-emerald-400" />Study On Time</Link>
      <nav aria-label="Account navigation" className="flex items-center gap-5 text-sm"><Link href="/sign-in" className="text-gray-200 hover:text-emerald-300">Log in</Link><Link href="/sign-up" className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-black hover:bg-emerald-400">Create account</Link></nav>
    </header>
    <main className="mx-auto max-w-6xl px-6 pb-16 pt-14 sm:pt-24">
      <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">Your academic workspace</p><h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-6xl">Know what’s due.<br />Make time to learn.</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-gray-400">Bring your Canvas courses, deadlines, and study plans together. See what needs attention and turn each assignment into a manageable next step.</p>
        <div className="mt-8 flex flex-wrap gap-4"><Link href="/sign-up" className="rounded-xl bg-emerald-500 px-6 py-3 font-semibold text-black hover:bg-emerald-400">Get started</Link><Link href="/sign-in" className="rounded-xl border border-border px-6 py-3 font-semibold hover:bg-surface">Log in to your workspace</Link></div>
        <p className="mt-4 text-sm text-gray-400">Create an account, then connect your school’s Canvas. Your workspace starts with your own courses.</p>
      </div>
      <div className="mt-16 grid gap-5 md:grid-cols-3">
        {[{ Icon: CalendarDays, title: "Stay ahead of deadlines", text: "See upcoming and overdue work, points, and assignment requirements in one place." }, { Icon: Timer, title: "Plan focused study", text: "Break your workload into study sessions with clear time estimates." }, { Icon: BookOpen, title: "Understand your progress", text: "Review grade standings and explore how upcoming assignments could affect your results." }].map(({ Icon, title, text }) => <section key={title} className="rounded-2xl border border-border bg-surface p-6"><Icon className="h-6 w-6 text-emerald-400" /><h2 className="mt-4 font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-gray-400">{text}</p></section>)}
      </div>
      <section className="mt-10 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-blue-500/20 bg-blue-500/5 p-6"><div><h2 className="font-semibold">Take a look before connecting Canvas</h2><p className="mt-2 text-sm text-gray-400">Explore a separate demo workspace with fictional courses and assignments.</p></div><Link href="/demo" className="rounded-lg border border-blue-400/30 px-5 py-3 text-sm font-semibold text-blue-200 hover:bg-blue-500/10">Try the demo</Link></section>
    </main>
    <footer className="mx-auto flex max-w-6xl flex-wrap gap-6 px-6 pb-8 text-sm text-gray-400"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/support">Support</Link></footer>
  </div>;
}
