"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  EyeOff,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { AppliedJobRecord, JobOpportunity, RoleFunction } from "@/lib/types";
import { SECTORS, STAGES } from "@/lib/startups";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import {
  getAppliedJobsServerSnapshot,
  getAppliedJobsSnapshot,
  isJobApplied,
  markJobApplied,
  subscribeAppliedJobs,
  unmarkJobApplied,
} from "@/lib/applied-jobs";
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
  candidateTrack?: "student-intern" | "new-grad" | "experienced";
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

type CareerLevelFilter = "all" | "entry" | "new-grad" | "intern";

const FREE_FEED_PREVIEW_COUNT = 5;

const CAREER_LEVEL_PILLS: Array<{ id: CareerLevelFilter; label: string }> = [
  { id: "all", label: "All Levels" },
  { id: "entry", label: "Entry & 0-2y" },
  { id: "new-grad", label: "New Grad" },
  { id: "intern", label: "Internships" },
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
    entryLevelCount?: number;
    internCount?: number;
    newGradCount?: number;
    optFriendlyCount?: number;
  };
  syncedAt: string;
}

const BANNER_DISMISSED_KEY = "sente_radar_banner_dismissed";
const bannerListeners = new Set<() => void>();

function subscribeBannerDismissed(listener: () => void): () => void {
  bannerListeners.add(listener);
  return () => {
    bannerListeners.delete(listener);
  };
}

function getBannerDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function getBannerDismissedServerSnapshot(): boolean {
  return true;
}

function dismissRadarBanner(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(BANNER_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  }
  for (const listener of bannerListeners) {
    listener();
  }
}

