import Link from "next/link";
import { Navbar } from "@/components/Navbar";

export const metadata = {
  title: "Privacy Policy — Sente",
  description: "Privacy Policy for Sente (trysente.com).",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">Legal</p>
        <h1 className="mt-2 font-serif text-4xl text-zinc-950">Privacy Policy</h1>
        <p className="mt-2 text-xs text-zinc-500">Last updated: December 4, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-700">
          <section>
            <h2 className="text-base font-semibold text-zinc-950">1. Information We Collect</h2>
            <p className="mt-2">
              When you use <strong>Sente</strong> (<strong>trysente.com</strong>), we collect only
              the information needed to deliver the service:
            </p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>Email address and alert filter preferences when you create a 30-minute alert watcher.</li>
              <li>Optional career summary/proof point you enter for pitch generation (stored locally in your browser unless explicitly saved).</li>
              <li>Billing metadata (such as subscription status) provided by our payment processor, Dodo Payments. We never store your credit card numbers.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">2. How We Use Your Data</h2>
            <p className="mt-2">
              We use your information strictly to send job alert notifications you requested,
              generate personalized outreach drafts, manage your subscription, and improve Sente.
              We never sell your personal data to third parties or recruiters.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">3. Third-Party Infrastructure</h2>
            <p className="mt-2">
              We rely on trusted infrastructure providers including Supabase (database), Netlify
              (hosting), Resend (transactional alert emails), and Dodo Payments (Merchant of Record
              billing). Each provider processes data in accordance with industry-standard security
              practices.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">4. Data Deletion &amp; Rights</h2>
            <p className="mt-2">
              You can delete your alert watchers directly in the app at any time, or request full
              deletion of your account and data by emailing{" "}
              <a href="mailto:support@trysente.com" className="font-medium text-zinc-950 underline">
                support@trysente.com
              </a>
              . We honor all deletion requests within 7 business days.
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-zinc-200 pt-6 text-xs text-zinc-500 flex gap-4">
          <Link href="/terms" className="hover:text-zinc-950 underline">
            Terms of Service
          </Link>
          <Link href="/refund" className="hover:text-zinc-950 underline">
            Refund Policy
          </Link>
          <Link href="/" className="hover:text-zinc-950 underline">
            Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
}
