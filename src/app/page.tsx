"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Check,
  Clock,
  FileText,
  Loader2,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { ResumeMatcherModal } from "@/components/ResumeMatcherModal";

const FLOATING_COMPANIES = [
  { name: "OpenAI", domain: "openai.com", pos: "top-14 left-[10%] -rotate-6" },
  { name: "Anthropic", domain: "anthropic.com", pos: "top-36 left-[18%] rotate-3" },
  { name: "Linear", domain: "linear.app", pos: "top-56 left-[7%] -rotate-3" },
  { name: "Harvey", domain: "harvey.ai", pos: "bottom-24 left-[11%] rotate-6" },
  { name: "Vercel", domain: "vercel.com", pos: "bottom-12 left-[27%] -rotate-3" },
  { name: "Supabase", domain: "supabase.com", pos: "top-12 right-[26%] rotate-6" },
  { name: "Stripe", domain: "stripe.com", pos: "top-24 right-[9%] -rotate-6" },
  { name: "Perplexity", domain: "perplexity.ai", pos: "top-48 right-[15%] rotate-3" },
  { name: "Ramp", domain: "ramp.com", pos: "bottom-28 right-[8%] -rotate-3" },
  { name: "Notion", domain: "notion.so", pos: "bottom-14 right-[24%] rotate-6" },
  { name: "Figma", domain: "figma.com", pos: "top-16 left-[27%] rotate-3" },
  { name: "ElevenLabs", domain: "elevenlabs.io", pos: "bottom-36 left-[20%] -rotate-6" },
];

