import { FUNDED_STARTUPS } from "./startups";
import { inferDecisionMaker } from "./decision-maker";
import { JobOpportunity, RoleFunction, StartupProfile, WorkMode } from "./types";

interface CacheEntry {
  jobs: JobOpportunity[];
  syncedAt: string;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh cloud cache
let memoryCache: CacheEntry | null = null;

function isEngineeringRole(title: string, department: string): boolean {
  const t = title.toLowerCase();
  const d = department.toLowerCase();

  // Ruthlessly exclude ANY engineering, technical, science, or architecture title
  const strictTechTitle =
    /\b(engineer|engineering|developer|scientist|researcher|architect|devops|sre|swe|fde|programmer|technician|sysadmin|infrastructure|hardware|firmware|embedded|compiler|kernel|mlops|data science|data analyst|analytics engineer|quantitative|quant|it support|helpdesk|network|cybersecurity|infosec|security|qa|quality assurance|test automation|robotics|physicist|biologist|chemist|machinist|electrician|mechanic|technologist)\b/i;

  if (strictTechTitle.test(t)) return true;

  // Also exclude roles inside pure engineering/research departments unless clearly PM/Design/GTM/Ops
  if (
    /\b(engineering|r&d|research|infrastructure|data science|machine learning)\b/i.test(d) &&
    !/(product manager|designer|program manager|operations|chief of staff|recruiter|marketing|sales|partnerships)/i.test(
      t
    )
  ) {
    return true;
  }

  return false;
}

export function classifyRoleFunction(title: string, department: string): RoleFunction {
  const t = title.toLowerCase();
  const d = department.toLowerCase();

  // Match on title FIRST so industry verticals like "Communications, Media" don't misclassify
  if (
    /\b(account executive|sales|sdr|bdr|gtm|revenue|commercial|enterprise ae|mid-market|solutions consultant|deal desk|sales enablement|go-to-market|business development representative)\b/i.test(
      t
    )
  ) {
    return "Sales & GTM";
  }
  if (
    /\b(product manager|product lead|head of product|vp of product|product design|product designer|designer|ux|ui|brand design|creative director|copywriter|product management)\b/i.test(
      t
    )
  ) {
    return "Product & Design";
  }
  if (
    /\b(marketing|growth|demand gen|content|public relations|pr|events|field marketing|community|social media|seo|brand|communications manager|head of communications|vp of communications)\b/i.test(
      t
    )
  ) {
    return "Growth & Marketing";
  }
  if (
    /\b(partnerships|alliances|business development|customer success|implementation|onboarding|customer support|account manager|tam|deployment strategist)\b/i.test(
      t
    )
  ) {
    return "Partnerships & CS";
  }
  if (
    /\b(finance|accounting|accountant|controller|fp&a|tax|treasury|payroll|legal|counsel|attorney|compliance|privacy|policy|people|recruiter|recruiting|talent|hr|human resources|workplace|sourcer|compensation|benefits)\b/i.test(
      t
    )
  ) {
    return "Finance, Legal & People";
  }
  if (
    /\b(chief of staff|bizops|revops|operations|strategy|strategic|program manager|project manager|transformation|executive assistant|office manager)\b/i.test(
      t
    )
  ) {
    return "Ops & Chief of Staff";
  }

  // Fallback to department name
  if (/\b(sales|gtm|revenue|commercial)\b/i.test(d)) return "Sales & GTM";
  if (/\b(product|design)\b/i.test(d)) return "Product & Design";
  if (/\b(marketing|growth|brand|comms)\b/i.test(d)) return "Growth & Marketing";
  if (/\b(partnerships|customer|support|success)\b/i.test(d)) return "Partnerships & CS";
  if (/\b(finance|legal|people|talent|recruiting|hr)\b/i.test(d)) return "Finance, Legal & People";
  return "Ops & Chief of Staff";
}

function inferWorkMode(location: string, isRemoteFlag?: boolean, workplaceType?: string): WorkMode {
  const combined = `${location} ${workplaceType || ""}`.toLowerCase();
  if (isRemoteFlag || combined.includes("remote") || combined.includes("anywhere") || combined.includes("distributed")) {
    return "Remote";
  }
  if (combined.includes("hybrid")) {
    return "Hybrid";
  }
  return "Onsite";
}

const MAX_ROLE_AGE_HOURS = 45 * 24; // Strictly exclude any role older than 45 days

function isUsFriendlyLocation(location: string, workMode: WorkMode, title = ""): boolean {
  const loc = location.toLowerCase();
  const titleLower = title.toLowerCase();

  // Strictly exclude non-US regions/countries in either location or title
  const nonUsPattern =
    /\b(uk|united kingdom|london|europe|emea|apac|india|bengaluru|bangalore|mumbai|delhi|hyderabad|singapore|berlin|munich|germany|paris|france|tokyo|japan|seoul|korea|sydney|melbourne|australia|anz|new zealand|dubai|uae|united arab emirates|turkey|istanbul|brazil|sao paulo|latam|mexico|argentina|colombia|canada|toronto|vancouver|montreal|spain|madrid|barcelona|italy|milan|netherlands|amsterdam|sweden|stockholm|ireland|dublin|israel|tel aviv|china|shanghai|beijing|hong kong|taiwan|poland|warsaw|switzerland|zurich|mena|middle east|dach|nordics|benelux|south africa|nigeria|kenya|philippines|manila)\b/i;

  // If location explicitly mentions US/a US city, keep it unless title explicitly targets a foreign market
  const usMarkers = [
    "united states",
    "usa",
    "u.s.",
    "san francisco",
    "new york",
    "nyc",
    "austin",
    "seattle",
    "boston",
    "los angeles",
    "chicago",
    "denver",
    "miami",
    "atlanta",
    "washington",
    "palo alto",
    "mountain view",
    "menlo park",
    "brooklyn",
    "bay area",
    ", ca",
    ", ny",
    ", tx",
    ", wa",
    ", ma",
    ", il",
    ", co",
    ", fl",
    ", dc",
    ", ga",
    ", pa",
    ", nc",
    ", va",
    ", nj",
    "north america",
    "americas",
  ];

  if (nonUsPattern.test(titleLower)) return false;

  const hasUsMarker =
    usMarkers.some((m) => loc.includes(m)) || /\bus\b/i.test(loc);

  if (hasUsMarker) return true;
  if (nonUsPattern.test(loc)) return false;
  if (workMode === "Remote" && (!loc || loc === "remote")) return true;
  return false;
}

function formatUsdK(val: number): string {
  if (val >= 1000) {
    const k = Math.round(val / 1000);
    return `$${k}K`;
  }
  return `$${val}`;
}

function decodeHtmlText(html: string): string {
  // Decode entities first (handle double-encoded entities like &amp;mdash; too)
  let text = html
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&mdash;|&#8212;|&#x2014;/gi, " — ")
    .replace(/&ndash;|&#8211;|&#x2013;/gi, " – ");

  // Strip HTML tags
  text = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text;
}

function extractSalaryFromText(text: string): string | undefined {
  if (!text) return undefined;

  // Match USD annual salary ranges like $140,000 - $195,000, $190,000 — $230,000 USD, or $150,000 to $210,000
  const fullMatch = text.match(
    /\$\s?(\d{2,3}),(\d{3})(?:\.\d{2})?\s*(?:USD)?\s*(?:-|–|—|to|\/)\s*\$?\s?(\d{2,3}),(\d{3})(?:\.\d{2})?/i
  );
  if (fullMatch) {
    const min = Number(`${fullMatch[1]}${fullMatch[2]}`);
    const max = Number(`${fullMatch[3]}${fullMatch[4]}`);
    if (min >= 45000 && max <= 950000 && max >= min) {
      return `${formatUsdK(min)} – ${formatUsdK(max)}`;
    }
  }

  // Fallback for Greenhouse pay-range spans separated by whitespace/punctuation (e.g. "$190,000 $230,000 USD")
  const adjacentMatch = text.match(
    /\$\s?(\d{2,3}),(\d{3})\s+[^0-9$]{0,12}\$\s?(\d{2,3}),(\d{3})/
  );
  if (adjacentMatch) {
    const min = Number(`${adjacentMatch[1]}${adjacentMatch[2]}`);
    const max = Number(`${adjacentMatch[3]}${adjacentMatch[4]}`);
    if (min >= 45000 && max <= 950000 && max >= min) {
      return `${formatUsdK(min)} – ${formatUsdK(max)}`;
    }
  }

  const kMatch = text.match(
    /\$\s?(\d{2,3})(?:\.\d+)?\s?[kK]\s*(?:-|–|—|to)\s*\$?\s?(\d{2,3})(?:\.\d+)?\s?[kK]/
  );
  if (kMatch) {
    const min = Number(kMatch[1]);
    const max = Number(kMatch[2]);
    if (min >= 45 && max <= 950 && max >= min) {
      return `$${min}K – $${max}K`;
    }
  }
  return undefined;
}

function extractExperienceFromText(text: string): string | undefined {
  if (!text) return undefined;

  // Match ranges like "3-5 years", "5–8+ yrs", "4 to 6 years"
  const rangeMatch = text.match(
    /\b(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\+?\s*(?:years?|yrs?)\b/i
  );
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (min >= 1 && max <= 20 && max > min) {
      return `${min}–${max} yrs`;
    }
  }

  // Match "10+ years of progressive...", "5+ years", "at least 6 years", "minimum of 4 years"
  const plusMatch = text.match(
    /(?:at least|minimum(?: of)?|min\.?)?\s*\b(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?[a-zA-Z0-9,/\- ]{0,30}(?:experience|working|selling|leading|managing|background|track record)/i
  );
  if (plusMatch) {
    const yrs = Number(plusMatch[1]);
    if (yrs >= 1 && yrs <= 20) {
      return `${yrs}+ yrs`;
    }
  }

  const simplePlus = text.match(/\b(\d{1,2})\+\s*(?:years?|yrs?)\b/i);
  if (simplePlus) {
    const yrs = Number(simplePlus[1]);
    if (yrs >= 1 && yrs <= 20) {
      return `${yrs}+ yrs`;
    }
  }
  return undefined;
}

function computeHoursAgo(isoDate: string): number {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 48;
  return Math.max(0.2, Number(((Date.now() - ts) / (1000 * 60 * 60)).toFixed(1)));
}

async function fetchAshbyJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  const res = await fetch(
    `https://api.ashbyhq.com/posting-api/job-board/${startup.atsSlug}?includeCompensation=true`,
    {
      headers: { "User-Agent": "SenteRadar/1.0" },
      next: { revalidate: 900 },
    }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const rawJobs = Array.isArray(data.jobs) ? data.jobs : [];

  const mapped: JobOpportunity[] = [];
  for (const job of rawJobs) {
    const location = job.location || "United States";
    const workMode = inferWorkMode(location, Boolean(job.isRemote), job.workplaceType);
    if (!isUsFriendlyLocation(location, workMode, job.title)) continue;

    const postedAt = job.publishedAt || new Date().toISOString();
    const hoursAgo = computeHoursAgo(postedAt);
    if (hoursAgo > MAX_ROLE_AGE_HOURS) continue;
    const department = job.department || job.team || "General";
    if (isEngineeringRole(job.title, department)) continue;

    const plainText = String(job.descriptionPlain || "");
    const compObj = job.compensation as
      | {
          scrapeableCompensationSalarySummary?: string;
          summaryComponents?: Array<{
            compensationType?: string;
            minValue?: number;
            maxValue?: number;
            currencyCode?: string;
          }>;
        }
      | undefined;

    let salaryRange: string | undefined;
    const salaryComp = compObj?.summaryComponents?.find(
      (c) => c.compensationType === "Salary" && c.minValue && c.maxValue
    );
    if (salaryComp?.minValue && salaryComp?.maxValue) {
      salaryRange = `${formatUsdK(salaryComp.minValue)} – ${formatUsdK(salaryComp.maxValue)}`;
    } else if (compObj?.scrapeableCompensationSalarySummary) {
      salaryRange = compObj.scrapeableCompensationSalarySummary.replace("-", "–");
    } else {
      salaryRange = extractSalaryFromText(plainText);
    }

    const experienceYears = extractExperienceFromText(plainText);

    mapped.push({
      id: `ashby:${startup.slug}:${job.id}`,
      title: job.title,
      department,
      roleFunction: classifyRoleFunction(job.title, department),
      salaryRange,
      experienceYears,
      location,
      workMode,
      applyUrl: job.jobUrl || `https://jobs.ashbyhq.com/${startup.atsSlug}/${job.id}`,
      sourceName: "Ashby ATS",
      sourceBoardUrl: `https://jobs.ashbyhq.com/${startup.atsSlug}`,
      postedAt,
      hoursAgo,
      isFresh24h: hoursAgo <= 24,
      startup,
      decisionMaker: inferDecisionMaker(job.title, department, startup),
    });
  }
  return mapped;
}

async function fetchGreenhouseJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  const res = await fetch(
    `https://boards-api.greenhouse.io/v1/boards/${startup.atsSlug}/jobs?content=true`,
    {
      headers: { "User-Agent": "SenteRadar/1.0" },
      next: { revalidate: 900 },
    }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const rawJobs = Array.isArray(data.jobs) ? data.jobs : [];

  const mapped: JobOpportunity[] = [];
  for (const job of rawJobs) {
    const location = job.location?.name || "United States";
    const workMode = inferWorkMode(location);
    if (!isUsFriendlyLocation(location, workMode, job.title)) continue;

    const postedAt = job.updated_at || job.first_published || new Date().toISOString();
    const hoursAgo = computeHoursAgo(postedAt);
    if (hoursAgo > MAX_ROLE_AGE_HOURS) continue;
    const department = job.departments?.[0]?.name || "General";
    if (isEngineeringRole(job.title, department)) continue;

    const plainText = job.content ? decodeHtmlText(String(job.content)) : "";
    const salaryRange = extractSalaryFromText(plainText);
    const experienceYears = extractExperienceFromText(plainText);

    mapped.push({
      id: `gh:${startup.slug}:${job.id}`,
      title: job.title,
      department,
      roleFunction: classifyRoleFunction(job.title, department),
      salaryRange,
      experienceYears,
      location,
      workMode,
      applyUrl: job.absolute_url,
      sourceName: "Greenhouse ATS",
      sourceBoardUrl: `https://boards.greenhouse.io/${startup.atsSlug}`,
      postedAt,
      hoursAgo,
      isFresh24h: hoursAgo <= 24,
      startup,
      decisionMaker: inferDecisionMaker(job.title, department, startup),
    });
  }
  return mapped;
}

async function fetchLeverJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  const res = await fetch(`https://api.lever.co/v0/postings/${startup.atsSlug}?mode=json`, {
    headers: { "User-Agent": "SenteRadar/1.0" },
    next: { revalidate: 900 },
  });
  if (!res.ok) return [];
  const rawJobs = await res.json();
  if (!Array.isArray(rawJobs)) return [];

  const mapped: JobOpportunity[] = [];
  for (const job of rawJobs) {
    const location = job.categories?.location || "United States";
    const workMode = inferWorkMode(location, false, job.workplaceType);
    if (!isUsFriendlyLocation(location, workMode, job.text)) continue;

    const postedAt = job.createdAt ? new Date(job.createdAt).toISOString() : new Date().toISOString();
    const hoursAgo = computeHoursAgo(postedAt);
    if (hoursAgo > MAX_ROLE_AGE_HOURS) continue;
    const department = job.categories?.team || job.categories?.department || "General";
    if (isEngineeringRole(job.text, department)) continue;

    const listsText = Array.isArray(job.lists)
      ? job.lists.map((l: { content?: string }) => decodeHtmlText(String(l.content || ""))).join(" ")
      : "";
    const plainText = `${job.descriptionPlain || ""} ${listsText} ${job.additionalPlain || ""}`;

    let salaryRange: string | undefined;
    if (job.salaryRange?.min && job.salaryRange?.max) {
      salaryRange = `${formatUsdK(Number(job.salaryRange.min))} – ${formatUsdK(
        Number(job.salaryRange.max)
      )}`;
    } else {
      salaryRange = extractSalaryFromText(plainText);
    }
    const experienceYears = extractExperienceFromText(plainText);

    mapped.push({
      id: `lever:${startup.slug}:${job.id}`,
      title: job.text,
      department,
      roleFunction: classifyRoleFunction(job.text, department),
      salaryRange,
      experienceYears,
      location,
      workMode,
      applyUrl: job.hostedUrl,
      sourceName: "Lever ATS",
      sourceBoardUrl: `https://jobs.lever.co/${startup.atsSlug}`,
      postedAt,
      hoursAgo,
      isFresh24h: hoursAgo <= 24,
      startup,
      decisionMaker: inferDecisionMaker(job.text, department, startup),
    });
  }
  return mapped;
}

async function fetchStartupJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  try {
    if (startup.atsType === "ashby") return await fetchAshbyJobs(startup);
    if (startup.atsType === "greenhouse") return await fetchGreenhouseJobs(startup);
    return await fetchLeverJobs(startup);
  } catch {
    return [];
  }
}

export async function getAllLiveJobs(forceRefresh = false): Promise<{
  jobs: JobOpportunity[];
  syncedAt: string;
}> {
  if (!forceRefresh && memoryCache && Date.now() < memoryCache.expiresAt) {
    return { jobs: memoryCache.jobs, syncedAt: memoryCache.syncedAt };
  }

  // Fetch in parallel batches of 16 to avoid rate limiting across 45+ live ATS boards
  const results: JobOpportunity[][] = [];
  const batchSize = 16;
  for (let i = 0; i < FUNDED_STARTUPS.length; i += batchSize) {
    const batch = FUNDED_STARTUPS.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map((s) => fetchStartupJobs(s)));
    results.push(...batchResults);
  }

