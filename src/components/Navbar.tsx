"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Crown, LogOut, User } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { AuthModal } from "./AuthModal";

type UserPlan = "free" | "pro" | "sprint";

export function Navbar() {
  const pathname = usePathname();
  const isRadar = pathname?.startsWith("/radar");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userPlan, setUserPlan] = useState<UserPlan>("free");
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    function syncUser(user: { email?: string; user_metadata?: Record<string, unknown> } | null) {
      setUserEmail(user?.email ?? null);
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
    setUserPlan("free");
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-950 text-white font-serif text-base shadow-sm transition group-hover:scale-105">
              先
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-2xl tracking-tight text-zinc-950">
                Sente
              </span>
              <span className="hidden sm:inline font-mono text-[11px] text-zinc-400">
                trysente.com
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm text-zinc-600">
            <Link href="/#how-it-works" className="hover:text-zinc-950 transition">
              How it works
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

          <div className="flex items-center gap-2.5">
            <Link
              href="/#pricing"
              className="md:hidden text-xs font-medium text-zinc-700 hover:text-zinc-950 transition"
            >
              Pricing
            </Link>

            {userEmail ? (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-700">
                <User className="h-3.5 w-3.5 text-zinc-500" />
                <span className="hidden sm:inline max-w-[120px] truncate">{userEmail}</span>
                {userPlan === "free" ? (
                  <Link
                    href="/#pricing"
                    title="Upgrade to Pro"
                    className="rounded-full border border-zinc-300 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-600 hover:border-zinc-950 hover:text-zinc-950"
                  >
                    Free
                  </Link>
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
