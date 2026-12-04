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

export function ResumeMatcherModal({
  open,
  onClose,
  onMatched,
  initialProfile = "",
  initialLinkedin = "",
}: ResumeMatcherModalProps) {
  const [linkedinUrl, setLinkedinUrl] = useState(initialLinkedin);
  const [profileText, setProfileText] = useState(initialProfile);
  const [fileName, setFileName] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  if (!open) return null;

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
              Drop your resume or paste your background + LinkedIn. We&apos;ll rank the top
              matching non-engineering startup roles and pre-fill your Direct Pitches.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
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
              placeholder="e.g., 5+ years Enterprise Account Executive in B2B AI/SaaS. Closed $1.8M ARR last year, looking for Series A–C remote or SF roles..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!profileText.trim() && !linkedinUrl.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            Match Me Across 2,700+ Live Roles
          </button>
        </form>
      </div>
    </div>
  );
}
