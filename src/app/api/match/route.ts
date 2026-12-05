import { NextRequest, NextResponse } from "next/server";
import { getAllLiveJobs } from "@/lib/ats";
import { JobOpportunity, RoleFunction } from "@/lib/types";

export interface MatchedJob extends JobOpportunity {
  matchScore: number;
  matchReason: string;
}

const FUNCTION_KEYWORDS: Record<RoleFunction, string[]> = {
  "Sales & GTM": [
    "sales",
    "account executive",
    "ae",
    "sdr",
    "bdr",
    "quota",
    "arr",
    "pipeline",
    "enterprise",
    "gtm",
    "go-to-market",
    "closing",
    "revenue",
    "meddic",
    "salesforce",
    "outbound",
    "commercial",
    "solutions consultant",
  ],
  "Product & Design": [
    "product manager",
    "pm",
    "roadmap",
    "prd",
    "product design",
    "ux",
    "ui",
    "figma",
    "user research",
    "wireframe",
    "design system",
    "product strategy",
    "launch",
    "plg",
  ],
  "Growth & Marketing": [
    "marketing",
    "growth",
    "demand gen",
    "seo",
    "content",
    "brand",
    "paid acquisition",
    "lifecycle",
    "campaigns",
    "community",
    "events",
    "communications",
    "pr",
    "product marketing",
    "pmm",
  ],
  "Ops & Chief of Staff": [
    "chief of staff",
    "bizops",
    "revops",
    "operations",
    "strategy",
    "program manager",
    "project manager",
    "analytics",
    "cross-functional",
    "board deck",
    "consulting",
    "mckinsey",
    "bain",
    "bcg",
    "process",
  ],
  "Partnerships & CS": [
    "partnerships",
    "alliances",
    "business development",
    "customer success",
    "csm",
    "onboarding",
    "implementation",
    "account manager",
    "renewal",
    "retention",
    "upsell",
    "channel",
    "ecosystem",
  ],
  "Finance, Legal & People": [
    "finance",
    "fp&a",
    "accounting",
    "cpa",
    "controller",
    "legal",
    "counsel",
    "attorney",
    "jd",
    "compliance",
    "privacy",
    "recruiter",
    "recruiting",
    "talent",
    "people",
    "hr",
    "hrbp",
  ],
};

const DOMAIN_SIGNALS = [
  "ai",
  "saas",
  "fintech",
  "enterprise",
  "b2b",
  "devtools",
  "security",
  "healthcare",
  "healthtech",
  "legaltech",
  "climate",
  "payments",
  "data",
  "cloud",
  "remote",
  "startup",
  "series a",
  "series b",
  "seed",
  "h1b",
  "h-1b",
  "visa",
];

function extractCandidateYears(text: string): number | null {
  const m = text.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 25) return n;
  }
  return null;
}

