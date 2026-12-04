"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Mail, Sparkles, X } from "lucide-react";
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
  subtitle = "Get a 1-click magic link in your inbox—unlock all personalized matches, save your resume profile, and enable 30-min alerts.",
}: AuthModalProps) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSendMagicLink(e: React.FormEvent) {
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
        },
      });
      if (authErr) {
        setError(authErr.message);
      } else {
        setSent(true);
      }
    } catch {
      setError("Could not send login link. Please try again.");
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
              <Sparkles className="h-3.5 w-3.5" /> 1-CLICK PASSWORDLESS LOGIN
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

        {sent ? (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <h3 className="mt-2 text-sm font-semibold text-emerald-950">
              Check your inbox!
            </h3>
            <p className="mt-1 text-xs text-emerald-800">
              We sent a 1-click sign-in link to <strong>{email}</strong>. Click it to unlock your
              full matched feed on Sente.
            </p>
            <button
              type="button"
              onClick={() => {
                setSent(false);
                onClose();
              }}
              className="mt-4 rounded-full bg-zinc-950 px-5 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSendMagicLink} className="mt-5 space-y-3">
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
              Send 1-Click Login Link
            </button>
            <p className="text-center text-[11px] text-zinc-400">
              Free account · No password required · Unsubscribe anytime
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
