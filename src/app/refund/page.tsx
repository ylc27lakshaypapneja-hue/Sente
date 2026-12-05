import Link from "next/link";
import { Navbar } from "@/components/Navbar";

export const metadata = {
  title: "Refund & Cancellation Policy — Sente",
  description: "Refund and Cancellation Policy for Sente (trysente.com).",
};

export default function RefundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">Legal</p>
        <h1 className="mt-2 font-serif text-4xl text-zinc-950">Refund &amp; Cancellation Policy</h1>
        <p className="mt-2 text-xs text-zinc-500">Last updated: December 4, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-700">
          <section>
            <h2 className="text-base font-semibold text-zinc-950">1. 7-Day Satisfaction Guarantee</h2>
            <p className="mt-2">
              If you purchase a <strong>First-Mover Pro</strong> monthly subscription or a{" "}
              <strong>60-Day Sprint Pass</strong> on <strong>trysente.com</strong> and are not
              satisfied, you may request a full refund within <strong>7 days</strong> of your
              initial purchase—no hoops or hassle.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">2. Easy Cancellation</h2>
            <p className="mt-2">
              Monthly subscriptions can be canceled at any time from your billing portal or by
              emailing us. Once canceled, you will retain Pro access through the end of your current
              billing cycle and will not be charged again. The 60-Day Sprint Pass is a one-time
              purchase and never auto-renews.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-zinc-950">3. How to Request a Refund</h2>
            <p className="mt-2">
              Email{" "}
              <a href="mailto:lakshay@trysente.com" className="font-medium text-zinc-950 underline">
                lakshay@trysente.com
              </a>{" "}
              with the email address used at checkout and your order/receipt ID. Approved refunds
              are processed through <strong>Dodo Payments</strong> back to your original payment
              method within 5–10 business days.
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-zinc-200 pt-6 text-xs text-zinc-500 flex gap-4">
          <Link href="/terms" className="hover:text-zinc-950 underline">
            Terms of Service
          </Link>
          <Link href="/privacy" className="hover:text-zinc-950 underline">
            Privacy Policy
          </Link>
          <Link href="/" className="hover:text-zinc-950 underline">
            Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
}
