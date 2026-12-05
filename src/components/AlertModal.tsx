"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, Crown, Loader2, Lock, Sparkles, Trash2, X, Zap } from "lucide-react";
import { AlertWatcher, FundingStage, WorkMode } from "@/lib/types";

interface AlertModalProps {
  open: boolean;
  onClose: () => void;
  userPlan?: "free" | "pro" | "sprint";
  userEmail?: string | null;
  checkoutPlan?: "pro" | "sprint" | null;
  onStartCheckout?: (plan: "pro" | "sprint") => void;
  onOpenAuth?: () => void;
  activeFilters: {
    stage: string;
    sector: string;
    workMode: string;
    h1bOnly: boolean;
    query: string;
  };
}

export function AlertModal({
  open,
  onClose,
  userPlan = "free",
  userEmail = null,
  checkoutPlan = null,
  onStartCheckout,
  onOpenAuth,
  activeFilters,
}: AlertModalProps) {
  if (!open) return null;

  const filterKey = `${activeFilters.stage}|${activeFilters.sector}|${activeFilters.workMode}|${activeFilters.h1bOnly}|${activeFilters.query}`;

  return (
    <AlertModalContent
      key={filterKey}
      onClose={onClose}
      userPlan={userPlan}
      userEmail={userEmail}
      checkoutPlan={checkoutPlan}
      onStartCheckout={onStartCheckout}
      onOpenAuth={onOpenAuth}
      activeFilters={activeFilters}
    />
  );
}

