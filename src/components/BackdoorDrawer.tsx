"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import {
  AppliedJobRecord,
  EnrichedContact,
  JobOpportunity,
  PitchResponse,
  PitchTemplateId,
} from "@/lib/types";
import {
  buildDirectPitchTemplate,
  PITCH_TEMPLATES,
  suggestDefaultTemplate,
} from "@/lib/pitch-templates";
import {
  getAppliedJobsServerSnapshot,
  getAppliedJobsSnapshot,
  isJobApplied,
  markJobApplied,
  subscribeAppliedJobs,
  unmarkJobApplied,
} from "@/lib/applied-jobs";

interface BackdoorDrawerProps {
  job: JobOpportunity | null;
  onClose: () => void;
  appliedJobs?: Record<string, AppliedJobRecord>;
  onMarkApplied?: (job: JobOpportunity) => void;
  onUnmarkApplied?: (jobId: string) => void;
  userEmail?: string | null;
}

function formatAddedFull(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Recently added";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatAppliedDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Recently";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function readStoredString(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

interface DrawerContentProps {
  job: JobOpportunity;
  onClose: () => void;
  appliedJobs: Record<string, AppliedJobRecord>;
  onMarkApplied: (job: JobOpportunity) => void;
  onUnmarkApplied: (jobId: string) => void;
  userEmail?: string | null;
}

function BackdoorDrawerContent({
  job,
  onClose,
  appliedJobs,
  onMarkApplied,
  onUnmarkApplied,
  userEmail,
}: DrawerContentProps) {
  const [candidateName, setCandidateName] = useState(() => readStoredString("sente_name"));
  const [candidateBackground, setCandidateBackground] = useState(
    () => readStoredString("sente_bg") || readStoredString("sente_profile_full").slice(0, 600)
  );
  const [channel, setChannel] = useState<"email" | "linkedin">("email");
  const [templateId, setTemplateId] = useState<PitchTemplateId>(() =>
    suggestDefaultTemplate(
      job,
      readStoredString("sente_bg") || readStoredString("sente_profile_full")
    )
  );

  const [aiPitchCache, setAiPitchCache] = useState<Record<string, PitchResponse>>({});
  const [enhancing, setEnhancing] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Silent backend contact enrichment
  const [contacts, setContacts] = useState<EnrichedContact[]>([]);
  const [enrichLoading, setEnrichLoading] = useState(false);
  const [enrichNotice, setEnrichNotice] = useState<string | null>(null);
  const [showUpgradeCta, setShowUpgradeCta] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<"pro" | "sprint" | null>(null);
  const [selectedRecipient, setSelectedRecipient] = useState<string | undefined>(undefined);

  // Application tracking prompt inside drawer
  const [showApplyPrompt, setShowApplyPrompt] = useState(false);

  const applied = isJobApplied(appliedJobs, job.id);
  const appliedRecord = appliedJobs[job.id];

  const cacheKey = `${channel}::${templateId}::${selectedRecipient || ""}`;
  const instantTemplatePitch = buildDirectPitchTemplate({
    job,
    candidateName,
    candidateBackground,
    channel,
    recipientName: selectedRecipient,
    templateId,
  });
  const activePitch: PitchResponse = aiPitchCache[cacheKey] || instantTemplatePitch;

  async function enhancePitchWithAi(
    targetChannel: "email" | "linkedin",
    targetTemplateId: PitchTemplateId,
    recipientName?: string
  ) {
    setEnhancing(true);
    setAiNotice(null);
    const targetKey = `${targetChannel}::${targetTemplateId}::${recipientName || ""}`;
    try {
      const res = await fetch("/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job,
          candidateName,
          candidateBackground,
          channel: targetChannel,
          recipientName,
          templateId: targetTemplateId,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as PitchResponse;
        setAiPitchCache((prev) => ({ ...prev, [targetKey]: data }));
        if (data.source === "template") {
          setAiNotice("Instant funding-aware template ready to copy & send.");
        }
      } else {
        setAiNotice("Instant template ready below.");
      }
    } catch {
      setAiNotice("Instant template ready below.");
    } finally {
      setEnhancing(false);
    }
  }

  async function revealDirectContacts() {
    setEnrichLoading(true);
    setEnrichNotice(null);
    setShowUpgradeCta(false);
    try {
      const res = await fetch("/api/enrich/salesql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: job.startup.name,
          domain: job.startup.domain,
          jobTitle: job.title,
          department: job.department,
          founderName: job.startup.founderName,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.contacts) && data.contacts.length > 0) {
        setContacts(data.contacts);
      } else {
        setShowUpgradeCta(true);
        setEnrichNotice(
          "Direct Founder/VP verified email & phone lookup is a First-Mover Pro feature. Use the LinkedIn Search or email pattern above right now, or upgrade to unlock instant lookup."
        );
      }
    } catch {
      setEnrichNotice("Could not fetch live contacts right now. Try the LinkedIn link above.");
    } finally {
      setEnrichLoading(false);
    }
  }

  async function startCheckout(plan: "pro" | "sprint") {
    setCheckoutPlan(plan);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          email: userEmail || undefined,
        }),
      });
      const data = await res.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setEnrichNotice(data.error || "Unable to open checkout right now. View /#pricing.");
    } catch {
      setEnrichNotice("Network error opening checkout. View /#pricing.");
    } finally {
      setCheckoutPlan(null);
    }
  }

  function handleSaveProfile(nameVal: string, bgVal: string) {
    setCandidateName(nameVal);
    setCandidateBackground(bgVal);
    if (typeof window !== "undefined") {
      localStorage.setItem("sente_name", nameVal);
      localStorage.setItem("sente_bg", bgVal);
    }
  }

  function copyText(text: string, field: string) {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  }

  function handleOpenPostLink() {
    if (!applied) {
      setShowApplyPrompt(true);
    }
  }

  function handleConfirmApplied() {
    onMarkApplied(job);
    setShowApplyPrompt(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35 backdrop-blur-xs">
      <div className="relative flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-zinc-950">{job.startup.name}</span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                {job.startup.fundingAmount}
              </span>
              {job.isInternship && (
                <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800">
                  Intern
                </span>
              )}
              {job.isNewGrad && (
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                  New Grad
                </span>
              )}
              {!job.isInternship && !job.isNewGrad && job.isEntryLevel && (
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                  Entry
                </span>
              )}
              {job.startup.h1bVerified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                  <ShieldCheck className="h-3 w-3" /> H-1B Verified Sponsor
                  {job.startup.h1bApprovalsRecent > 0
                    ? ` (${job.startup.h1bApprovalsRecent})`
                    : ""}
                </span>
              )}
              {job.optFriendly && !job.requiresUsCitizenship && (
                <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-cyan-800">
                  OPT / Intern Friendly
                </span>
              )}
              {applied && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                  <CheckCircle2 className="h-3 w-3" /> Applied
                </span>
              )}
            </div>
            <h2 className="mt-1.5 font-serif text-2xl text-zinc-950">{job.title}</h2>
            {(job.salaryRange || job.experienceYears) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {job.salaryRange && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
                    {job.salaryRange}
                  </span>
                )}
                {job.experienceYears && (
                  <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-xs font-medium text-zinc-700">
                    {job.experienceYears} experience
                  </span>
                )}
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span>
                {job.location} · {job.workMode}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600">
                <Clock className="h-3 w-3" /> Added {formatAddedFull(job.postedAt)}
              </span>
              <span>·</span>
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleOpenPostLink}
                className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-800 underline decoration-zinc-300 hover:text-zinc-950"
              >
                <Link2 className="h-3 w-3" /> {job.sourceName} ↗
              </a>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Inline Application Tracking Prompt / Status Strip */}
        {showApplyPrompt && !applied && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-6 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-950">
                Did you apply to this post?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmApplied}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  <Check className="h-3 w-3" /> Yes, mark as applied
                </button>
                <button
                  type="button"
                  onClick={() => setShowApplyPrompt(false)}
                  className="rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
                >
                  Not yet
                </button>
              </div>
            </div>
          </div>
        )}

        {applied && (
          <div className="border-b border-emerald-200/80 bg-emerald-50/70 px-6 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                Marked as Applied
                {appliedRecord?.appliedAt ? ` · ${formatAppliedDate(appliedRecord.appliedAt)}` : ""}
              </span>
              <button
                type="button"
                onClick={() => onUnmarkApplied(job.id)}
                className="rounded-full border border-zinc-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-950"
              >
                Unmark
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Funding Brief */}
          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Why Now · Funding Context
            </div>
            <p className="mt-1.5 text-sm text-zinc-800">{job.startup.fundingSummary}</p>
            <p className="mt-2 text-xs text-zinc-500">
              <strong className="text-zinc-700">Stage:</strong> {job.startup.stage} ·{" "}
              <strong className="text-zinc-700">Backed by:</strong> {job.startup.leadInvestors}
            </p>
          </div>

          {/* Decision Maker */}
          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-700">
                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                Direct Decision Maker
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={revealDirectContacts}
                  disabled={enrichLoading}
                  className="inline-flex items-center gap-1 rounded-full bg-zinc-950 px-3 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {enrichLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Search className="h-3 w-3" />
                  )}
                  Reveal Direct Contact
                </button>
                <a
                  href={job.decisionMaker.linkedinSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-950"
                >
                  LinkedIn ↗
                </a>
              </div>
            </div>

            <div className="mt-2 text-sm font-semibold text-zinc-950">
              {job.decisionMaker.nameHint
                ? `${job.decisionMaker.nameHint} — ${job.decisionMaker.targetRole}`
                : job.decisionMaker.targetRole}
            </div>

            <div className="mt-2 flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs">
              <span className="font-mono text-zinc-600">
                Email pattern:{" "}
                <strong className="text-zinc-950">{job.decisionMaker.emailPattern}</strong>
              </span>
              <button
                type="button"
                onClick={() => copyText(job.decisionMaker.emailPattern, "email")}
                className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-950"
              >
                {copiedField === "email" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </>
                )}
              </button>
            </div>

            {enrichNotice && (
              <div className="mt-3 rounded-xl border border-zinc-200 bg-white p-3 text-xs text-zinc-700 space-y-2.5">
                <p>{enrichNotice}</p>
                {showUpgradeCta && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={checkoutPlan !== null}
                      onClick={() => void startCheckout("pro")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
                    >
                      {checkoutPlan === "pro" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Crown className="h-3 w-3 text-amber-300" />
                      )}
                      Upgrade to Pro ($19/mo)
                    </button>
                    <button
                      type="button"
                      disabled={checkoutPlan !== null}
                      onClick={() => void startCheckout("sprint")}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-[11px] font-medium text-zinc-800 hover:border-zinc-500 disabled:opacity-60"
                    >
                      {checkoutPlan === "sprint" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : null}
                      60-Day Sprint ($49)
                    </button>
                    <Link
                      href="/#pricing"
                      className="text-[11px] font-medium text-zinc-500 underline hover:text-zinc-900"
                    >
                      Compare plans
                    </Link>
                  </div>
                )}
              </div>
            )}

            {contacts.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-zinc-200 pt-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-700">
                  Verified Contacts at {job.startup.domain}
                </div>
                {contacts.map((person) => (
                  <div
                    key={person.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-zinc-950">{person.name}</div>
                      <div className="text-[11px] text-zinc-500">{person.title}</div>
                      {person.email && (
                        <div className="mt-0.5 font-mono text-[11px] text-emerald-700">
                          {person.email}
                        </div>
                      )}
                      {person.phone && (
                        <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {person.phone}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {person.linkedinUrl && (
                        <a
                          href={person.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100"
                        >
                          LinkedIn ↗
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRecipient(person.name);
                        }}
                        className="rounded-full bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                      >
                        Pitch {person.name.split(" ")[0]}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-2 text-xs text-zinc-500">{job.decisionMaker.outreachAngle}</p>
          </div>

          {/* Your 1-Line Proof Point */}
          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                Your 1-Line Proof Point
              </label>
              <span className="text-[11px] text-zinc-400">Live-updates template</span>
            </div>
            <div className="mt-2 grid gap-2">
              <input
                type="text"
                value={candidateName}
                onChange={(e) => handleSaveProfile(e.target.value, candidateBackground)}
                placeholder="Your first name"
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
              <textarea
                rows={2}
                value={candidateBackground}
                onChange={(e) => handleSaveProfile(candidateName, e.target.value)}
                placeholder="e.g., US college senior who led campus growth + B2B GTM internship (or: 4y AE closing $1.4M ARR; F-1 OPT ready)..."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Direct Pitch Generator — Always Instant & Non-Blank */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-900">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                {selectedRecipient
                  ? `Direct Pitch for ${selectedRecipient}`
                  : "Ready-to-Send Direct Pitch"}
              </div>
              <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setChannel("email")}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${
                    channel === "email"
                      ? "bg-zinc-950 text-white font-medium"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  <Mail className="h-3 w-3" /> Email
                </button>
                <button
                  type="button"
                  onClick={() => setChannel("linkedin")}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${
                    channel === "linkedin"
                      ? "bg-zinc-950 text-white font-medium"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  <MessageSquare className="h-3 w-3" /> LinkedIn DM
                </button>
              </div>
            </div>

            {/* Template Selector Pills */}
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-500">
                <span>Choose angle (renders instantly):</span>
                <span className="font-mono text-[10px] text-emerald-700">
                  {activePitch.source === "gemini" ? "AI Enhanced" : "Instant Template"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PITCH_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplateId(tpl.id)}
                    title={tpl.description}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      templateId === tpl.id
                        ? "bg-zinc-950 text-white"
                        : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 hover:text-zinc-950"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 space-y-3">
              {activePitch.subject && (
                <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs">
                  <span className="text-zinc-800">
                    <strong className="text-zinc-500">Subject:</strong> {activePitch.subject}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(activePitch.subject!, "subject")}
                    className="ml-2 text-zinc-500 hover:text-zinc-950 shrink-0"
                    aria-label="Copy subject"
                  >
                    {copiedField === "subject" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              )}

              <pre
                data-testid="direct-pitch-body"
                className="whitespace-pre-wrap rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-sans text-xs leading-relaxed text-zinc-800"
              >
                {activePitch.body}
              </pre>

              {aiNotice && <p className="text-[11px] text-zinc-500">{aiNotice}</p>}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={enhancing}
                  onClick={() => void enhancePitchWithAi(channel, templateId, selectedRecipient)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-950 disabled:opacity-60"
                >
                  {enhancing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Enhancing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                      {activePitch.source === "gemini" ? "Regenerate with AI" : "Enhance with AI"}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      activePitch.subject
                        ? `Subject: ${activePitch.subject}\n\n${activePitch.body}`
                        : activePitch.body,
                      "body"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  {copiedField === "body" ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied Pitch
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Full Pitch
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-6 py-4">
          <a
            href={job.sourceBoardUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-zinc-500 hover:text-zinc-950"
          >
            All {job.startup.name} roles ({job.sourceName}) ↗
          </a>
          <div className="flex items-center gap-2">
            {!applied && (
              <button
                type="button"
                onClick={() => onMarkApplied(job)}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-950"
              >
                <Check className="h-3.5 w-3.5" /> Mark Applied
              </button>
            )}
            <a
              href={job.applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleOpenPostLink}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Open Original Post
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BackdoorDrawer({
  job,
  onClose,
  appliedJobs: externalAppliedJobs,
  onMarkApplied: externalMarkApplied,
  onUnmarkApplied: externalUnmarkApplied,
  userEmail,
}: BackdoorDrawerProps) {
  const storeAppliedJobs = useSyncExternalStore(
    subscribeAppliedJobs,
    getAppliedJobsSnapshot,
    getAppliedJobsServerSnapshot
  );

  if (!job) return null;

  const appliedJobs = externalAppliedJobs ?? storeAppliedJobs;
  const handleMarkApplied = externalMarkApplied ?? ((target: JobOpportunity) => void markJobApplied(target));
  const handleUnmarkApplied = externalUnmarkApplied ?? ((jobId: string) => void unmarkJobApplied(jobId));

  return (
    <BackdoorDrawerContent
      key={job.id}
      job={job}
      onClose={onClose}
      appliedJobs={appliedJobs}
      onMarkApplied={handleMarkApplied}
      onUnmarkApplied={handleUnmarkApplied}
      userEmail={userEmail}
    />
  );
}
