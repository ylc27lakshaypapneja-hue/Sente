"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock,
  Copy,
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
import { EnrichedContact, JobOpportunity, PitchResponse } from "@/lib/types";

interface BackdoorDrawerProps {
  job: JobOpportunity | null;
  onClose: () => void;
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

export function BackdoorDrawer({ job, onClose }: BackdoorDrawerProps) {
  const [candidateName, setCandidateName] = useState("");
  const [candidateBackground, setCandidateBackground] = useState("");
  const [channel, setChannel] = useState<"email" | "linkedin">("email");
  const [pitch, setPitch] = useState<PitchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Silent backend contact enrichment
  const [contacts, setContacts] = useState<EnrichedContact[]>([]);
  const [enrichLoading, setEnrichLoading] = useState(false);
  const [enrichNotice, setEnrichNotice] = useState<string | null>(null);
  const [selectedRecipient, setSelectedRecipient] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setCandidateName(localStorage.getItem("sente_name") || "");
    setCandidateBackground(localStorage.getItem("sente_bg") || "");
  }, []);

  useEffect(() => {
    if (!job) {
      setPitch(null);
      setContacts([]);
      setEnrichNotice(null);
      setSelectedRecipient(undefined);
      return;
    }
    setContacts([]);
    setEnrichNotice(null);
    setSelectedRecipient(undefined);
    void generatePitch(job, channel, undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, channel]);

  async function generatePitch(
    targetJob: JobOpportunity,
    targetChannel: "email" | "linkedin",
    recipientName?: string
  ) {
    setLoading(true);
    try {
      const res = await fetch("/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job: targetJob,
          candidateName,
          candidateBackground,
          channel: targetChannel,
          recipientName,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as PitchResponse;
        setPitch(data);
      }
    } finally {
      setLoading(false);
    }
  }

  async function revealDirectContacts() {
    if (!job) return;
    setEnrichLoading(true);
    setEnrichNotice(null);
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
        setEnrichNotice(
          `Direct contact lookup is available on Pro — use the LinkedIn Search or email pattern above right now.`
        );
      }
    } catch {
      setEnrichNotice("Could not fetch live contacts right now. Try the LinkedIn link above.");
    } finally {
      setEnrichLoading(false);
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

  if (!job) return null;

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
              {job.startup.h1bVerified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                  <ShieldCheck className="h-3 w-3" /> H-1B ({job.startup.h1bApprovalsRecent} recent)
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
                className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-800 underline decoration-zinc-300 hover:text-zinc-950"
              >
                <Link2 className="h-3 w-3" /> {job.sourceName} ↗
              </a>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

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
              <div className="mt-3 rounded-xl border border-zinc-200 bg-white p-2.5 text-xs text-zinc-600">
                {enrichNotice}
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
                        onClick={() => {
                          setSelectedRecipient(person.name);
                          void generatePitch(job, channel, person.name);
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
              <span className="text-[11px] text-zinc-400">Saved automatically</span>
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
                placeholder="e.g., Closed $1.4M ARR in enterprise logos at a Series A AI startup (or: Scaled PLG pipeline 3x as Growth Lead)..."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Direct Pitch Generator */}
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

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin text-zinc-900" />
                Writing funding-tied pitch for {job.startup.name}...
              </div>
            ) : pitch ? (
              <div className="mt-3 space-y-3">
                {pitch.subject && (
                  <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs">
                    <span className="text-zinc-800">
                      <strong className="text-zinc-500">Subject:</strong> {pitch.subject}
                    </span>
                    <button
                      onClick={() => copyText(pitch.subject!, "subject")}
                      className="ml-2 text-zinc-500 hover:text-zinc-950 shrink-0"
                    >
                      {copiedField === "subject" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                )}

                <pre className="whitespace-pre-wrap rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-sans text-xs leading-relaxed text-zinc-800">
                  {pitch.body}
                </pre>

                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => generatePitch(job, channel, selectedRecipient)}
                    className="rounded-full border border-zinc-300 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-950"
                  >
                    Regenerate Pitch
                  </button>
                  <button
                    onClick={() =>
                      copyText(
                        pitch.subject ? `Subject: ${pitch.subject}\n\n${pitch.body}` : pitch.body,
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
            ) : null}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex items-center justify-between border-t border-zinc-200 px-6 py-4 bg-zinc-50">
          <a
            href={job.sourceBoardUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-zinc-500 hover:text-zinc-950"
          >
            All {job.startup.name} roles ({job.sourceName}) ↗
          </a>
          <a
            href={job.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Open Original Post
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
