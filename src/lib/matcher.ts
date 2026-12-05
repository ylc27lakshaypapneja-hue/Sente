import { JobOpportunity, RoleFunction } from "./types";

export interface MatchedJob extends JobOpportunity {
  matchScore: number;
  matchReason: string;
}

export interface MatchProfileInput {
  profileText: string;
  linkedinUrl?: string;
}

export type CandidateTrack = "student-intern" | "new-grad" | "experienced";

export interface MatchProfileResult {
  detectedFunction: string;
  detectedSkills: string[];
  candidateYears: number | null;
  candidateTrack: CandidateTrack;
  totalEvaluated: number;
  matches: MatchedJob[];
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
    "apm",
    "associate product manager",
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
  "opt",
  "cpt",
  "visa",
];

const ROLE_PHRASES = [
  "associate product manager",
  "product manager",
  "product marketing",
  "product designer",
  "account executive",
  "sales development",
  "chief of staff",
  "customer success",
  "business development",
  "growth marketing",
  "operations associate",
  "demand gen",
  "partnerships",
  "new grad",
  "coordinator",
  "recruiter",
  "revops",
  "bizops",
  "operations",
  "counsel",
  "finance",
  "analyst",
  "apm",
  "bdr",
  "sdr",
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWholePhrase(text: string, phrase: string): boolean {
  return new RegExp(`\\b${escapeRegex(phrase)}\\b`, "i").test(text);
}

function extractCandidateYears(text: string): number | null {
  const m = text.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 0 && n <= 25) return n;
  }
  return null;
}

function extractJobMinYears(exp?: string): number | null {
  if (!exp) return null;
  const m = exp.match(/(\d{1,2})/);
  return m ? Number(m[1]) : null;
}

export function matchJobsToProfile(
  jobs: JobOpportunity[],
  input: MatchProfileInput
): MatchProfileResult {
  const profileText = String(input.profileText || "").trim();
  const linkedinUrl = String(input.linkedinUrl || "").trim();
  const combinedRaw = `${profileText} ${linkedinUrl}`.trim();
  const lower = combinedRaw.toLowerCase();

  // 1. Detect primary & secondary functions
  const fnScores: Array<{ fn: RoleFunction; score: number; hits: string[] }> = [];
  for (const [fn, keywords] of Object.entries(FUNCTION_KEYWORDS) as Array<
    [RoleFunction, string[]]
  >) {
    const hits: string[] = [];
    for (const kw of keywords) {
      const regex = new RegExp(`\\b${escapeRegex(kw)}\\b`, "i");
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
      ...DOMAIN_SIGNALS.filter((d) => hasWholePhrase(lower, d)),
    ])
  ).slice(0, 12);

  const candidateYears = extractCandidateYears(lower);
  const prefersRemote = /\bremote\b/i.test(lower);
  const needsH1b = /\b(h1b|h-1b|opt|cpt|f1|f-1|visa|sponsorship)\b/i.test(lower);

  const explicitStudent =
    /\b(student|undergrad|undergraduate|sophomore|freshman|rising junior|rising senior|mba candidate|seeking (?:an? |summer )?internship|looking for (?:an? )?internship|summer intern|co-op|coop|cpt|college\s+(?:student|junior|senior|sophomore|freshman|undergrad|undergraduate)|currently\s+(?:in|attending)\s+college|university\s+student)\b/i.test(
      lower
    );
  const explicitNewGrad =
    /\b(new grad|new graduate|recent grad|recent graduate|university grad|graduated(?:\s+\w+){0,4}\s+(?:in\s+)?202[5-8]|entry[- ]level)\b/i.test(
      lower
    );
  const generalNewGradSignal =
    /\b(class of 202[5-8]|graduating|early career|associate product manager|apm)\b/i.test(
      lower
    );

  const hasExplicitMbaStudent = /\bmba\s+(?:candidate|student|intern)\b/i.test(lower);
  const isExperiencedCandidate = candidateYears !== null && candidateYears >= 4;

  const rawIsStudent =
    explicitStudent ||
    (!explicitNewGrad && !generalNewGradSignal && /\b(intern|internship)\b/i.test(lower));
  const isStudent = isExperiencedCandidate ? hasExplicitMbaStudent : rawIsStudent;
  const isNewGrad =
    !isExperiencedCandidate && !isStudent && (explicitNewGrad || generalNewGradSignal);

  const candidateTrack: CandidateTrack = isStudent
    ? "student-intern"
    : isNewGrad
      ? "new-grad"
      : "experienced";

  const isEarlyCareerCandidate =
    isStudent || isNewGrad || (candidateYears !== null && candidateYears <= 2);

  const activeRolePhrases = ROLE_PHRASES.filter((phrase) =>
    hasWholePhrase(lower, phrase)
  );

  const scored: MatchedJob[] = jobs.map((job) => {
    let score = 45;
    const reasons: string[] = [];
    const titleLower = job.title.toLowerCase();

    // Strong boost for exact role title match
    const exactTitleHit = activeRolePhrases.find((p) => hasWholePhrase(titleLower, p));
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
      if (hasWholePhrase(jobText, kw)) {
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

    const jobMinYrs = job.minExperienceYears ?? extractJobMinYears(job.experienceYears);
    const isSeniorTitle =
      /\b(vp|vice president|director|head of|principal|staff|senior|sr\.?|chief)\b/i.test(
        titleLower
      );

    let penalty = 0;

    // Early-career & student / new-grad prioritization
    if (isEarlyCareerCandidate) {
      if (job.isInternship) {
        const internBoost =
          isStudent || /\b(intern|internship|cpt)\b/i.test(lower) ? 28 : 16;
        score += internBoost;
        reasons.unshift("Internship match");
      } else if (job.isNewGrad) {
        score += 22;
        reasons.unshift("New Grad fit");
      } else if (job.isEntryLevel) {
        score += 16;
        reasons.unshift("Entry-level fit");
      }

      if (isSeniorTitle) {
        penalty += 26;
      }
      if (jobMinYrs !== null && jobMinYrs >= 5) {
        penalty += isSeniorTitle ? 12 : 20;
      }
    } else if (candidateYears !== null && jobMinYrs !== null) {
      if (candidateYears >= jobMinYrs - 1 && candidateYears <= jobMinYrs + 5) {
        score += 5;
        reasons.push(`Experience aligned (${job.experienceYears})`);
      }
    }

    if (prefersRemote && job.workMode === "Remote") {
      score += 4;
      reasons.push("Remote");
    }

    if (needsH1b) {
      if (job.requiresUsCitizenship) {
        penalty += 25;
      } else if (job.startup.h1bVerified) {
        score += 8;
        reasons.push("H-1B sponsor");
      } else if (job.optFriendly) {
        score += 4;
        reasons.push("OPT / Intern friendly");
      }
    }

    if (job.isFresh24h) {
      score += 2;
    }

    const cappedPositive = Math.min(98, score);
    const clamped = Math.min(98, Math.max(20, cappedPositive - penalty));
    return {
      ...job,
      matchScore: clamped,
      matchReason:
        reasons.length > 0
          ? Array.from(new Set(reasons)).slice(0, 2).join(" · ")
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

  return {
    detectedFunction: primaryFn || "Non-Engineering Operator",
    detectedSkills: matchedKeywords.slice(0, 6),
    candidateYears,
    candidateTrack,
    totalEvaluated: jobs.length,
    matches: topMatches,
  };
}