export default function HomePage() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState("");
  const [liveClock, setLiveClock] = useState("");
  const [checkoutPlan, setCheckoutPlan] = useState<"pro" | "sprint" | null>(null);
  const [resumeOpen, setResumeOpen] = useState(false);

  async function startCheckout(plan: "pro" | "sprint") {
    setCheckoutPlan(plan);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      alert(data.error || "Unable to start checkout right now.");
    } catch {
      alert("Network error starting checkout.");
    } finally {
      setCheckoutPlan(null);
    }
  }

  useEffect(() => {
    const update = () => {
      setLiveClock(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  function handleHeroSearch(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned) {
      router.push("/radar");
      return;
    }
    if (/linkedin\.com/i.test(cleaned)) {
      if (typeof window !== "undefined") {
        localStorage.setItem("sente_linkedin", cleaned);
      }
      router.push("/radar?matched=1");
      return;
    }
    router.push(`/radar?q=${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-950">
      <Navbar />

      <main className="flex-1">
        {/* Bright Sky-Gradient Editorial Hero */}
        <section className="sky-hero-bg relative overflow-hidden border-b border-zinc-200/70">
          {/* Floating real startup logo pills (desktop) */}
          <div className="hidden lg:block">
            {FLOATING_COMPANIES.map((company, i) => (
              <button
                key={company.name}
                type="button"
                onClick={() => router.push(`/radar?q=${encodeURIComponent(company.name)}`)}
                style={{ animationDelay: `${i * 0.4}s` }}
                className={`animate-float-slow absolute ${company.pos} inline-flex items-center gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 px-3 py-2 shadow-lg shadow-zinc-900/[0.07] backdrop-blur transition hover:scale-105 hover:border-zinc-400 cursor-pointer`}
                title={`View live non-engineering roles at ${company.name}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://www.google.com/s2/favicons?domain=${company.domain}&sz=64`}
                  alt={company.name}
                  className="h-5 w-5 rounded-md object-contain"
                />
                <span className="text-xs font-semibold text-zinc-800">{company.name}</span>
              </button>
            ))}
          </div>

          <div className="relative mx-auto max-w-3xl px-4 py-24 text-center sm:px-6 sm:py-32">
            {/* Live pill */}
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-sm backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live across 200+ job portals &amp; startup boards</span>
              {liveClock && (
                <span className="font-mono text-[11px] text-zinc-400 border-l border-zinc-200 pl-2">
                  {liveClock}
                </span>
              )}
            </div>

            <h1 className="mt-7 font-serif text-5xl leading-[1.03] tracking-tight text-zinc-950 sm:text-6xl md:text-[4.25rem]">
              Non-engineering roles at
              <br />
              funded startups, <span className="italic">live now.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-zinc-600 sm:text-lg">
              Sales, Product, Growth, Ops &amp; Chief of Staff roles scraped live from across{" "}
              <strong className="font-semibold text-zinc-900">200+ job portals</strong>—plus the
              Founder or VP to email and a funding-tied pitch ready in 60 seconds.
            </p>

            {/* Centered Pill Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="mx-auto mt-9 flex max-w-xl items-center rounded-full border border-zinc-200 bg-white p-1.5 shadow-xl shadow-zinc-900/[0.06] transition focus-within:border-zinc-400"
            >
              <div className="flex items-center pl-4 text-zinc-400">
                <Search className="h-4 w-4" />
              </div>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Paste LinkedIn URL or search role (e.g. Account Executive, PM, Chief of Staff)"
                className="w-full bg-transparent px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800"
              >
                Search
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            {/* Drop Resume CTA + Quick filter shortcuts */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500">
              <button
                type="button"
                onClick={() => setResumeOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 font-medium text-zinc-900 shadow-2xs transition hover:border-zinc-950 hover:bg-zinc-950 hover:text-white cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Drop your resume for instant matches
              </button>
              <span className="hidden sm:inline text-zinc-300">|</span>
              {["Account Executive", "Product Manager", "Chief of Staff", "Growth"].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => router.push(`/radar?q=${encodeURIComponent(tag)}`)}
                  className="rounded-full border border-zinc-200 bg-white/80 px-2.5 py-1 text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-950"
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* Trust badges */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                200+ job portals indexed live
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                30-minute speed alerts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                H-1B sponsor filter included
              </span>
            </div>
          </div>
        </section>

        {/* Editorial Proof Banner */}
        <section className="border-b border-zinc-100 py-16 text-center">
          <div className="mx-auto max-w-2xl px-4">
            <h2 className="font-serif text-3xl text-zinc-950 sm:text-4xl">
              Speed gives you leverage that talent alone can&apos;t.
            </h2>
            <p className="mt-3 text-sm text-zinc-500">
              In Go, <strong className="text-zinc-800">Sente (先手)</strong> means holding the first
              move. Be in the founder&apos;s inbox 30 minutes after a role goes live—days before
              500 applicants flood LinkedIn.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href="/radar"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
              >
                Browse Live Roles Now
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/radar?alert=1"
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-5 py-2.5 text-xs font-medium text-zinc-800 transition hover:border-zinc-400"
              >
                <Bell className="h-3.5 w-3.5" />
                Create 30-Min Alert
              </Link>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-b border-zinc-100 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center max-w-xl mx-auto">
              <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                How Sente Works
              </p>
              <h2 className="mt-2 font-serif text-3xl text-zinc-950 sm:text-4xl">
                From fresh funding to founder&apos;s inbox in 60 seconds.
              </h2>
            </div>

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-7">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-zinc-200 text-zinc-900 shadow-xs">
                  <Sparkles className="h-4 w-4" />
                </div>
                <h3 className="mt-5 text-base font-semibold text-zinc-950">
                  1. Filter across 200+ portals
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  Filter freshly funded US startups by stage (Seed → Series C+), sector, Remote or
                  Hybrid, and verified H-1B sponsorship—with exact timestamps on every post.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-7">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-zinc-200 text-zinc-900 shadow-xs">
                  <Clock className="h-4 w-4" />
                </div>
                <h3 className="mt-5 text-base font-semibold text-zinc-950">
                  2. Get alerted within 30 minutes
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  Save any filter as a live watcher. The moment a matching startup publishes a new
                  role on its career page, we ping you before it ever reaches LinkedIn.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-7">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-zinc-200 text-zinc-900 shadow-xs">
                  <Send className="h-4 w-4" />
                </div>
                <h3 className="mt-5 text-base font-semibold text-zinc-950">
                  3. Send a funding-tied pitch
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  Every role comes with the direct Founder or VP to contact and a crisp 3-line
                  message connecting their exact funding round to your background.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-20 bg-zinc-50/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center max-w-xl mx-auto">
              <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                Simple Pricing
              </p>
              <h2 className="mt-2 font-serif text-3xl text-zinc-950 sm:text-4xl">
                One interview pays for Sente 100x over.
              </h2>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {/* Free */}
              <div className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-7">
                <div className="text-sm font-medium text-zinc-600">Radar Preview</div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-serif text-5xl text-zinc-950">$0</span>
                  <span className="text-sm text-zinc-400">/ forever</span>
                </div>
                <p className="mt-3 text-sm text-zinc-500">
                  Explore live roles from freshly funded startups across 200+ portals.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-zinc-700 flex-1">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Live startup feed &amp;
                    exact source links
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Stage, Sector, Remote
                    &amp; H-1B filters
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> 2 Direct Pitch kits /
                    month
                  </li>
                </ul>
                <Link
                  href="/radar"
                  className="mt-8 block w-full rounded-full border border-zinc-300 py-3 text-center text-sm font-medium text-zinc-900 transition hover:bg-zinc-50"
                >
                  Open Free Radar
                </Link>
              </div>

              {/* Pro Monthly */}
              <div className="relative flex flex-col rounded-2xl border-2 border-zinc-950 bg-white p-7 shadow-xl shadow-zinc-900/[0.06]">
                <span className="absolute -top-3 right-6 rounded-full bg-zinc-950 px-3 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                  Launch Offer · First 50
                </span>
                <div className="text-sm font-semibold text-zinc-950">First-Mover Pro</div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-serif text-5xl text-zinc-950">$19</span>
                  <span className="text-sm text-zinc-400 line-through">$29</span>
                  <span className="text-sm text-zinc-500">/ month</span>
                </div>
                <p className="mt-3 text-sm text-zinc-500">
                  Be in the first 10 people to reach the founder every single time.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-zinc-800 flex-1">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <strong>30-minute real-time alerts</strong> (Email / Slack)
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Unlimited funding-tied
                    direct pitches
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Direct Founder / VP
                    LinkedIn &amp; email lookup
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Verified H-1B sponsor
                    data
                  </li>
                </ul>
                <button
                  type="button"
                  disabled={checkoutPlan !== null}
                  onClick={() => startCheckout("pro")}
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-3 text-center text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                >
                  {checkoutPlan === "pro" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Redirecting to Checkout...
                    </>
                  ) : (
                    "Lock $19/mo Founding Rate"
                  )}
                </button>
              </div>

              {/* 60-Day Sprint Pass */}
              <div className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-7">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-600">60-Day Sprint Pass</span>
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 font-mono text-[10px] font-medium text-amber-800">
                    One-Time
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-serif text-5xl text-zinc-950">$49</span>
                  <span className="text-sm text-zinc-400">/ 60 days</span>
                </div>
                <p className="mt-3 text-sm text-zinc-500">
                  Full First-Mover Pro access for a focused job search—zero auto-renewal.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-zinc-700 flex-1">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Everything in Pro for
                    60 days
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> No recurring
                    subscription
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Priority custom
                    startup requests
                  </li>
                </ul>
                <button
                  type="button"
                  disabled={checkoutPlan !== null}
                  onClick={() => startCheckout("sprint")}
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-full border border-zinc-300 py-3 text-center text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
                >
                  {checkoutPlan === "sprint" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Redirecting to Checkout...
                    </>
                  ) : (
                    "Get 60-Day Sprint Pass"
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200/80 bg-white py-10 text-xs text-zinc-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-serif text-base text-zinc-950">Sente</span>
            <span>·</span>
            <span>Live across 200+ job portals &amp; startup career boards.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/terms" className="hover:text-zinc-950 transition">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-zinc-950 transition">
              Privacy
            </Link>
            <Link href="/refund" className="hover:text-zinc-950 transition">
              Refund Policy
            </Link>
            <a href="mailto:support@trysente.com" className="hover:text-zinc-950 transition">
              support@trysente.com
            </a>
          </div>
        </div>
      </footer>
      <ResumeMatcherModal
        open={resumeOpen}
        onClose={() => setResumeOpen(false)}
        onMatched={() => router.push("/radar?matched=1")}
      />
    </div>
  );
}