function AlertModalContent({
  onClose,
  userPlan,
  userEmail,
  checkoutPlan,
  onStartCheckout,
  onOpenAuth,
  activeFilters,
}: {
  onClose: () => void;
  userPlan: "free" | "pro" | "sprint";
  userEmail: string | null;
  checkoutPlan: "pro" | "sprint" | null;
  onStartCheckout?: (plan: "pro" | "sprint") => void;
  onOpenAuth?: () => void;
  activeFilters: AlertModalProps["activeFilters"];
}) {
  const isPaid = userPlan === "pro" || userPlan === "sprint";
  const [email, setEmail] = useState(userEmail || "");
  const [channel, setChannel] = useState<"email" | "slack" | "whatsapp">("email");
  const [webhookOrHandle, setWebhookOrHandle] = useState("");
  const [roleKeywords, setRoleKeywords] = useState(activeFilters.query);
  const [h1bOnly, setH1bOnly] = useState(activeFilters.h1bOnly);
  const [watchers, setWatchers] = useState<AlertWatcher[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState<AlertWatcher | null>(null);

  useEffect(() => {
    if (!isPaid) return;
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/alerts");
        if (res.ok && active) {
          const data = await res.json();
          setWatchers(data.watchers || []);
        }
      } catch {
        // ignore
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isPaid]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const stages: FundingStage[] =
        activeFilters.stage !== "all" ? [activeFilters.stage as FundingStage] : [];
      const sectors: string[] = activeFilters.sector !== "all" ? [activeFilters.sector] : [];
      const workModes: WorkMode[] =
        activeFilters.workMode !== "all" ? [activeFilters.workMode as WorkMode] : [];

      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          channel,
          webhookOrHandle: webhookOrHandle || undefined,
          stages,
          sectors,
          workModes,
          roleKeywords,
          h1bOnly,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create alert");
      } else {
        setJustCreated(data.watcher);
        setWatchers((prev) => [data.watcher, ...prev]);
        setEmail("");
        setWebhookOrHandle("");
      }
    } catch {
      setError("Network error while creating alert");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/alerts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setWatchers((prev) => prev.filter((w) => w.id !== id));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-700">
              <Zap className="h-3.5 w-3.5" /> 30-MINUTE SPEED WATCHER
            </div>
            <h2 className="mt-1 font-serif text-2xl text-zinc-950">
              Get alerted within 30 mins of a new role
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              We monitor 200+ job portals &amp; startup career pages for non-engineering and H-1B
              sponsoring roles before LinkedIn catches up.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active filter summary pills */}
        <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-mono">
          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700">
            Stage: {activeFilters.stage === "all" ? "All Funded" : activeFilters.stage}
          </span>
          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700">
            Sector: {activeFilters.sector === "all" ? "All Sectors" : activeFilters.sector}
          </span>
          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700">
            Mode: {activeFilters.workMode === "all" ? "Any" : activeFilters.workMode}
          </span>
          {h1bOnly && (
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-sky-700">
              H-1B Verified Only
            </span>
          )}
        </div>

        {!isPaid ? (
          <div className="mt-5 rounded-2xl border-2 border-zinc-950 bg-zinc-50/70 p-5 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-zinc-950 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div className="mt-3 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800">
              <Crown className="h-3 w-3" /> Pro / Sprint Plan Feature
            </div>
            <h3 className="mt-2 font-serif text-2xl text-zinc-950">
              Upgrade to activate 30-minute alerts
            </h3>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-zinc-600">
              Automated 30-minute Email &amp; Slack watchers are included in{" "}
              <strong className="text-zinc-900">First-Mover Pro ($19/mo)</strong> and the{" "}
              <strong className="text-zinc-900">60-Day Sprint Pass ($49 one-time)</strong>.
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {onStartCheckout ? (
                <>
                  <button
                    type="button"
                    disabled={checkoutPlan !== null}
                    onClick={() => onStartCheckout("pro")}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
                  >
                    {checkoutPlan === "pro" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Crown className="h-3.5 w-3.5 text-amber-300" />
                    )}
                    Upgrade to Pro — $19/mo →
                  </button>
                  <button
                    type="button"
                    disabled={checkoutPlan !== null}
                    onClick={() => onStartCheckout("sprint")}
                    className="flex w-full items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white py-2.5 text-xs font-semibold text-zinc-900 transition hover:border-zinc-950 disabled:opacity-60"
                  >
                    {checkoutPlan === "sprint" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    60-Day Sprint Pass — $49 one-time
                  </button>
                </>
              ) : (
                <Link
                  href="/#pricing"
                  onClick={onClose}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                >
                  View Pro &amp; Sprint Plans
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {!userEmail && onOpenAuth && (
              <p className="mt-3 text-[11px] text-zinc-500">
                Already on Pro or Sprint?{" "}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="font-medium text-zinc-800 underline underline-offset-2 hover:text-zinc-950"
                >
                  Sign in with email
                </button>
              </p>
            )}
          </div>
        ) : (
        <form onSubmit={handleCreate} className="mt-5 space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700">
              Your Email (for 30-min alerts)
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Role Keyword</label>
              <input
                type="text"
                value={roleKeywords}
                onChange={(e) => setRoleKeywords(e.target.value)}
                placeholder="e.g., Product Intern, BDR, New Grad Ops, Account Executive"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">Delivery Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as "email" | "slack" | "whatsapp")}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-400 focus:bg-white focus:outline-none"
              >
                <option value="email">Instant Email (30 min)</option>
                <option value="slack">Slack Webhook (30 min)</option>
                <option value="whatsapp" disabled>
                  WhatsApp (Coming Soon)
                </option>
              </select>
            </div>
          </div>

          {channel !== "email" && (
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                {channel === "slack"
                  ? "Slack Incoming Webhook URL"
                  : "WhatsApp Number (with country code)"}
              </label>
              <input
                type="text"
                value={webhookOrHandle}
                onChange={(e) => setWebhookOrHandle(e.target.value)}
                placeholder={
                  channel === "slack"
                    ? "https://hooks.slack.com/services/..."
                    : "+1 415 555 0199"
                }
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-zinc-700 pt-1">
            <input
              type="checkbox"
              checked={h1bOnly}
              onChange={(e) => setH1bOnly(e.target.checked)}
              className="rounded border-zinc-300 text-zinc-950 focus:ring-zinc-900"
            />
            Only alert me for verified H-1B sponsoring startups
          </label>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          {justCreated && (
            <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Watcher saved! Currently matching{" "}
                  <strong>{justCreated.matchedLiveCount ?? 0}</strong> live roles across our tracked
                  US startups.
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white/90 px-3 py-2 text-[11px] text-zinc-700">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  Want guaranteed 30-min Email/Slack dispatch &amp; verified Founder contacts?
                </span>
                <Link
                  href="/#pricing"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 font-semibold text-zinc-950 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-950"
                >
                  Pro ($19/mo) or 60-Day Sprint ($49)
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Bell className="h-4 w-4" />
            )}
            Activate 30-Minute Speed Alert
          </button>
        </form>
        )}

        {isPaid && watchers.length > 0 && (
          <div className="mt-5 border-t border-zinc-200 pt-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Your Active Watchers ({watchers.length})
            </div>
            <div className="mt-2 max-h-36 space-y-2 overflow-y-auto">
              {watchers.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-zinc-900">
                      {w.email} ·{" "}
                      <span className="text-emerald-700 font-mono">every {w.cadenceMinutes}m</span>
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {w.roleKeywords || "All roles"} ·{" "}
                      {w.stages.length ? w.stages.join(", ") : "All stages"}
                      {w.h1bOnly ? " · H-1B only" : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(w.id)}
                    className="p-1 text-zinc-400 hover:text-rose-600"
                    title="Delete watcher"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
