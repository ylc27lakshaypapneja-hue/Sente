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
  subtitle = "Enter your email to get a 6-digit sign-in code—works seamlessly whether you check email on your phone or PC.",
}: AuthModalProps) {
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowser();
      if (!supabase) {
        setError("Authentication is not configured.");
        return;
      }
      const redirectUrl = `${window.location.origin}/radar?matched=1`;
      const { error: authErr } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: redirectUrl,
          shouldCreateUser: true,
        },
      });
      if (authErr) {
        setError(authErr.message);
      } else {
        setStep("code");
      }
    } catch {
      setError("Could not send verification code. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = otpCode.replace(/\s+/g, "").trim();
    if (cleaned.length < 6) {
      setError("Please enter the 6-digit code from your email.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowser();
      if (!supabase) {
        setError("Authentication is not configured.");
        return;
      }
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: cleaned,
        type: "email",
      });
      if (verifyErr) {
        setError(verifyErr.message || "Invalid or expired code. Try resending.");
      } else {
        setStep("done");
        setTimeout(() => {
          setStep("email");
          setOtpCode("");
          onClose();
        }, 900);
      }
    } catch {
      setError("Could not verify code. Please try again.");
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
              <Sparkles className="h-3.5 w-3.5" /> INSTANT CODE SIGN-IN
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

        {step === "done" ? (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <h3 className="mt-2 text-sm font-semibold text-emerald-950">
              You&apos;re signed in!
            </h3>
            <p className="mt-1 text-xs text-emerald-800">
              Unlocking your full personalized matches now...
            </p>
          </div>
        ) : step === "code" ? (
          <form onSubmit={handleVerifyCode} className="mt-5 space-y-3.5">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
              We sent a <strong>6-digit code</strong> to <strong className="text-zinc-950">{email}</strong>.
              Enter it below to sign in right here on this tab.
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">6-Digit Verification Code</label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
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
                  setStep("email");
                  setOtpCode("");
                  setError(null);
                }}
                className="hover:text-zinc-900 underline"
              >
                Use a different email
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleSendCode}
                className="hover:text-zinc-900 underline"
              >
                Resend code
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSendCode} className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Work or Personal Email</label>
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
              Works across phone &amp; PC · No password needed
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
