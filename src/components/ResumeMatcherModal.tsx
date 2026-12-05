"use client";

import { useState } from "react";
import { FileText, Loader2, Sparkles, Upload, X } from "lucide-react";

interface ResumeMatcherModalProps {
  open: boolean;
  onClose: () => void;
  onMatched: (profileText: string, linkedinUrl: string) => void;
  initialProfile?: string;
  initialLinkedin?: string;
}

const PERSONA_PRESETS = [
  {
    id: "student",
    label: "College Student / Intern",
    text: "US college junior studying Economics & Business. Looking for summer 2026 Product Management Intern, Growth Intern, or BDR/GTM Intern roles at freshly funded Seed–Series B US startups. Led campus startup club and grew student newsletter to 1,200 readers.",
  },
  {
    id: "new-grad",
    label: "New Grad",
    text: "Class of 2026 New Grad (0-1 years experience) targeting Associate Product Manager, Business Operations Associate, Chief of Staff Associate, or SDR/BDR roles at high-growth US startups. Completed 2 startup GTM & product internships.",
  },
  {
    id: "opt-h1b",
    label: "F-1 OPT / H-1B",
    text: "International graduate on F-1 OPT (work authorized in the US, seeking H-1B sponsoring startups). 2 years of experience in Product Operations, Strategy & GTM analytics across B2B SaaS. Looking for OPT-friendly / H-1B-sponsoring US startup roles.",
  },
  {
    id: "gtm",
    label: "GTM Operator",
    text: "4+ years B2B SaaS Account Executive & GTM Operator. Closed $1.4M ARR in seed-to-Series B environments, built outbound playbooks, and partnered directly with founders. Looking for Founding AE, GTM Lead, or Chief of Staff roles.",
  },
] as const;

export function ResumeMatcherModal({
  open,
  onClose,
  onMatched,
  initialProfile = "",
  initialLinkedin = "",
}: ResumeMatcherModalProps) {
  if (!open) return null;

  return (
    <ResumeMatcherForm
      key={`${initialProfile}|${initialLinkedin}`}
      onClose={onClose}
      onMatched={onMatched}
      initialProfile={initialProfile}
      initialLinkedin={initialLinkedin}
    />
  );
}

function ResumeMatcherForm({
  onClose,
  onMatched,
  initialProfile,
  initialLinkedin,
}: Omit<ResumeMatcherModalProps, "open"> & {
  initialProfile: string;
  initialLinkedin: string;
}) {
  const [linkedinUrl, setLinkedinUrl] = useState(() => {
    if (initialLinkedin) return initialLinkedin;
    if (typeof window === "undefined") return "";
    return localStorage.getItem("sente_linkedin") || "";
  });

  const [profileText, setProfileText] = useState(() => {
    if (initialProfile) return initialProfile;
    if (typeof window === "undefined") return "";
    return (
      localStorage.getItem("sente_profile_full") ||
      localStorage.getItem("sente_bg") ||
      ""
    );
  });

  const [fileName, setFileName] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setReadingFile(true);
    try {
      const raw = await file.text();
      // Extract clean readable text from txt/md/pdf binary streams
      const cleaned = raw
        .replace(/[^\x20-\x7E\n]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 4000);
      if (cleaned.length > 30) {
        setProfileText(cleaned);
      }
    } finally {
      setReadingFile(false);
    }
  }

  function handleClearSaved() {
    setProfileText("");
    setLinkedinUrl("");
    setFileName(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("sente_bg");
      localStorage.removeItem("sente_profile_full");
      localStorage.removeItem("sente_linkedin");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profileText.trim() && !linkedinUrl.trim()) return;
    if (typeof window !== "undefined") {
      localStorage.setItem("sente_bg", profileText.trim().slice(0, 600));
      localStorage.setItem("sente_profile_full", profileText.trim());
      localStorage.setItem("sente_linkedin", linkedinUrl.trim());
    }
    onMatched(profileText.trim(), linkedinUrl.trim());
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" /> SMART PROFILE MATCHER
            </div>
            <h2 className="mt-1 font-serif text-2xl text-zinc-950">
              Find the exact roles built for you
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Drop your resume, pick a starter persona, or paste your LinkedIn. We&apos;ll rank
              matching non-engineering startup roles and pre-fill your Direct Pitches.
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {/* 1-click persona starter chips */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                1-Click Starter Personas
              </span>
              {(profileText.trim() || linkedinUrl.trim()) && (
                <button
                  type="button"
                  onClick={handleClearSaved}
                  className="text-[11px] text-zinc-400 underline hover:text-zinc-900"
                >
                  Clear saved profile
                </button>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PERSONA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setProfileText(preset.text)}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-zinc-950 hover:bg-zinc-950 hover:text-white cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">
              LinkedIn Profile URL <span className="text-zinc-400">(optional)</span>
            </label>
            <input
              type="text"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="linkedin.com/in/yourname"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-700">
                Upload Resume or Paste Your Background
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 hover:text-zinc-950">
                {readingFile ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Upload className="h-3 w-3" />
                )}
                {fileName ? fileName.slice(0, 22) : "Upload .txt / .pdf"}
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={4}
              value={profileText}
              onChange={(e) => setProfileText(e.target.value)}
              placeholder="e.g., College junior / New Grad / F-1 OPT targeting Product, Growth, Ops, or AE roles at funded US startups..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!profileText.trim() && !linkedinUrl.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            Match Me Across Live Startup Roles
          </button>
        </form>
      </div>
    </div>
  );
}
