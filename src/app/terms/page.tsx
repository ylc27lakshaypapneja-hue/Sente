import Link from "next/link";
import { Navbar } from "@/components/Navbar";

export const metadata = {
  title: "Terms of Service — Sente",
  description: "Terms of Service for Sente (trysente.com).",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">Legal</p>
        <h1 className="mt-2 font-serif text-4xl text-zinc-950">Terms of Service</h1>
        <p className="mt-2 text-xs text-zinc-500">Last updated: December 4, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-700">
          <section>
            <h2 className="text-base font-semibold text-zinc-950">1. Overview</h2>
            <p className="mt-2">
              Welcome to <strong>Sente</strong> (<strong>trysente.com</strong>). By accessing or
              using our website, live startup job radar, alert notifications, or outreach drafting
              tools, you agree to these Terms of Service.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">2. Service Description</h2>
            <p className="mt-2">
              Sente is a software-as-a-service (SaaS) platform that aggregates publicly available
              non-engineering job openings from startup career boards, provides real-time job
              alerts, and helps users draft personalized outreach messages. Sente is an
              informational and productivity tool and does not guarantee interviews, responses, or
              employment outcomes.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">3. Plans &amp; Billing</h2>
            <p className="mt-2">
              We offer a free Radar Preview tier, a recurring monthly subscription (First-Mover
              Pro), and a one-time 60-Day Sprint Pass. All payments, invoicing, and applicable taxes
              are processed securely by our Merchant of Record, <strong>Dodo Payments</strong>.
              Monthly subscriptions renew automatically until canceled. You may cancel at any time
              before your next billing date.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">4. Acceptable Use</h2>
            <p className="mt-2">
              You agree not to use Sente for automated spam, unlawful harassment, reselling or bulk
              redistribution of our aggregated feeds, or attempting to disrupt our infrastructure.
              We reserve the right to suspend accounts that abuse the platform.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">5. Limitation of Liability</h2>
            <p className="mt-2">
              Sente is provided &ldquo;as is&rdquo; without warranties of any kind. To the maximum
              extent permitted by law, Sente shall not be liable for any indirect, incidental, or
              consequential damages arising from your use of the service.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">6. Contact</h2>
            <p className="mt-2">
              Questions about these Terms? Email us at{" "}
              <a href="mailto:lakshay@trysente.com" className="font-medium text-zinc-950 underline">
                lakshay@trysente.com
              </a>
              .
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-zinc-200 pt-6 text-xs text-zinc-500 flex gap-4">
          <Link href="/privacy" className="hover:text-zinc-950 underline">
            Privacy Policy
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
