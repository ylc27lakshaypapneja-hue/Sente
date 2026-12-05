"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bell,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { JobOpportunity, RoleFunction } from "@/lib/types";
import { SECTORS, STAGES } from "@/lib/startups";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { BackdoorDrawer } from "./BackdoorDrawer";
import { AlertModal } from "./AlertModal";
import { ResumeMatcherModal } from "./ResumeMatcherModal";
import { AuthModal } from "./AuthModal";

interface MatchedJob extends JobOpportunity {
  matchScore: number;
  matchReason: string;
}

interface MatchResponse {
  detectedFunction: string;
  detectedSkills: string[];
  candidateYears: number | null;
  totalEvaluated: number;
  matches: MatchedJob[];
}

const ROLE_FUNCTIONS: RoleFunction[] = [
  "Sales & GTM",
  "Product & Design",
  "Growth & Marketing",
  "Ops & Chief of Staff",
  "Partnerships & CS",
  "Finance, Legal & People",
];

interface JobsResponse {
  jobs: JobOpportunity[];
  totalMatched: number;
  hasMore: boolean;
  functionCounts?: Record<string, number>;
  stats: {
    totalLiveJobs: number;
    startupsTracked: number;
    fresh24hCount: number;
    h1bCount: number;
  };
  syncedAt: string;
}

function formatAge(hoursAgo: number): string {
  if (hoursAgo < 1) return `${Math.max(4, Math.round(hoursAgo * 60))}m ago`;
  if (hoursAgo < 24) return `${Math.round(hoursAgo)}h ago`;
  const days = Math.round(hoursAgo / 24);
  return `${days}d ago`;
}

function formatAddedAt(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Recently added";
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  if (isToday) return `Added today, ${timeStr}`;
  const dayStr = date.toLocaleDateString([], { month: "short", day: "numeric" });
  return `Added ${dayStr}, ${timeStr}`;
}

