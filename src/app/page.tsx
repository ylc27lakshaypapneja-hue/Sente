"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Briefcase,
  Check,
  Clock,
  FileText,
  Globe2,
  GraduationCap,
  Loader2,
  Mail,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { ResumeMatcherModal } from "@/components/ResumeMatcherModal";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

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

const SAMPLE_PITCHES = {
  student: {
    label: "College Student / Intern",
    recipient: "Sarah Chen, Head of Product @ Harvey ($100M Series C)",
    subject: "Harvey Series C + Product Management Intern (Summer)",
    body: `Hi Sarah — congrats on Harvey's $100M Series C. With legal workflows scaling fast post-raise, I'd love to bring high-agency intern leverage to your Product team this summer. Last semester I shipped a 0→1 campus workflow tool used by 900+ students and ran 40+ user interviews. Open to a quick 10-min chat?`,
  },
  opt: {
    label: "F-1 OPT / H-1B",
    recipient: "David Kim, VP of Operations @ Ramp ($150M+ Series D)",
    subject: "Ramp Strategy & Ops Associate — F-1 OPT Work Authorized",
    body: `Hi David — congrats on Ramp's continued enterprise expansion. I'm currently work-authorized in the US on F-1 OPT (zero immediate sponsorship friction, and glad to see Ramp's verified H-1B track record long-term). With 2 yrs automating B2B finance ops, I'd love 10 mins to share how I can help your team scale.`,
  },
  operator: {
    label: "GTM Operator",
    recipient: "Alex Rivera, VP Sales @ Linear ($35M Series B)",
    subject: "Linear Enterprise AE — post-Series B outbound ramp",
    body: `Hi Alex — saw Linear's recent enterprise momentum following the Series B. I closed $1.4M ARR in developer-first SaaS last year selling directly to engineering leaders. Put together 3 quick outbound angles for Linear's mid-market push—open to a 10-min intro?`,
  },
} as const;

type PreviewTab = keyof typeof SAMPLE_PITCHES;