function extractJobMinYears(exp?: string): number | null {
  if (!exp) return null;
  const m = exp.match(/(\d{1,2})/);
  return m ? Number(m[1]) : null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const profileText = String(body.profileText || "").trim();
    const linkedinUrl = String(body.linkedinUrl || "").trim();
    const combinedRaw = `${profileText} ${linkedinUrl}`.trim();

    if (!combinedRaw) {
      return NextResponse.json(
        { error: "Please paste your resume, career summary, or LinkedIn URL." },
        { status: 400 }
      );
    }

    const lower = combinedRaw.toLowerCase();

    // 1. Detect primary & secondary functions
    const fnScores: Array<{ fn: RoleFunction; score: number; hits: string[] }> = [];
    for (const [fn, keywords] of Object.entries(FUNCTION_KEYWORDS) as Array<
      [RoleFunction, string[]]
    >) {
      const hits: string[] = [];
      for (const kw of keywords) {
        const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        if (regex.test(lower)) {
          hits.push(kw);
        }
      }
      fnScores.push({ fn, score: hits.length, hits });
    }
    fnScores.sort((a, b) => b.score - a.score);

    const primaryFn = fnScores[0].score > 0 ? fnScores[0].fn : null;
    const secondaryFn = fnScores[1].score > 0 ? fnScores[1].fn : null;
    const matchedKeywords = Array.from(
      new Set([
        ...fnScores.flatMap((f) => f.hits),
        ...DOMAIN_SIGNALS.filter((d) => lower.includes(d)),
      ])
    ).slice(0, 12);

    const candidateYears = extractCandidateYears(lower);
    const prefersRemote = /\bremote\b/i.test(lower);
    const needsH1b = /\b(h1b|h-1b|opt|f1|f-1|visa|sponsorship)\b/i.test(lower);

    // 2. Score all live non-engineering jobs (prioritize exact title & primary function strongly)
    const { jobs } = await getAllLiveJobs(false);

    // Extract explicit target role phrases from candidate profile
    const rolePhrases = [
      "product manager",
      "product marketing",
      "product designer",
      "account executive",
      "sales development",
      "chief of staff",
      "customer success",
      "business development",
      "growth marketing",
      "demand gen",
      "partnerships",
      "revops",
      "bizops",
      "operations",
      "recruiter",
      "counsel",
      "finance",
    ].filter((phrase) => lower.includes(phrase));

    const scored: MatchedJob[] = jobs.map((job) => {
      let score = 45;
      const reasons: string[] = [];
      const titleLower = job.title.toLowerCase();

      // Strong boost for exact role title match
      const exactTitleHit = rolePhrases.find((p) => titleLower.includes(p));
      if (exactTitleHit) {
        score += 32;
        reasons.push(`Direct "${exactTitleHit}" title match`);
      }

      if (primaryFn && job.roleFunction === primaryFn) {
        score += 24;
        if (!exactTitleHit) reasons.push(`${primaryFn} fit`);
      } else if (secondaryFn && job.roleFunction === secondaryFn) {
        score += 10;
        reasons.push(`${secondaryFn} adjacent`);
      }

      const jobText =
        `${job.title} ${job.department} ${job.startup.sector} ${job.startup.fundingSummary} ${job.location}`.toLowerCase();

      let kwOverlap = 0;
      const hitLabels: string[] = [];
      for (const kw of matchedKeywords) {
        if (jobText.includes(kw)) {
          kwOverlap++;
          if (hitLabels.length < 2) hitLabels.push(kw);
        }
      }
      if (kwOverlap > 0) {
        score += Math.min(12, kwOverlap * 3);
        if (hitLabels.length > 0 && reasons.length < 2) {
          reasons.push(`Matches ${hitLabels.join(" & ")}`);
        }
      }

      // Experience alignment
      const jobMinYrs = extractJobMinYears(job.experienceYears);
      if (candidateYears && jobMinYrs) {
        if (candidateYears >= jobMinYrs - 1 && candidateYears <= jobMinYrs + 5) {
          score += 5;
          reasons.push(`Experience aligned (${job.experienceYears})`);
        }
      }

      if (prefersRemote && job.workMode === "Remote") {
        score += 4;
        reasons.push("Remote");
      }
      if (needsH1b && job.startup.h1bVerified) {
        score += 4;
        reasons.push("H-1B sponsor");
      }
      if (job.isFresh24h) {
        score += 2;
      }

      const clamped = Math.min(98, Math.max(50, score));
      return {
        ...job,
        matchScore: clamped,
        matchReason:
          reasons.length > 0
            ? reasons.slice(0, 2).join(" · ")
            : `${job.roleFunction} at ${job.startup.name}`,
      };
    });

    // If we detected a primary function, keep strong matches only
    const strongPool = primaryFn
      ? scored.filter((j) => j.matchScore >= 65)
      : scored;
    const pool = strongPool.length >= 10 ? strongPool : scored;
    pool.sort((a, b) => b.matchScore - a.matchScore || a.hoursAgo - b.hoursAgo);

    // Keep top 40 diverse matches (max 4 per startup so one company doesn't dominate)
    const perCompany = new Map<string, number>();
    const topMatches: MatchedJob[] = [];
    for (const item of pool) {
      const cnt = perCompany.get(item.startup.slug) || 0;
      if (cnt >= 4) continue;
      perCompany.set(item.startup.slug, cnt + 1);
      topMatches.push(item);
      if (topMatches.length >= 40) break;
    }

    return NextResponse.json({
      detectedFunction: primaryFn || "Non-Engineering Operator",
      detectedSkills: matchedKeywords.slice(0, 6),
      candidateYears,
      totalEvaluated: jobs.length,
      matches: topMatches,
    });
  } catch (err) {
    console.error("Error in /api/match:", err);
    return NextResponse.json({ error: "Failed to match profile" }, { status: 500 });
  }
}
