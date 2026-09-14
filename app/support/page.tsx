import Link from "next/link";
import { ArrowLeft, HelpCircle, Mail, Trash2, Download, ShieldCheck, AlertCircle } from "lucide-react";

export const metadata = {
  title: "Support & Help Center | Study On Time",
  description: "Get help with Study On Time, Canvas setup, and data management.",
};

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-background text-gray-100 selection:bg-emerald-500/30 selection:text-emerald-300">
      <header className="border-b border-border bg-background/95 backdrop-blur-xl sticky top-0 z-40">
        <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-gray-400 hover:text-emerald-300 transition-colors">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>
          <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Help & Support</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Support & Help Center</h1>
          <p className="text-sm text-gray-400">Everything you need to set up Canvas, manage your data, and resolve issues.</p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5 text-sm text-gray-300">
          <p className="font-medium text-white">Non-Affiliation Notice</p>
          <p className="mt-1 text-xs text-gray-400">
            Study On Time is an independent product and is not affiliated with or endorsed by Instructure or Canvas.
          </p>
        </div>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400">
              <Mail className="h-5 w-5" />
              <h2 className="font-semibold text-white">Direct Support</h2>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              Have questions, encounter sync errors, or need assistance? Reach out to our team:
            </p>
            <p className="font-mono text-sm text-emerald-300">support@studyontime.com</p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
            <div className="flex items-center gap-2 text-rose-400">
              <Trash2 className="h-5 w-5" />
              <h2 className="font-semibold text-white">Data Deletion</h2>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              Self-service deletion is available at any time from your account Settings modal.
            </p>
            <Link href="/" className="inline-block text-xs font-semibold text-rose-300 underline">
              Open Dashboard Settings
            </Link>
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="text-xl font-bold text-white">Frequently Asked Questions</h2>

          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">How do I generate a Canvas Personal Access Token?</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                Log into your school&rsquo;s Canvas portal. Navigate to <strong>Account &rarr; Settings</strong>. Scroll down to <strong>Approved Integrations</strong> and click <strong>+ New Access Token</strong>. Provide a purpose such as &ldquo;Study On Time&rdquo; and copy the generated token once into the connection field in Settings.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">How are my tokens and course files protected?</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                Canvas tokens are encrypted at rest using AES-256-GCM. Uploaded course materials and lecture notes are stored in private Cloudflare R2 object storage with public access disabled. Downloads use time-limited signed URLs that expire after 60 seconds.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">How do I export or delete my data?</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                In the Settings modal on your dashboard, click <strong>Export my data</strong> to download a complete JSON file of your courses, assignments, study tasks, and documents. To permanently delete your records, type <code>DELETE</code> into the confirmation box and submit.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">Why are some assignment grades marked &ldquo;unavailable&rdquo;?</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                When an instructor mutes assignment grades or does not publish a course grade, Study On Time preserves Canvas&rsquo;s authoritative privacy setting and displays the status as unavailable rather than fabricating a score.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
