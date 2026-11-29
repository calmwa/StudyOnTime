import Link from "next/link";
import { ArrowLeft, Shield, AlertTriangle } from "lucide-react";

export const metadata = {
  title: "Privacy Policy | StudyOnTime",
  description: "Privacy policy and data handling practices for StudyOnTime.",
};

export default function PrivacyPage() {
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
              This document represents an operational baseline describing current application data handling. Final legal terms and formal compliance statements require review by the application owner and qualified legal counsel prior to full commercial release.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Privacy Policy</h1>
          <p className="text-sm text-gray-400">Effective date: Initial Production Release &bull; StudyOnTime</p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5 text-sm text-gray-300">
          <p className="font-medium text-white">Non-Affiliation Notice</p>
          <p className="mt-1 text-xs text-gray-400">
            StudyOnTime is an independent product and is not affiliated with or endorsed by Instructure or Canvas.
          </p>
        </div>

        <article className="prose prose-invert max-w-none space-y-6 text-sm leading-relaxed text-gray-300">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">1. Information We Collect</h2>
            <p>StudyOnTime collects and processes only the information necessary to provide study scheduling, grade tracking, and AI-assisted review:</p>
            <ul className="list-disc pl-5 space-y-1 text-gray-400">
              <li><strong className="text-gray-200">Account Identity:</strong> Managed securely via Clerk. Verified user identifiers are used solely to anchor tenant isolation in our database.</li>
              <li><strong className="text-gray-200">Canvas LMS Data:</strong> When you connect your Canvas account, we retrieve active enrolled courses, assignments, due dates, scores, submission status, and announcements using your supplied access token. Deliberately refreshing assignment feedback also saves a bounded observation of your returned comments and rubric assessment, including source author and edit dates. Its use in tutoring is separately off by default.</li>
              <li><strong className="text-gray-200">Course Materials & Notes:</strong> Syllabi and study notes uploaded for Study Buddy or extracted from Canvas.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">2. Token & Data Security</h2>
            <ul className="list-disc pl-5 space-y-1 text-gray-400">
              <li><strong className="text-gray-200">Encryption at Rest:</strong> Canvas Personal Access Tokens (PATs) are encrypted using AES-256-GCM before storage in our database. Plain-text tokens are never logged or exposed in client responses.</li>
              <li><strong className="text-gray-200">Document Storage:</strong> The application supports private cloud storage, including Cloudflare R2 and other S3-compatible services. It checks ownership before serving a document; some downloads use signed links that expire after 60 seconds. The deployed provider, bucket permissions, and retention settings still require verification.</li>
              <li><strong className="text-gray-200">Tenant Isolation:</strong> All database queries, cached data, and storage objects are strictly scoped by the authenticated user ID. Cross-tenant access is rejected by server authorization guards.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">3. AI Processing</h2>
            <p>
              AI features can send your question, relevant assignment details, selected course text, and permitted study history to the provider configured for this deployment. Supported providers include OpenAI, Google Gemini, and Ollama. Study context is scoped to the authenticated student and selected course. Optional public web research uses a generalized academic topic.
            </p>
            <p>
              Provider data-use and retention rules depend on the service and account settings. Those settings have not yet been verified for the final deployment. OpenAI response requests disable saved responses where supported; providers may still retain information under their separate safety, security, and legal policies. See <a className="text-emerald-300 underline" href="https://developers.openai.com/api/docs/guides/your-data">OpenAI API data controls</a> and <a className="text-emerald-300 underline" href="https://aistudio.google.com/docs/terms">Gemini API terms</a>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">4. User Data Deletion & Export</h2>
            <p>
              You maintain full control over your academic data:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-gray-400">
              <li><strong className="text-gray-200">Export:</strong> Settings provides a JSON export of your available academic and study data. Some sections are bounded or exclude unavailable source evidence.</li>
              <li><strong className="text-gray-200">Application Data Deletion:</strong> Confirming deletion in Settings withdraws study-material access, attempts to remove referenced original files and vector data, then deletes your application records and encrypted Canvas token. A cleanup failure returns an error, and some steps may already have completed. Cleanup of unreferenced files, service logs, and backups still requires verification; their retention depends on the applicable service settings and policies.</li>
              <li><strong className="text-gray-200">Identity Account:</strong> Application data deletion is separate from deleting your login. Your authentication account (managed via Clerk) remains available unless also deleted through your account management settings.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">5. Regulatory Status Notice</h2>
            <p className="text-xs text-gray-400">
              StudyOnTime is a personal student productivity and study tool. No claim of formal certification or compliance with regulations such as FERPA, GDPR, COPPA, or HIPAA is made for this initial release without prior institutional review and execution of relevant agreements.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">6. Contact Information</h2>
            <p>
              For privacy inquiries or technical support regarding data deletion, contact: <span className="font-mono text-emerald-400">support@studyontime.com</span>.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