  // Deduplicate multi-city identical postings (e.g., same company + same title across 7 US cities)
  const dedupedMap = new Map<string, { job: JobOpportunity; extraLocations: Set<string> }>();
  for (const job of results.flat()) {
    const key = `${job.startup.slug}::${job.title.trim().toLowerCase()}`;
    const existing = dedupedMap.get(key);
    if (!existing) {
      dedupedMap.set(key, { job, extraLocations: new Set() });
    } else {
      if (job.location && job.location !== existing.job.location) {
        existing.extraLocations.add(job.location);
      }
      // Keep freshest timestamp and fill salary/experience if missing on the primary copy
      if (job.hoursAgo < existing.job.hoursAgo) {
        existing.job.hoursAgo = job.hoursAgo;
        existing.job.postedAt = job.postedAt;
        existing.job.isFresh24h = job.isFresh24h;
      }
      if (!existing.job.salaryRange && job.salaryRange) {
        existing.job.salaryRange = job.salaryRange;
      }
      if (!existing.job.experienceYears && job.experienceYears) {
        existing.job.experienceYears = job.experienceYears;
      }
    }
  }

  const allJobs: JobOpportunity[] = Array.from(dedupedMap.values()).map(
    ({ job, extraLocations }) => {
      if (extraLocations.size > 0) {
        return {
          ...job,
          location: `${job.location} (+${extraLocations.size} more)`,
        };
      }
      return job;
    }
  );

  // Sort globally by freshest first
  allJobs.sort((a, b) => a.hoursAgo - b.hoursAgo);

  const syncedAt = new Date().toISOString();
  memoryCache = {
    jobs: allJobs,
    syncedAt,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return { jobs: allJobs, syncedAt };
}
