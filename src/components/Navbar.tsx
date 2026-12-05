"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Crown, LogOut, Sparkles } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { AuthModal } from "./AuthModal";

type UserPlan = "free" | "pro" | "sprint";

export function Navbar() {
  const pathname = usePathname();
  const isRadar = pathname?.startsWith("/radar");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [userPlan, setUserPlan] = useState<UserPlan>("free");
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    function syncUser(user: { email?: string; user_metadata?: Record<string, unknown> } | null) {
      setUserEmail(user?.email ?? null);
      const rawName = String(user?.user_metadata?.full_name || "").trim();
      const fallbackName = user?.email ? user.email.split("@")[0] : null;
      const display = rawName || fallbackName;
      setUserName(display ? display.charAt(0).toUpperCase() + display.slice(1) : null);

      const metaPlan = String(user?.user_metadata?.plan || "").toLowerCase();
      if (metaPlan === "pro" || metaPlan === "sprint") {
        setUserPlan(metaPlan);
      } else {
        setUserPlan("free");
      }
    }

    supabase.auth.getUser().then(({ data }) => syncUser(data.user));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUser(session?.user ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserEmail(null);
    setUserName(null);
    setUserPlan("free");
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center group">
            <span className="font-serif text-2xl tracking-tight text-zinc-950 transition group-hover:opacity-80">
              Sente
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-zinc-600">
            <Link href="/#how-it-works" className="hover:text-zinc-950 transition">
              How it works
            </Link>
            <Link href="/radar?level=intern" className="hover:text-zinc-950 transition">
              Interns &amp; New Grad
            </Link>
            <Link href="/radar?opt=1&h1b=1" className="hover:text-zinc-950 transition">
              OPT / H-1B
            </Link>
            <Link href="/#pricing" className="hover:text-zinc-950 transition">
              Pricing
            </Link>
            <Link
              href="/radar"
              className={`inline-flex items-center gap-1.5 transition ${
                isRadar ? "text-zinc-950 font-medium" : "hover:text-zinc-950"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Roles
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/#pricing"
              className="md:hidden text-xs font-medium text-zinc-700 hover:text-zinc-950 transition"
            >
              Pricing
            </Link>

            {userEmail ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 py-1 pl-1.5 pr-2.5 text-xs text-zinc-800">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-950 font-serif text-xs text-white">
                  {(userName || "S").charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[96px] truncate font-medium text-zinc-900">
                  {userName || "Member"}
                </span>
                {userPlan === "free" ? (
                  <>
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-500">
                      Free
                    </span>
                    <Link
                      href="/#pricing"
                      title="Upgrade to First-Mover Pro or 60-Day Sprint"
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-950 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white transition hover:bg-zinc-800"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                      Upgrade
                    </Link>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                    <Crown className="h-2.5 w-2.5" />
                    {userPlan === "sprint" ? "Sprint" : "Pro"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  className="ml-0.5 text-zinc-400 hover:text-zinc-900"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition hover:border-zinc-400 hover:text-zinc-950"
              >
                Sign in
              </button>
            )}

            {isRadar && !userEmail && (
              <Link
                href="/#pricing"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Upgrade Pro
              </Link>
            )}

            {!isRadar && (
              <Link
                href="/radar"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
              >
                <span className="hidden sm:inline">Open Live Radar</span>
                <span className="sm:hidden">Radar</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