function parseLevelParam(val: string | null): CareerLevelFilter {
  if (val === "entry" || val === "new-grad" || val === "intern") return val;
  return "all";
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

function formatAppliedDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Recently";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function RadarClient() {
  const searchParams = useSearchParams();
  const paramsString = searchParams.toString();

  const [prevParamsString, setPrevParamsString] = useState(paramsString);
  const [stage, setStage] = useState("all");
  const [sector, setSector] = useState("all");
  const [workMode, setWorkMode] = useState("all");
  const [roleFn, setRoleFn] = useState(() => searchParams.get("fn") || "all");
  const [level, setLevel] = useState<CareerLevelFilter>(() =>
    parseLevelParam(searchParams.get("level"))
  );
  const [h1bOnly, setH1bOnly] = useState(() => searchParams.get("h1b") === "1");
  const [freshOnly, setFreshOnly] = useState(false);
  const [appliedOnly, setAppliedOnly] = useState(false);
  const [hideApplied, setHideApplied] = useState(false);
  const [query, setQuery] = useState(() => searchParams.get("q") || "");
  const [debouncedQuery, setDebouncedQuery] = useState(() => searchParams.get("q") || "");

  const [data, setData] = useState<JobsResponse | null>(null);
  const [jobsList, setJobsList] = useState<JobOpportunity[]>([]);
  const [fetchedFilterKey, setFetchedFilterKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobOpportunity | null>(null);
  const [alertOpen, setAlertOpen] = useState(() => searchParams.get("alert") === "1");
  const [upgradedBanner, setUpgradedBanner] = useState(() => searchParams.get("upgraded") === "1");
  const [resumeOpen, setResumeOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userPlan, setUserPlan] = useState<"free" | "pro" | "sprint">("free");
  const [checkoutPlan, setCheckoutPlan] = useState<"pro" | "sprint" | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResponse | null>(null);
  const [matching, setMatching] = useState(false);
  const [liveClock, setLiveClock] = useState("");
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [promptingJobId, setPromptingJobId] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const scrollGateRef = useRef<HTMLDivElement | null>(null);
  const scrollPromptTriggeredRef = useRef(false);

  const appliedJobs = useSyncExternalStore(
    subscribeAppliedJobs,
    getAppliedJobsSnapshot,
    getAppliedJobsServerSnapshot
  );

  const bannerDismissed = useSyncExternalStore(
    subscribeBannerDismissed,
    getBannerDismissedSnapshot,
    getBannerDismissedServerSnapshot
  );

  // Sync URL query params cleanly during render when navigation updates searchParams
  if (paramsString !== prevParamsString) {
    setPrevParamsString(paramsString);
    const nextQ = searchParams.get("q") || "";
    const nextFn = searchParams.get("fn") || "all";
    const nextLevel = parseLevelParam(searchParams.get("level"));
    const nextH1b = searchParams.get("h1b") === "1";
    const nextAlert = searchParams.get("alert") === "1";
    const nextUpgraded = searchParams.get("upgraded") === "1";

    setQuery(nextQ);
    setDebouncedQuery(nextQ);
    setRoleFn(nextFn);
    setLevel(nextLevel);
    setH1bOnly(nextH1b);
    if (nextAlert) setAlertOpen(true);
    if (nextUpgraded) setUpgradedBanner(true);
  }

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      const t = setTimeout(() => setAuthReady(true), 0);
      return () => clearTimeout(t);
    }
    supabase.auth
      .getUser()
      .then(({ data: u }) => {
        setUserEmail(u.user?.email ?? null);
        const metaPlan = String(u.user?.user_metadata?.plan || "").toLowerCase();
        if (metaPlan === "pro" || metaPlan === "sprint") {
          setUserPlan(metaPlan);
        } else {
          setUserPlan("free");
        }
        if (
          u.user &&
          searchParams.get("upgraded") === "1" &&
          searchParams.get("status") !== "failed"
        ) {
          const plan = searchParams.get("plan") === "sprint" ? "sprint" : "pro";
          setUserPlan(plan);
          void supabase.auth.updateUser({ data: { plan } });
        }
      })
      .finally(() => {
        setAuthReady(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      setUserEmail(session?.user?.email ?? null);
      setAuthReady(true);
      const metaPlan = String(session?.user?.user_metadata?.plan || "").toLowerCase();
      if (metaPlan === "pro" || metaPlan === "sprint") {
        setUserPlan(metaPlan);
      } else {
        setUserPlan("free");
      }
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

  // Trigger ?matched=1 flow cleanly without synchronous setState in effect
  useEffect(() => {
    if (searchParams.get("matched") !== "1" || typeof window === "undefined") return;
    const savedProfile =
      localStorage.getItem("sente_profile_full") || localStorage.getItem("sente_bg") || "";
    const savedLinkedin = localStorage.getItem("sente_linkedin") || "";
    if (!savedProfile && !savedLinkedin) {
      const timer = setTimeout(() => setResumeOpen(true), 0);
      return () => clearTimeout(timer);
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) {
        void runProfileMatch(savedProfile, savedLinkedin);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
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
    const initTimer = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const activeFilterKey = useMemo(() => {
    const params = new URLSearchParams();
    if (stage !== "all") params.set("stage", stage);
    if (sector !== "all") params.set("sector", sector);
    if (workMode !== "all") params.set("workMode", workMode);
    if (roleFn !== "all") params.set("fn", roleFn);
    if (level !== "all") params.set("level", level);
    if (h1bOnly) params.set("h1b", "1");
    if (freshOnly) params.set("fresh", "1");
    if (debouncedQuery) params.set("q", debouncedQuery);
    return params.toString();
  }, [stage, sector, workMode, roleFn, level, h1bOnly, freshOnly, debouncedQuery]);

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
        const params = new URLSearchParams(activeFilterKey);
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
        setFetchedFilterKey(activeFilterKey);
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
    [activeFilterKey]
  );

  useEffect(() => {
    let cancelled = false;
    const reqId = ++requestIdRef.current;

    const params = new URLSearchParams(activeFilterKey);
    params.set("limit", "60");
    params.set("offset", "0");

    fetch(`/api/jobs?${params.toString()}`)
      .then(async (res) => {
        if (cancelled || reqId !== requestIdRef.current) return;
        if (!res.ok) {
          setFetchError("Live feed took a moment to respond. Click Retry.");
          setLoading(false);
          return;
        }
        const json = (await res.json()) as JobsResponse;
        if (cancelled || reqId !== requestIdRef.current) return;
        setFetchError(null);
        setData(json);
        setFetchedFilterKey(activeFilterKey);
        setJobsList(json.jobs);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled && reqId === requestIdRef.current) {
          setFetchError("Connection interrupted while loading live roles. Click Retry.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeFilterKey]);

  // Silently auto-refresh live feed every 5 minutes (backed by 5-min Edge CDN cache)
  useEffect(() => {
    const id = setInterval(() => {
      void fetchJobs(false, 0, true);
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [fetchJobs]);

  function handleSelectFunction(fn: string) {
    setRoleFn(fn);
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
    setLevel("all");
    setH1bOnly(false);
    setFreshOnly(false);
    setAppliedOnly(false);
    setHideApplied(false);
    setQuery("");
    setDebouncedQuery("");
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
      const json = await res.json();
      if (json.checkoutUrl) {
        window.location.href = json.checkoutUrl;
        return;
      }
      alert(json.error || "Unable to start checkout right now.");
    } catch {
      alert("Network error starting checkout.");
    } finally {
      setCheckoutPlan(null);
    }
  }

  function handleCardSourceClick(e: React.MouseEvent, job: JobOpportunity) {
    e.stopPropagation();
    if (!isJobApplied(appliedJobs, job.id)) {
      setPromptingJobId(job.id);
    }
  }

  function handleMarkApplied(job: JobOpportunity) {
    void markJobApplied(job);
    if (promptingJobId === job.id) {
      setPromptingJobId(null);
    }
  }

  function handleUnmarkApplied(jobId: string) {
    void unmarkJobApplied(jobId);
  }

  const appliedCount = Object.keys(appliedJobs).length;

  // Build unified Applied view: full JobOpportunity items when loaded + AppliedJobRecord fallback cards for roles outside current paginated slice
  const appliedItems = useMemo(() => {
    const knownJobsById = new Map<string, JobOpportunity>();
    for (const j of jobsList) {
      knownJobsById.set(j.id, j);
    }
    if (matchResult?.matches) {
      for (const m of matchResult.matches) {
        if (!knownJobsById.has(m.id)) {
          knownJobsById.set(m.id, m);
        }
      }
    }

    const records = Object.values(appliedJobs).sort(
      (a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()
    );

    const qLower = debouncedQuery.trim().toLowerCase();
    const filteredRecords = qLower
      ? records.filter((rec) =>
          `${rec.title} ${rec.company}`.toLowerCase().includes(qLower)
        )
      : records;

    return filteredRecords.map((record) => ({
      record,
      fullJob: knownJobsById.get(record.jobId) || null,
    }));
  }, [appliedJobs, jobsList, matchResult, debouncedQuery]);

  const displayedJobs = useMemo(() => {
    if (hideApplied && !appliedOnly) {
      return jobsList.filter((j) => !isJobApplied(appliedJobs, j.id));
    }
    return jobsList;
  }, [jobsList, hideApplied, appliedOnly, appliedJobs]);

  const displayedMatches = useMemo(() => {
    if (!matchResult) return [];
    const base = userEmail ? matchResult.matches : matchResult.matches.slice(0, 5);
    if (appliedOnly) {
      return base.filter((j) => isJobApplied(appliedJobs, j.id));
    }
    if (hideApplied) {
      return base.filter((j) => !isJobApplied(appliedJobs, j.id));
    }
    return base;
  }, [matchResult, userEmail, appliedOnly, hideApplied, appliedJobs]);

  const isFeedGated =
    !userEmail &&
    (displayedJobs.length > FREE_FEED_PREVIEW_COUNT ||
      (data?.totalMatched ?? 0) > FREE_FEED_PREVIEW_COUNT);
  const visibleFeedJobs = isFeedGated
    ? displayedJobs.slice(0, FREE_FEED_PREVIEW_COUNT)
    : displayedJobs;
  const teaserFeedJobs = isFeedGated
    ? displayedJobs.slice(FREE_FEED_PREVIEW_COUNT, FREE_FEED_PREVIEW_COUNT + 3)
    : [];
  const totalFeedAvailable = Math.max(
    data?.totalMatched ?? displayedJobs.length,
    displayedJobs.length
  );
  const lockedFeedCount = Math.max(0, totalFeedAvailable - FREE_FEED_PREVIEW_COUNT);

  // Auto-open the mandatory Sign In modal once the user scrolls down to the locked feed gate
  useEffect(() => {
    if (!authReady || userEmail || !isFeedGated || loading || appliedOnly || matchResult) {
      return;
    }
    const target = scrollGateRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (
          entry?.isIntersecting &&
          window.scrollY > 120 &&
          !scrollPromptTriggeredRef.current &&
          !authOpen &&
          !selectedJob &&
          !resumeOpen &&
          !alertOpen
        ) {
          scrollPromptTriggeredRef.current = true;
          setAuthOpen(true);
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [
    authReady,
    userEmail,
    isFeedGated,
    loading,
    appliedOnly,
    matchResult,
    authOpen,
    selectedJob,
    resumeOpen,
    alertOpen,
  ]);

  const totalLiveLabel = data?.stats.totalLiveJobs
    ? `${data.stats.totalLiveJobs.toLocaleString()} `
    : "";
  const isFilterPending = data !== null && fetchedFilterKey !== activeFilterKey;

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
              type="button"
              onClick={() => setUpgradedBanner(false)}
              className="rounded-full p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Subtle Dismissible Pro / Sprint Conversion Banner for Free Users */}
        {!upgradedBanner && !bannerDismissed && userPlan === "free" && (
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-zinc-700">
              <Crown className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <span className="font-semibold text-zinc-950">
                  Be in the first 10 applicants—before LinkedIn floods.
                </span>{" "}
                <span className="text-zinc-500">
                  Unlock 30-min alerts, direct Founder/VP contact lookup &amp; unlimited AI pitches
                  for US, New Grad &amp; F-1 OPT/H-1B searches.
                </span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={checkoutPlan !== null}
                onClick={() => void startCheckout("pro")}
                className="inline-flex items-center gap-1 rounded-full bg-zinc-950 px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {checkoutPlan === "pro" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                Upgrade Pro ($19/mo)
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
              <button
                type="button"
                onClick={dismissRadarBanner}
                aria-label="Dismiss upgrade banner"
                className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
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
              100% GTM, Sales, Product, Growth, Ops &amp; Chief of Staff roles—for experienced
              operators, US college interns, new grads &amp; F-1 OPT/H-1B talent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setResumeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-900 shadow-xs transition hover:bg-emerald-100"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-700" />
              {matchResult ? "Edit My Profile" : "Match My Resume"}
            </button>
            <button
              type="button"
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
              type="button"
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
            type="button"
            onClick={() => {
              setAppliedOnly(false);
              handleSelectFunction("all");
            }}
            className={`rounded-full px-4 py-2 text-xs font-medium transition ${
              roleFn === "all" && !appliedOnly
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
              type="button"
              onClick={() => {
                setAppliedOnly(false);
                handleSelectFunction(fn);
              }}
              className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                roleFn === fn && !appliedOnly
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
          <button
            type="button"
            onClick={() => setAppliedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
              appliedOnly
                ? "bg-emerald-700 text-white shadow-xs"
                : "border border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:border-emerald-400"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Applied ({appliedCount})
          </button>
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
                placeholder="Search role, startup, or team (e.g., Intern, New Grad, AE, PM, Chief of Staff)..."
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
              type="button"
              onClick={() => setH1bOnly((v) => !v)}
              title="Strictly verified H-1B sponsoring startups"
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

          {/* Career Level Pills + OPT/Intern Friendly + Fresh + Hide Applied */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                <GraduationCap className="h-3 w-3" /> Level:
              </span>
              {CAREER_LEVEL_PILLS.map((pill) => {
                const count =
                  pill.id === "entry"
                    ? data?.stats.entryLevelCount
                    : pill.id === "new-grad"
                      ? data?.stats.newGradCount
                      : pill.id === "intern"
                        ? data?.stats.internCount
                        : undefined;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setLevel(pill.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      level === pill.id
                        ? "bg-zinc-950 text-white"
                        : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-950"
                    }`}
                  >
                    {pill.label}
                    {typeof count === "number" && count > 0 ? (
                      <span className="ml-1.5 opacity-65 font-mono text-[10px]">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {appliedCount > 0 && !appliedOnly && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHideApplied((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    hideApplied
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-950"
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Hide Applied
                </button>
              </div>
            )}
          </div>

          {/* Stages + Fresh <24h */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {["all", ...STAGES].map((st) => (
                <button
                  key={st}
                  type="button"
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
              type="button"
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
            {appliedOnly ? (
              <>
                Showing <strong className="text-zinc-900">{appliedItems.length}</strong> applied{" "}
                {appliedItems.length === 1 ? "role" : "roles"}
              </>
            ) : (
              <>
                Showing <strong className="text-zinc-900">{displayedJobs.length}</strong> of{" "}
                <strong className="text-zinc-900">{data?.totalMatched ?? 0}</strong> matching live
                US roles
                {isFilterPending && (
                  <span className="ml-2 inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700">
                    <Loader2 className="h-3 w-3 animate-spin" /> Updating...
                  </span>
                )}
              </>
            )}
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
            <p className="mt-2 font-medium">
              Scoring {totalLiveLabel || "live "}non-engineering roles against your background...
            </p>
          </div>
        )}

        {matchResult && !matching && !appliedOnly && (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> Personalized For Your Background
                  </span>
                  {matchResult.candidateTrack && (
                    <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-medium text-emerald-900">
                      {matchResult.candidateTrack === "student-intern"
                        ? "Student / Intern Track"
                        : matchResult.candidateTrack === "new-grad"
                          ? "New Grad Track"
                          : "Operator Track"}
                    </span>
                  )}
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
                Show All {totalLiveLabel}Live Roles
              </button>
            </div>
          </div>
        )}

        {/* Jobs Feed */}
        <div className="mt-3 space-y-2.5">
          {appliedOnly ? (
            appliedItems.length > 0 ? (
              appliedItems.map(({ record, fullJob }) =>
                fullJob ? (
                  <JobCard
                    key={`applied-${fullJob.id}`}
                    job={fullJob}
                    applied={true}
                    prompting={promptingJobId === fullJob.id}
                    onSelect={() => setSelectedJob(fullJob)}
                    onSourceClick={(e) => handleCardSourceClick(e, fullJob)}
                    onConfirmApplied={() => handleMarkApplied(fullJob)}
                    onDismissPrompt={() => setPromptingJobId(null)}
                    onUnmarkApplied={() => handleUnmarkApplied(fullJob.id)}
                  />
                ) : (
                  <AppliedRecordFallbackCard
                    key={`applied-rec-${record.jobId}`}
                    record={record}
                    onUnmark={() => handleUnmarkApplied(record.jobId)}
                  />
                )
              )
            ) : (
              <div className="rounded-2xl border border-zinc-200 bg-white py-14 text-center">
                <p className="text-sm font-medium text-zinc-800">
                  No applied roles saved yet.
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Click any role&apos;s post link or &ldquo;Open Original Post&rdquo; to track
                  where you&apos;ve applied.
                </p>
                <button
                  type="button"
                  onClick={() => setAppliedOnly(false)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  Browse Live Roles
                </button>
              </div>
            )
          ) : matchResult ? (
            <>
              {displayedMatches.map((job) => {
                const isApplied = isJobApplied(appliedJobs, job.id);
                const isPrompting = promptingJobId === job.id && !isApplied;
                return (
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
                            </span>
                          )}
                          {isApplied && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                              <CheckCircle2 className="h-3 w-3" /> Applied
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
                            onClick={(e) => handleCardSourceClick(e, job)}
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

                    {isPrompting && (
                      <CardApplyPrompt
                        onConfirm={() => handleMarkApplied(job)}
                        onDismiss={() => setPromptingJobId(null)}
                      />
                    )}
                  </div>
                );
              })}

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
                    Sign in free with a 6-digit email code to view all {matchResult.matches.length}{" "}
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
                type="button"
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
          ) : displayedJobs.length > 0 ? (
            <>
              {visibleFeedJobs.map((job) => {
                const isApplied = isJobApplied(appliedJobs, job.id);
                return (
                  <JobCard
                    key={job.id}
                    job={job}
                    applied={isApplied}
                    prompting={promptingJobId === job.id && !isApplied}
                    onSelect={() => setSelectedJob(job)}
                    onSourceClick={(e) => handleCardSourceClick(e, job)}
                    onConfirmApplied={() => handleMarkApplied(job)}
                    onDismissPrompt={() => setPromptingJobId(null)}
                    onUnmarkApplied={() => handleUnmarkApplied(job.id)}
                  />
                );
              })}

              {isFeedGated && (
                <div
                  ref={scrollGateRef}
                  onClick={() => setAuthOpen(true)}
                  className="relative mt-3 min-h-[340px] cursor-pointer"
                >
                  {teaserFeedJobs.length > 0 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none select-none space-y-3 blur-[4px] opacity-60"
                    >
                      {teaserFeedJobs.map((job) => (
                        <JobCard
                          key={`teaser-${job.id}`}
                          job={job}
                          applied={false}
                          prompting={false}
                          onSelect={() => {}}
                          onSourceClick={() => {}}
                          onConfirmApplied={() => {}}
                          onDismissPrompt={() => {}}
                          onUnmarkApplied={() => {}}
                        />
                      ))}
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FAF9F6]/20 via-[#FAF9F6]/80 to-[#FAF9F6]" />

                  <div className="absolute inset-x-0 top-6 flex justify-center px-3 sm:top-10">
                    <div className="w-full max-w-lg rounded-2xl border-2 border-zinc-950 bg-white p-6 text-center shadow-xl sm:p-7">
                      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-zinc-950 text-white">
                        <Lock className="h-4 w-4" />
                      </div>
                      <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                        Free Account Required
                      </p>
                      <h3 className="mt-1.5 font-serif text-2xl tracking-tight text-zinc-950 sm:text-3xl">
                        Want to see{" "}
                        {lockedFeedCount > 0
                          ? `${lockedFeedCount.toLocaleString()} more`
                          : "all"}{" "}
                        live openings?
                      </h3>
                      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-zinc-600">
                        Sign up free in 10 seconds with a 6-digit email code to unlock every role
                        across freshly funded US startups, track applications, and set 30-min
                        alerts.
                      </p>
                      <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
                        <button
                          type="button"
                          onClick={() => setAuthOpen(true)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800 sm:w-auto"
                        >
                          Sign Up Free to See All Openings →
                        </button>
                      </div>
                      <p className="mt-2.5 text-[11px] text-zinc-400">
                        No credit card required · Already have an account?{" "}
                        <button
                          type="button"
                          onClick={() => setAuthOpen(true)}
                          className="font-medium text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
                        >
                          Log in
                        </button>
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {!isFeedGated && data?.hasMore && (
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
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:border-zinc-500"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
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
        <BackdoorDrawer
          job={selectedJob}
          onClose={() => setSelectedJob(null)}
          appliedJobs={appliedJobs}
          onMarkApplied={handleMarkApplied}
          onUnmarkApplied={handleUnmarkApplied}
          userEmail={userEmail}
        />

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

        {/* 6-Digit Email OTP Auth Modal */}
        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          title={
            matchResult
              ? "Unlock all your personalized matches"
              : "Sign in to see all live openings"
          }
          subtitle={
            matchResult
              ? "Enter your email to get a 6-digit code and view every matched role."
              : `Create a free account with a 6-digit email code to unlock ${
                  lockedFeedCount > 0 ? `${lockedFeedCount.toLocaleString()} more` : "all"
                } live roles at freshly funded US startups.`
          }
        />
      </div>
    </div>
  );
}

interface CardApplyPromptProps {
  onConfirm: () => void;
  onDismiss: () => void;
}

function CardApplyPrompt({ onConfirm, onDismiss }: CardApplyPromptProps) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs"
    >
      <span className="font-semibold text-emerald-950">Did you apply to this post?</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onConfirm}
          className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
        >
          <Check className="h-3 w-3" /> Yes, mark as applied
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
        >
          Not yet
        </button>
      </div>
    </div>
  );
}

interface JobCardProps {
  job: JobOpportunity;
  applied: boolean;
  prompting: boolean;
  onSelect: () => void;
  onSourceClick: (e: React.MouseEvent) => void;
  onConfirmApplied: () => void;
  onDismissPrompt: () => void;
  onUnmarkApplied: () => void;
}

function JobCard({
  job,
  applied,
  prompting,
  onSelect,
  onSourceClick,
  onConfirmApplied,
  onDismissPrompt,
  onUnmarkApplied,
}: JobCardProps) {
  return (
    <div
      onClick={onSelect}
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
            <span className="rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-0.5 text-[11px] text-zinc-500">
              {job.startup.sector}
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
              </span>
            )}
            {job.isFresh24h && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                <Zap className="h-3 w-3" /> {formatAge(job.hoursAgo)}
              </span>
            )}
            {applied && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                <CheckCircle2 className="h-3 w-3" /> Applied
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
              onClick={onSourceClick}
              className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950"
            >
              Source: {job.sourceName}
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {applied && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUnmarkApplied();
              }}
              className="rounded-full border border-zinc-200 bg-white px-3 py-2 text-[11px] font-medium text-zinc-600 hover:border-zinc-400 hover:text-zinc-950"
            >
              Unmark
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-medium text-zinc-900 transition group-hover:border-zinc-950 group-hover:bg-zinc-950 group-hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Direct Pitch
          </button>
        </div>
      </div>

      {prompting && (
        <CardApplyPrompt onConfirm={onConfirmApplied} onDismiss={onDismissPrompt} />
      )}
    </div>
  );
}

function AppliedRecordFallbackCard({
  record,
  onUnmark,
}: {
  record: AppliedJobRecord;
  onUnmark: () => void;
}) {
  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-zinc-950">{record.company}</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
              <CheckCircle2 className="h-3 w-3" /> Applied
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              Saved {formatAppliedDate(record.appliedAt)}
            </span>
          </div>
          <h3 className="mt-1.5 text-base font-semibold text-zinc-900">{record.title}</h3>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onUnmark}
            className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:text-zinc-950"
          >
            Unmark
          </button>
          <a
            href={record.applyUrl}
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