export default function HomePage() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState("");
  const [liveClock, setLiveClock] = useState("");
  const [checkoutPlan, setCheckoutPlan] = useState<"pro" | "sprint" | null>(null);
  const [resumeOpen, setResumeOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("student");

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  async function startCheckout(plan: "pro" | "sprint") {
    setCheckoutPlan(plan);
    try {
      let emailToSend = userEmail;
      if (!emailToSend) {
        const supabase = getSupabaseBrowser();
        if (supabase) {
          const { data } = await supabase.auth.getUser();
          emailToSend = data.user?.email ?? null;
        }
      }

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          email: emailToSend || undefined,
        }),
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
    const initialTimer = setTimeout(update, 0);
    const id = setInterval(update, 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(id);
    };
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

  const activeSample = SAMPLE_PITCHES[previewTab];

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

          <div className="relative mx-auto max-w-3xl px-4 py-20 text-center sm:px-6 sm:py-28">
            {/* Live pill */}
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-sm backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>100% Non-Engineering US Startups · Students, Grads, F-1/OPT &amp; Operators</span>
              {liveClock && (
                <span className="font-mono text-[11px] text-zinc-400 border-l border-zinc-200 pl-2">
                  {liveClock}
                </span>
              )}
            </div>

            <h1 className="mt-7 font-serif text-5xl leading-[1.03] tracking-tight text-zinc-950 sm:text-6xl md:text-[4.25rem]">
              Non-engineering roles at
              <br />
              funded US startups, <span className="italic">live now.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg">
              Sales, Product, Growth, Ops &amp; Chief of Staff roles—plus{" "}
              <strong className="font-semibold text-zinc-900">
                internships, new-grad, and H-1B / F-1 OPT-friendly openings
              </strong>{" "}
              scraped live across 200+ startup boards, with the Founder or VP to contact and an
              instant funding-tied pitch.
            </p>

            {/* Centered Pill Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="mx-auto mt-8 flex max-w-xl items-center rounded-full border border-zinc-200 bg-white p-1.5 shadow-xl shadow-zinc-900/[0.06] transition focus-within:border-zinc-400"
            >
              <div className="flex items-center pl-4 text-zinc-400">
                <Search className="h-4 w-4" />
              </div>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search role or paste LinkedIn URL (e.g. Product Intern, BDR, New Grad Ops)"
                className="w-full bg-transparent px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
              >
                Search
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            {/* Quick-Filter Launch Pills into /radar */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
              <Link
                href="/radar?level=intern"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 font-medium text-amber-950 shadow-2xs transition hover:border-amber-500 hover:bg-amber-100"
              >
                <GraduationCap className="h-3.5 w-3.5 text-amber-700" />
                Internships
              </Link>
              <Link
                href="/radar?level=new-grad"
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 font-medium text-indigo-950 shadow-2xs transition hover:border-indigo-400 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-700" />
                New Grad
              </Link>
              <Link
                href="/radar?opt=1&h1b=1"
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1.5 font-medium text-sky-950 shadow-2xs transition hover:border-sky-400 hover:bg-sky-100"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-sky-700" />
                OPT &amp; H-1B Friendly
              </Link>
              <Link
                href="/radar"
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 font-medium text-zinc-900 shadow-2xs transition hover:border-zinc-950"
              >
                All Live Roles
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {/* Drop Resume CTA + Role shortcuts */}
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500">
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
                  className="rounded-full border border-zinc-200 bg-white/80 px-2.5 py-1 text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-950 cursor-pointer"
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
                US-only non-engineering roles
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
                Instant Direct Pitch templates free
              </span>
            </div>
          </div>
        </section>

        {/* Live Radar + Direct Pitch Sample Proof Card */}
        <section className="border-b border-zinc-100 bg-zinc-50/40 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-700 font-medium">
                  First-Mover Advantage
                </p>
                <h2 className="mt-2 font-serif text-3xl text-zinc-950 sm:text-4xl">
                  Speed gives you leverage that cold-applying can&apos;t.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600">
                  In Go, <strong className="text-zinc-900">Sente (先手)</strong> means holding the
                  first move. Be in the founder or hiring VP&apos;s inbox 30 minutes after a startup
                  posts on Ashby, Greenhouse, or Lever—days before 500 applicants flood LinkedIn.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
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

              {/* Concrete Interactive Radar & Direct Pitch Preview Card */}
              <div className="lg:col-span-7">
                <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl shadow-zinc-900/[0.05]">
                  {/* Mock Live Radar Role Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-950">Harvey</span>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                        $100M Series C
                      </span>
                      <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                        H-1B Verified
                      </span>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800 inline-flex items-center gap-1">
                        <Zap className="h-3 w-3" /> 22m ago
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-400">Ashby · SF / Hybrid</span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-base font-semibold text-zinc-950">
                        Product &amp; GTM Strategy Associate (New Grad / Intern Track)
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-700">
                          $110K – $140K
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-700">
                          0–2 yrs
                        </span>
                        <span>OPT / Intern Friendly</span>
                      </div>
                    </div>
                  </div>

                  {/* Switchable Direct Pitch Preview */}
                  <div className="mt-4 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                        <Mail className="h-3 w-3" /> Instant Direct Pitch Preview
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(Object.keys(SAMPLE_PITCHES) as PreviewTab[]).map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setPreviewTab(key)}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                              previewTab === key
                                ? "bg-zinc-950 text-white"
                                : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"
                            }`}
                          >
                            {SAMPLE_PITCHES[key].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2.5 text-[11px] text-zinc-500">
                      To: <strong className="text-zinc-800">{activeSample.recipient}</strong>
                    </div>
                    <div className="mt-1 text-xs font-medium text-zinc-900">
                      Subject: {activeSample.subject}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-700">
                      {activeSample.body}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Built For 4 High-Intent Tracks */}
        <section className="border-b border-zinc-100 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center max-w-2xl mx-auto">
              <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                Who Sente Is Built For
              </p>
              <h2 className="mt-2 font-serif text-3xl text-zinc-950 sm:text-4xl">
                Every path into freshly funded US startups.
              </h2>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                href="/radar?level=intern"
                className="group rounded-2xl border border-zinc-200 bg-white p-6 transition hover:border-zinc-950 hover:shadow-md"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-zinc-950">
                  US College Students &amp; Interns
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Paid Product, Growth, GTM &amp; Ops internships with student-tailored Direct
                  Pitch templates.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-900 group-hover:underline">
                  Explore Internships <ArrowRight className="h-3 w-3" />
                </span>
              </Link>

              <Link
                href="/radar?level=new-grad"
                className="group rounded-2xl border border-zinc-200 bg-white p-6 transition hover:border-zinc-950 hover:shadow-md"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800">
                  <Sparkles className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-zinc-950">
                  New Grads (0–2 Years)
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  APM, BDR/SDR, BizOps &amp; Chief of Staff Associate roles filtered out of senior
                  noise.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-900 group-hover:underline">
                  Explore New Grad Roles <ArrowRight className="h-3 w-3" />
                </span>
              </Link>

              <Link
                href="/radar?opt=1&h1b=1"
                className="group rounded-2xl border border-zinc-200 bg-white p-6 transition hover:border-zinc-950 hover:shadow-md"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 border border-sky-200 text-sky-800">
                  <Globe2 className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-zinc-950">
                  International F-1 / OPT &amp; H-1B
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Filter verified H-1B sponsors and OPT-friendly openings without citizenship
                  blocks.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-900 group-hover:underline">
                  Filter OPT &amp; H-1B <ArrowRight className="h-3 w-3" />
                </span>
              </Link>

              <Link
                href="/radar"
                className="group rounded-2xl border border-zinc-200 bg-white p-6 transition hover:border-zinc-950 hover:shadow-md"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <Briefcase className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-zinc-950">
                  Sales, Product &amp; Ops Operators
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Founding AE, Product Manager, Head of Growth &amp; Chief of Staff roles with
                  compensation bands.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-900 group-hover:underline">
                  Open Full Radar <ArrowRight className="h-3 w-3" />
                </span>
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
                  Filter freshly funded US startups by stage (Seed → Series C+), career level
                  (Intern, New Grad, Entry, Senior), Remote/Hybrid, and verified H-1B / OPT
                  signals.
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
                  Every role includes instant Email &amp; LinkedIn DM templates tailored for
                  students, new grads, F-1/OPT candidates, or operators—plus Founder/VP contact
                  lookup.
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
              <p className="mt-3 text-sm text-zinc-500">
                Browse roles and copy funding-aware pitch templates free—upgrade when you want
                30-minute alerts, verified Founder/VP contacts, and AI-personalized pitches.
              </p>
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
                  Explore live non-engineering roles from freshly funded US startups.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-zinc-700 flex-1">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Live startup feed &amp;
                    exact ATS source links
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Intern, New Grad, H-1B
                    &amp; OPT-friendly filters + applied tracker
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Instant funding-aware
                    Direct Pitch templates on every role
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
                  Be in the first 10 candidates to reach the founder every single time.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-zinc-800 flex-1">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <strong>30-minute real-time alerts</strong> (Email / Slack)
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Verified Founder / VP
                    direct contact lookup
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Unlimited AI-enhanced
                    Direct Pitches
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" /> Verified H-1B sponsor
                    data &amp; Smart Matcher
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
                  Full First-Mover Pro access for internship, new-grad, or OPT sprints—zero
                  auto-renewal.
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
            <a href="mailto:lakshay@trysente.com" className="hover:text-zinc-950 transition">
              lakshay@trysente.com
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