export function RadarClient() {
  const searchParams = useSearchParams();
  const [stage, setStage] = useState("all");
  const [sector, setSector] = useState("all");
  const [workMode, setWorkMode] = useState("all");
  const [roleFn, setRoleFn] = useState("all");
  const [h1bOnly, setH1bOnly] = useState(false);
  const [freshOnly, setFreshOnly] = useState(false);
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get("q") || "");

  const [data, setData] = useState<JobsResponse | null>(null);
  const [jobsList, setJobsList] = useState<JobOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobOpportunity | null>(null);
  const [alertOpen, setAlertOpen] = useState(searchParams.get("alert") === "1");
  const [upgradedBanner, setUpgradedBanner] = useState(searchParams.get("upgraded") === "1");
  const [resumeOpen, setResumeOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResponse | null>(null);
  const [matching, setMatching] = useState(false);
  const [liveClock, setLiveClock] = useState("");
  const [fetchError, setFetchError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data: u }) => {
      setUserEmail(u.user?.email ?? null);
      // If returning from a succeeded Dodo checkout, mark profile plan as Pro / Sprint
      if (
        u.user &&
        searchParams.get("upgraded") === "1" &&
        searchParams.get("status") !== "failed"
      ) {
        const plan = searchParams.get("plan") === "sprint" ? "sprint" : "pro";
        void supabase.auth.updateUser({ data: { plan } });
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      setUserEmail(session?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [searchParams]);

  const runProfileMatch = useCallback(async (profileText: string, linkedinUrl: string) => {
    if (!profileText && !linkedinUrl) return;
    setMatching(true);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileText, linkedinUrl }),
      });
      if (res.ok) {
        const json = (await res.json()) as MatchResponse;
        setMatchResult(json);
      }
    } finally {
      setMatching(false);
    }
  }, []);

  // Sync URL query params cleanly on navigation from home page
  useEffect(() => {
    const qParam = searchParams.get("q") || "";
    const fnParam = searchParams.get("fn") || "all";
    const alertParam = searchParams.get("alert") === "1";
    const matchedParam = searchParams.get("matched") === "1";
    setQuery(qParam);
    setDebouncedQuery(qParam);
    if (fnParam !== "all") setRoleFn(fnParam);
    if (alertParam) setAlertOpen(true);

    if (matchedParam && typeof window !== "undefined") {
      const savedProfile = localStorage.getItem("sente_profile_full") || localStorage.getItem("sente_bg") || "";
      const savedLinkedin = localStorage.getItem("sente_linkedin") || "";
      if (savedProfile || savedLinkedin) {
        void runProfileMatch(savedProfile, savedLinkedin);
      } else {
        setResumeOpen(true);
      }
    }
  }, [searchParams, runProfileMatch]);

  useEffect(() => {
    const tick = () => {
      setLiveClock(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const fetchJobs = useCallback(
    async (forceRefresh = false, offset = 0, silent = false) => {
      const reqId = ++requestIdRef.current;

      if (!silent) {
        if (offset > 0) setLoadingMore(true);
        else if (forceRefresh) setRefreshing(true);
        else setLoading(true);
      }
      setFetchError(null);

      try {
        const params = new URLSearchParams();
        if (stage !== "all") params.set("stage", stage);
        if (sector !== "all") params.set("sector", sector);
        if (workMode !== "all") params.set("workMode", workMode);
        if (roleFn !== "all") params.set("fn", roleFn);
        if (h1bOnly) params.set("h1b", "1");
        if (freshOnly) params.set("fresh", "1");
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (forceRefresh) params.set("refresh", "1");
        params.set("limit", "60");
        params.set("offset", String(offset));

        const res = await fetch(`/api/jobs?${params.toString()}`);
        if (reqId !== requestIdRef.current) return;

        if (!res.ok) {
          setFetchError("Live feed took a moment to respond. Click Retry.");
          return;
        }
        const json = (await res.json()) as JobsResponse;
        if (reqId !== requestIdRef.current) return;

        setData(json);
        setJobsList((prev) => (offset > 0 ? [...prev, ...json.jobs] : json.jobs));
      } catch {
        if (reqId === requestIdRef.current) {
          setFetchError("Connection interrupted while loading live roles. Click Retry.");
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [stage, sector, workMode, roleFn, h1bOnly, freshOnly, debouncedQuery]
  );

  function handleSelectFunction(fn: string) {
    setRoleFn(fn);
    // Clear search keyword when switching function tabs so a previous role search (like "Account Executive") never hides other functions
    if (query) {
      setQuery("");
      setDebouncedQuery("");
    }
  }

  function resetAllFilters() {
    setStage("all");
    setSector("all");
    setWorkMode("all");
    setRoleFn("all");
    setH1bOnly(false);
    setFreshOnly(false);
    setQuery("");
    setDebouncedQuery("");
  }

  useEffect(() => {
    void fetchJobs(false);
  }, [fetchJobs]);

  // Silently auto-refresh live feed every 5 minutes (backed by 5-min Edge CDN cache)
  useEffect(() => {
    const id = setInterval(() => {
      void fetchJobs(false, 0, true);
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [fetchJobs]);

  return (
    <div className="min-h-screen bg-zinc-50/50">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {upgradedBanner && (
          <div className="mb-6 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <span>
              <strong>Welcome to Sente First-Mover Pro!</strong> Your 30-minute real-time alerts and
              unlimited Direct Pitch access are now unlocked.
            </span>
            <button
              onClick={() => setUpgradedBanner(false)}
              className="rounded-full p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {/* Header + Live Clock */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live · Monitoring 200+ job portals</span>
              {liveClock && (
                <span className="border-l border-emerald-200 pl-2 font-mono text-[11px] text-emerald-700">
                  {liveClock}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-serif text-3xl tracking-tight text-zinc-950 sm:text-4xl">
              Non-engineering roles at funded startups
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              100% GTM, Sales, Product, Growth, Ops &amp; Chief of Staff roles from across 200+ job
              portals—zero engineering clutter.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setResumeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-900 shadow-xs transition hover:bg-emerald-100"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-700" />
              {matchResult ? "Edit My Profile" : "Match My Resume"}
            </button>
            <button
              onClick={() => fetchJobs(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 shadow-xs transition hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-emerald-600" : ""}`}
              />
              {refreshing ? "Syncing..." : "Refresh Live Feed"}
            </button>
            <button
              onClick={() => setAlertOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
            >
              <Bell className="h-3.5 w-3.5" />
              Save as 30-Min Alert
            </button>
          </div>
        </div>

        {/* Clean Stats Strip */}
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Job Portals Monitored
            </div>
            <div className="mt-1 font-serif text-3xl text-zinc-950">200+</div>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Live US Roles
            </div>
            <div className="mt-1 font-serif text-3xl text-zinc-950">
              {data?.stats.totalLiveJobs ?? "—"}
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">
              Added &lt; 24h Ago
            </div>
            <div className="mt-1 font-serif text-3xl text-emerald-900">
              {data?.stats.fresh24hCount ?? "—"}
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <div className="text-[11px] font-mono uppercase tracking-wider text-sky-600">
              H-1B Verified Roles
            </div>
            <div className="mt-1 font-serif text-3xl text-zinc-950">
              {data?.stats.h1bCount ?? "—"}
            </div>
          </div>
        </div>

        {/* Non-Engineering Function Pills */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleSelectFunction("all")}
            className={`rounded-full px-4 py-2 text-xs font-medium transition ${
              roleFn === "all"
                ? "bg-zinc-950 text-white shadow-xs"
                : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:text-zinc-950"
            }`}
          >
            All Non-Engineering
            {data?.stats.totalLiveJobs ? (
              <span className="ml-1.5 opacity-60 font-mono text-[10px]">
                {data.stats.totalLiveJobs.toLocaleString()}
              </span>
            ) : null}
          </button>
          {ROLE_FUNCTIONS.map((fn) => (
            <button
              key={fn}
              onClick={() => handleSelectFunction(fn)}
              className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                roleFn === fn
                  ? "bg-zinc-950 text-white shadow-xs"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:text-zinc-950"
              }`}
            >
              {fn}
              {data?.functionCounts?.[fn] ? (
                <span className="ml-1.5 opacity-60 font-mono text-[10px]">
                  {data.functionCounts[fn].toLocaleString()}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* Sleek Filter Bar */}
        <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs space-y-3">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search role, startup, or team (e.g., Account Executive, PM, Chief of Staff, Growth)..."
                className="w-full rounded-full border border-zinc-200 bg-zinc-50/70 py-2 pl-10 pr-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setDebouncedQuery("");
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 rounded-full p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="rounded-full border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-sm text-zinc-800 focus:border-zinc-400 focus:bg-white focus:outline-none md:col-span-3"
            >
              <option value="all">All Sectors</option>
              {SECTORS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="rounded-full border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-sm text-zinc-800 focus:border-zinc-400 focus:bg-white focus:outline-none md:col-span-2"
            >
              <option value="all">Any Mode</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Onsite">Onsite</option>
            </select>

            <button
              onClick={() => setH1bOnly((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition md:col-span-2 ${
                h1bOnly
                  ? "border-sky-300 bg-sky-50 text-sky-800"
                  : "border-zinc-200 bg-zinc-50/70 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              H-1B Only
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {["all", ...STAGES].map((st) => (
                <button
                  key={st}
                  onClick={() => setStage(st)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    stage === st
                      ? "bg-zinc-950 text-white"
                      : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-950"
                  }`}
                >
                  {st === "all" ? "All Stages" : st}
                </button>
              ))}
            </div>

            <button
              onClick={() => setFreshOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs transition ${
                freshOnly
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-950"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Added &lt; 24h Only
            </button>
          </div>
        </div>

        {/* Feed Status */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span>
            Showing <strong className="text-zinc-900">{jobsList.length}</strong> of{" "}
            <strong className="text-zinc-900">{data?.totalMatched ?? 0}</strong> matching live US
            roles
          </span>
          {data?.syncedAt && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Auto-refreshing every 5m · Last sync: {new Date(data.syncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        {/* Personalized Match Banner */}
        {matching && (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center text-xs text-emerald-900">
            <RefreshCw className="mx-auto h-4 w-4 animate-spin text-emerald-700" />
            <p className="mt-2 font-medium">Scoring 2,700+ live roles against your background...</p>
          </div>
        )}

        {matchResult && !matching && (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5" /> Personalized For Your Background
                </div>
                <p className="mt-1 text-sm text-zinc-900">
                  Best-fit track: <strong>{matchResult.detectedFunction}</strong> · Found{" "}
                  <strong>{matchResult.matches.length} top matches</strong> out of{" "}
                  {matchResult.totalEvaluated.toLocaleString()} live roles.
                </p>
                {matchResult.detectedSkills.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {matchResult.detectedSkills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 font-mono text-[11px] text-emerald-800"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMatchResult(null)}
                className="rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-950"
              >
                Show All 2,700+ Roles
              </button>
            </div>
          </div>
        )}

        {/* Jobs Feed */}
        <div className="mt-3 space-y-2.5">
          {matchResult ? (
            <>
              {(userEmail ? matchResult.matches : matchResult.matches.slice(0, 5)).map((job) => (
                <div
                  key={`match-${job.id}`}
                  onClick={() => setSelectedJob(job)}
                  className="group cursor-pointer rounded-2xl border border-emerald-200/80 bg-white p-4 sm:p-5 transition hover:border-zinc-900 hover:shadow-md hover:shadow-zinc-900/[0.04]"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-zinc-950 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {job.matchScore}% Match
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`https://www.google.com/s2/favicons?domain=${job.startup.domain}&sz=64`}
                            alt={job.startup.name}
                            className="h-4 w-4 rounded object-contain"
                          />
                          {job.startup.name}
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                          {job.startup.fundingAmount}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700">
                          {job.roleFunction}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-zinc-900 group-hover:text-zinc-950">
                          {job.title}
                        </h3>
                        {job.salaryRange && (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                            {job.salaryRange}
                          </span>
                        )}
                        {job.experienceYears && (
                          <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                            {job.experienceYears}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs font-medium text-emerald-700">
                        Why you match: {job.matchReason}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                        <span>{job.location}</span>
                        <span>·</span>
                        <span className="font-medium text-zinc-700">{job.workMode}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600">
                          <Clock className="h-3 w-3 text-zinc-400" />
                          {formatAddedAt(job.postedAt)} ({formatAge(job.hoursAgo)})
                        </span>
                        <span>·</span>
                        <a
                          href={job.applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950"
                        >
                          Source: {job.sourceName}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedJob(job);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Direct Pitch
                    </button>
                  </div>
                </div>
              ))}

              {/* Soft Login Gate after Top 5 Matches */}
              {!userEmail && matchResult.matches.length > 5 && (
                <div className="mt-4 rounded-2xl border-2 border-zinc-950 bg-white p-6 text-center shadow-lg">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-900">
                    <Lock className="h-4 w-4" />
                  </div>
                  <h3 className="mt-3 font-serif text-2xl text-zinc-950">
                    Unlock {matchResult.matches.length - 5} more personalized matches
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs text-zinc-500">
                    Sign in free with a 1-click email link to view all {matchResult.matches.length}{" "}
                    matched roles, save your resume profile, and get 30-minute alerts when new
                    matches drop.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-6 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
                  >
                    Sign In Free With Email →
                  </button>
                </div>
              )}
            </>
          ) : fetchError ? (
            <div className="rounded-2xl border border-rose-200 bg-white py-14 text-center">
              <p className="text-sm font-medium text-zinc-800">{fetchError}</p>
              <button
                onClick={() => fetchJobs(false, 0)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-5 py-2 text-xs font-medium text-white hover:bg-zinc-800"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry Live Feed
              </button>
            </div>
          ) : loading ? (
            <div className="rounded-2xl border border-zinc-200 bg-white py-16 text-center text-sm text-zinc-500">
              <RefreshCw className="mx-auto h-5 w-5 animate-spin text-zinc-900" />
              <p className="mt-3">Syncing live roles across 200+ portals...</p>
            </div>
          ) : jobsList.length > 0 ? (
            <>
              {jobsList.map((job) => (
                <div
                  key={job.id}
                  onClick={() => setSelectedJob(job)}
                  className="group cursor-pointer rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 transition hover:border-zinc-400 hover:shadow-md hover:shadow-zinc-900/[0.04]"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-950">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`https://www.google.com/s2/favicons?domain=${job.startup.domain}&sz=64`}
                            alt={job.startup.name}
                            className="h-4 w-4 rounded object-contain"
                          />
                          {job.startup.name}
                        </span>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                        {job.startup.fundingAmount}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700">
                        {job.roleFunction}
                      </span>
                      <span className="rounded-full bg-zinc-50 border border-zinc-200/80 px-2.5 py-0.5 text-[11px] text-zinc-500">
                        {job.startup.sector}
                      </span>
                      {job.startup.h1bVerified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                          <ShieldCheck className="h-3 w-3" /> H-1B
                        </span>
                      )}
                      {job.isFresh24h && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                          <Zap className="h-3 w-3" /> {formatAge(job.hoursAgo)}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-zinc-900 group-hover:text-zinc-950">
                        {job.title}
                      </h3>
                      {job.salaryRange && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                          {job.salaryRange}
                        </span>
                      )}
                      {job.experienceYears && (
                        <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                          {job.experienceYears}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                      <span>{job.location}</span>
                      <span>·</span>
                      <span className="font-medium text-zinc-700">{job.workMode}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600">
                        <Clock className="h-3 w-3 text-zinc-400" />
                        {formatAddedAt(job.postedAt)} ({formatAge(job.hoursAgo)})
                      </span>
                      <span>·</span>
                      <a
                        href={job.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950"
                      >
                        Source: {job.sourceName}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedJob(job);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-medium text-zinc-900 transition group-hover:border-zinc-950 group-hover:bg-zinc-950 group-hover:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Direct Pitch
                    </button>
                  </div>
                  </div>
                </div>
              ))}
              {data?.hasMore && (
                <div className="pt-4 text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => fetchJobs(false, jobsList.length)}
                    className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-6 py-2.5 text-xs font-semibold text-zinc-900 shadow-xs transition hover:border-zinc-950 hover:bg-zinc-950 hover:text-white disabled:opacity-50"
                  >
                    {loadingMore
                      ? "Loading more roles..."
                      : `Load More Roles (${(data.totalMatched - jobsList.length).toLocaleString()} remaining)`}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white py-14 text-center">
              <p className="text-sm font-medium text-zinc-800">
                No live roles match these exact filters right now.
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Save this filter as a 30-minute alert so you&apos;re first the second one drops.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:border-zinc-500"
                >
                  Reset Filters
                </button>
                <button
                  onClick={() => setAlertOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  <Bell className="h-3.5 w-3.5" /> Alert Me Within 30 Mins
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Direct Pitch Drawer */}
        <BackdoorDrawer job={selectedJob} onClose={() => setSelectedJob(null)} />

        {/* 30-Min Alert Modal */}
        <AlertModal
          open={alertOpen}
          onClose={() => setAlertOpen(false)}
          activeFilters={{ stage, sector, workMode, h1bOnly, query }}
        />

        {/* Smart Resume / LinkedIn Matcher Modal */}
        <ResumeMatcherModal
          open={resumeOpen}
          onClose={() => setResumeOpen(false)}
          onMatched={(profileText, linkedinUrl) => void runProfileMatch(profileText, linkedinUrl)}
        />

        {/* 1-Click Supabase Magic Link Auth Modal */}
        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          title="Unlock all your personalized matches"
        />
      </div>
    </div>
  );
}
