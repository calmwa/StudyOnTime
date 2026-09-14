import Link from "next/link";
import { ArrowLeft, BookOpen, AlertTriangle } from "lucide-react";

export const metadata = {
  title: "Terms of Service | Study On Time",
  description: "Terms of service and acceptable use for Study On Time.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background text-gray-100 selection:bg-emerald-500/30 selection:text-emerald-300">
      <header className="border-b border-border bg-background/95 backdrop-blur-xl sticky top-0 z-40">
        <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-gray-400 hover:text-emerald-300 transition-colors">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>
          <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Legal Notice</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-300">Draft Notice & Owner Review Required</p>
            <p className="text-xs text-amber-200/90">
              This document represents a provisional operational terms document. Final legal terms must be formally reviewed and approved by the site owner and legal counsel prior to commercial use.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Terms of Service</h1>
          <p className="text-sm text-gray-400">Effective date: Initial Production Release &bull; Study On Time</p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5 text-sm text-gray-300">
          <p className="font-medium text-white">Non-Affiliation Statement</p>
          <p className="mt-1 text-xs text-gray-400">
            Study On Time is an independent product and is not affiliated with or endorsed by Instructure or Canvas.
          </p>
        </div>

        <article className="prose prose-invert max-w-none space-y-6 text-sm leading-relaxed text-gray-300">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">1. Description of Service</h2>
            <p>
              Study On Time provides students with personal study scheduling, assignment workload visualization, What-If grade projection simulations, and AI-assisted document review grounded in course materials.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">2. Academic Integrity & Responsible Use</h2>
            <p>
              Students are responsible for complying with the honor codes, student codes of conduct, and academic integrity policies of their respective universities or educational institutions. Study On Time is an organization and study preparation tool; it should never be used in a manner that violates institutional policies or course guidelines.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">3. Estimates & No Official Record Disclaimer</h2>
            <p className="text-gray-300">
              Grade calculations, &ldquo;What-If&rdquo; simulations, remaining required score calculations, and daily study plans provided by the application are estimates designed for personal study planning only. They do not constitute official university grades, transcripts, or academic records. Always verify authoritative grades, assignment deadlines, and submission requirements directly within your institution&rsquo;s official Canvas system.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">4. Canvas Integration & Account Tokens</h2>
            <p>
              Connecting Canvas requires creating a personal access token within your institution&rsquo;s Canvas installation. You agree to generate tokens only for accounts that you personally own and are authorized to access. You may disconnect Canvas or delete your stored token at any time in Settings.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">5. Service Availability & Modification</h2>
            <p>
              We strive for high reliability and availability. However, services are provided &ldquo;as is&rdquo; without warranties of uninterrupted operation. Features may be updated, modified, or discontinued as the platform evolves.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">6. Inquiries</h2>
            <p>
              For questions regarding these terms, contact: <span className="font-mono text-emerald-400">support@studyontime.com</span>.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
