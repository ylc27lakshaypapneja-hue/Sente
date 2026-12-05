"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, Mail, Sparkles, X } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

export function AuthModal({
  open,
  onClose,
  title = "Unlock Sente",
  subtitle = "Create a free account in 5 seconds—instantly unlock all personalized matches, save your resume profile, and set 30-min alerts.",
}: AuthModalProps) {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowser();
      if (!supabase) {
        setError("Authentication is not configured.");
        return;
      }

      if (mode === "signup") {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not create account.");
          return;
        }
      }

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr) {
        setError(signInErr.message || "Invalid email or password.");
        return;
      }

      setDone(true);
      setTimeout(() => {
        setDone(false);
        setPassword("");
        onClose();
      }, 700);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" /> INSTANT FREE ACCESS
            </div>
            <h2 className="mt-1 font-serif text-2xl text-zinc-950">
              {mode === "signup" ? title : "Welcome back to Sente"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">{subtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="mt-4 grid grid-cols-2 rounded-full border border-zinc-200 bg-zinc-100 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-full py-1.5 transition ${
              mode === "signup" ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`rounded-full py-1.5 transition ${
              mode === "signin" ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Sign In
          </button>
        </div>

        {done ? (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <h3 className="mt-2 text-sm font-semibold text-emerald-950">
              You&apos;re signed in!
            </h3>
            <p className="mt-1 text-xs text-emerald-800">
              Unlocking your personalized matches right now...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Email</label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full rounded-full border border-zinc-200 bg-zinc-50/70 py-2.5 pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">Password</label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-full border border-zinc-200 bg-zinc-50/70 py-2.5 pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signup" ? "Create Free Account & Unlock" : "Sign In"}
            </button>
            <p className="text-center text-[11px] text-zinc-400">
              Instant sign-in · No waiting for verification emails
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
