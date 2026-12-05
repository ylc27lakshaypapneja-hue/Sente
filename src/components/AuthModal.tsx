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
  title = "Sign in to Sente",
  subtitle = "Get a 6-digit code in your email—works across phone & PC and signs you in right here on this tab.",
}: AuthModalProps) {
  const [tab, setTab] = useState<"otp" | "password">("otp");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send 6-digit code.");
      } else {
        setChallengeToken(data.challengeToken);
      }
    } catch {
      setError("Network error sending code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: otpCode.trim(),
          challengeToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.tokenHash) {
        setError(data.error || "Invalid 6-digit code.");
        return;
      }

      const supabase = getSupabaseBrowser();
      if (!supabase) {
        setError("Authentication client not configured.");
        return;
      }

      const { error: verifyErr } = await supabase.auth.verifyOtp({
        token_hash: data.tokenHash,
        type: "magiclink",
      });

      if (verifyErr) {
        setError(verifyErr.message || "Could not complete sign-in.");
        return;
      }

      setDone(true);
      setTimeout(() => {
        setDone(false);
        setOtpCode("");
        setChallengeToken(null);
        onClose();
      }, 700);
    } catch {
      setError("Network error verifying code.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowser();
      if (!supabase) {
        setError("Authentication not configured.");
        return;
      }
      // Try sign in first; if not found, auto-create and sign in
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr) {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if (!res.ok) {
          setError(signInErr.message || "Invalid email or password.");
          return;
        }
        const retry = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (retry.error) {
          setError(retry.error.message);
          return;
        }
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
              <Sparkles className="h-3.5 w-3.5" /> INSTANT SIGN-IN
            </div>
            <h2 className="mt-1 font-serif text-2xl text-zinc-950">{title}</h2>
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
              setTab("otp");
              setError(null);
            }}
            className={`rounded-full py-1.5 transition ${
              tab === "otp" ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            6-Digit Email Code
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("password");
              setError(null);
            }}
            className={`rounded-full py-1.5 transition ${
              tab === "password" ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Email + Password
          </button>
        </div>

        {done ? (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <h3 className="mt-2 text-sm font-semibold text-emerald-950">
              You&apos;re signed in!
            </h3>
            <p className="mt-1 text-xs text-emerald-800">
              Unlocking your full personalized matches now...
            </p>
          </div>
        ) : tab === "otp" && challengeToken ? (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-3.5">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
              We sent a <strong>6-digit code</strong> to{" "}
              <strong className="text-zinc-950">{email}</strong>. Type it below to sign in right
              here on this tab.
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">6-Digit Code</label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-full border border-zinc-200 bg-zinc-50/70 py-2.5 pl-10 pr-4 font-mono text-base tracking-[0.25em] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Verify &amp; Sign In Instantly
            </button>

            <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-500">
              <button
                type="button"
                onClick={() => {
                  setChallengeToken(null);
                  setOtpCode("");
                  setError(null);
                }}
                className="hover:text-zinc-900 underline"
              >
                Change email
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleSendOtp}
                className="hover:text-zinc-900 underline"
              >
                Resend code
              </button>
            </div>
          </form>
        ) : tab === "otp" ? (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-3">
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

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
              Send 6-Digit Sign-In Code
            </button>
            <p className="text-center text-[11px] text-zinc-400">
              Read the code on your phone, sign in on your PC
            </p>
          </form>
        ) : (
          <form onSubmit={handlePasswordSignIn} className="mt-5 space-y-3">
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
              Continue With Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
