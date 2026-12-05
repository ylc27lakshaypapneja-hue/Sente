import { FUNDED_STARTUPS } from "./startups";
import { inferDecisionMaker } from "./decision-maker";
import {
  ExperienceLevel,
  JobOpportunity,
  RoleFunction,
  StartupProfile,
  WorkMode,
} from "./types";

interface CacheEntry {
  jobs: JobOpportunity[];
  syncedAt: string;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh cloud cache
let memoryCache: CacheEntry | null = null;

export function isEngineeringRole(title: string, department: string): boolean {
  const t = title.toLowerCase();
  const d = department.toLowerCase();

  // Ruthlessly exclude ANY engineering, technical, science, or architecture title
  const strictTechTitle =
    /\b(engineer|engineering|developer|scientist|researcher|architect|devops|sre|swe|fde|programmer|technician|sysadmin|infrastructure|hardware|firmware|embedded|compiler|kernel|mlops|data science|data analyst|analytics engineer|quantitative|quant|it support|helpdesk|network|cybersecurity|infosec|security|qa|quality assurance|test automation|robotics|physicist|biologist|chemist|machinist|electrician|mechanic|technologist|member of technical staff)\b|\b(?:ml|ai|applied|machine learning|llm|nlp|cv|robotics|systems|security|software|data|quant(?:itative)?|scientific|bio|chem|physics)\s+research(?:\s+intern)?\b|\bresearch\s+(?:scientist|engineer|developer)\s*(?:intern)?\b/i;

  if (strictTechTitle.test(t)) return true;

  // Also exclude roles inside pure engineering/research departments unless clearly PM/Design/GTM/Ops
  if (
    /\b(engineering|r&d|research|infrastructure|data science|machine learning)\b/i.test(d) &&
    !/(product manager|product management|product design|product intern|design intern|designer|program manager|operations|chief of staff|recruiter|marketing|sales|partnerships)/i.test(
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
    /\b(account executive|sales|sdr|bdr|gtm|revenue|commercial|enterprise ae|mid-market|solutions consultant|deal desk|sales enablement|go-to-market|business development representative|bdr intern|sdr intern|sales intern|gtm intern)\b/i.test(
      t
    )
  ) {
    return "Sales & GTM";
  }
  if (
    /\b(product manager|associate product manager|apm|product lead|head of product|vp of product|product design|product designer|product intern|design intern|designer|ux|ui|brand design|creative director|copywriter|product management)\b/i.test(
      t
    )
  ) {
    return "Product & Design";
  }
  if (
    /\b(marketing|growth|growth intern|marketing intern|demand gen|content|public relations|pr|events|field marketing|community|social media|seo|brand|communications manager|head of communications|vp of communications)\b/i.test(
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
    /\b(finance|accounting|accountant|controller|fp&a|tax|treasury|payroll|legal|counsel|attorney|compliance|privacy|policy|people|recruiter|recruiting|recruiting coordinator|talent|hr|human resources|workplace|sourcer|compensation|benefits)\b/i.test(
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

export function isUsFriendlyLocation(location: string, workMode: WorkMode, title = ""): boolean {
  const loc = location.toLowerCase();
  const titleLower = title.toLowerCase();

  // Strictly exclude non-US regions/countries in either location or title
  const nonUsPattern =
    /\b(uk|united kingdom|london|europe|emea|apac|india|bengaluru|bangalore|mumbai|delhi|hyderabad|singapore|berlin|munich|germany|paris|france|tokyo|japan|seoul|korea|sydney|melbourne|australia|anz|new zealand|dubai|uae|united arab emirates|turkey|istanbul|brazil|sao paulo|latam|mexico|argentina|colombia|canada|toronto|vancouver|montreal|spain|madrid|barcelona|italy|milan|netherlands|amsterdam|sweden|stockholm|ireland|dublin|israel|tel aviv|china|shanghai|beijing|hong kong|taiwan|poland|warsaw|switzerland|zurich|mena|middle east|dach|nordics|benelux|south africa|nigeria|kenya|philippines|manila)\b/i;

  // If location explicitly mentions US/a US city, keep it unless title explicitly targets a foreign market
  const usCityMarkers = [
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
    "north america",
    "americas",
  ];

  const usStateRegex =
    /,\s*(?:al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|dc)\b/i;

  if (nonUsPattern.test(titleLower)) return false;

  const hasUsMarker =
    usCityMarkers.some((m) => loc.includes(m)) ||
    usStateRegex.test(loc) ||
    /\bus\b/i.test(loc);

  if (nonUsPattern.test(loc) && !hasUsMarker) return false;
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

export function extractSalaryFromText(text: string): string | undefined {
  if (!text) return undefined;

  // Match USD annual salary ranges like $140,000 - $195,000, $190,000 — $230,000 USD, or $150,000 to $210,000
  const fullMatch = text.match(
    /\$\s?(\d{2,3}),(\d{3})(?:\.\d{2})?\s*(?:USD)?\s*(?:-|–|—|to|\/)\s*\$?\s?(\d{2,3}),(\d{3})(?:\.\d{2})?/i
  );
  if (fullMatch) {
    const min = Number(`${fullMatch[1]}${fullMatch[2]}`);
    const max = Number(`${fullMatch[3]}${fullMatch[4]}`);
    if (min >= 40000 && max <= 950000 && max >= min) {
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
    if (min >= 40000 && max <= 950000 && max >= min) {
      return `${formatUsdK(min)} – ${formatUsdK(max)}`;
    }
  }

  const kMatch = text.match(
    /\$\s?(\d{2,3})(?:\.\d+)?\s?[kK]\s*(?:-|–|—|to)\s*\$?\s?(\d{2,3})(?:\.\d+)?\s?[kK]/
  );
  if (kMatch) {
    const min = Number(kMatch[1]);
    const max = Number(kMatch[2]);
    if (min >= 40 && max <= 950 && max >= min) {
      return `$${min}K – $${max}K`;
    }
  }

  // Explicit hourly USD range (e.g., "$28 - $45/hr", "$25–$35 per hour")
  const hourlyRangeMatch = text.match(
    /\$\s?(\d{2,3})(?:\.\d{1,2})?(?:\s*(?:\/hr|\/hour|per\s+hour|an\s+hour))?\s*(?:-|–|—|to)\s*\$?\s?(\d{2,3})(?:\.\d{1,2})?\s*(?:\/hr|\/hour|per\s+hour|an\s+hour|hourly)\b/i
  );
  if (hourlyRangeMatch) {
    const min = Number(hourlyRangeMatch[1]);
    const max = Number(hourlyRangeMatch[2]);
    if (min >= 15 && max <= 200 && max >= min) {
      return `$${min} – $${max}/hr`;
    }
  }

  // Explicit single hourly USD rate (e.g., "$30/hr", "$35 per hour")
  const hourlySingleMatch = text.match(
    /\$\s?(\d{2,3})(?:\.\d{1,2})?\s*(?:\/hr|\/hour|per\s+hour|an\s+hour|hourly)\b/i
  );
  if (hourlySingleMatch) {
    const rate = Number(hourlySingleMatch[1]);
    if (rate >= 15 && rate <= 200) {
      return `$${rate}/hr`;
    }
  }

  return undefined;
}

export function extractExperienceFromText(text: string): string | undefined {
  if (!text) return undefined;

  // Match ranges like "0-2 years", "3-5 years", "5–8+ yrs", "4 to 6 years"
  const rangeMatch = text.match(
    /\b(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\+?\s*(?:years?|yrs?)\b/i
  );
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (min >= 0 && max <= 20 && max > min) {
      return `${min}–${max} yrs`;
    }
  }

  // Match "up to 2 years", "under 3 years", "maximum of 2 years"
  const upToMatch = text.match(
    /(?:up to|under|max(?:imum)?(?: of)?)\s+(\d{1,2})\s*(?:years?|yrs?)\b/i
  );
  if (upToMatch) {
    const max = Number(upToMatch[1]);
    if (max >= 1 && max <= 5) {
      return `0–${max} yrs`;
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

export interface JobSignalClassification {
  experienceLevel: ExperienceLevel;
  isInternship: boolean;
  isNewGrad: boolean;
  isEntryLevel: boolean;
  minExperienceYears?: number;
  maxExperienceYears?: number;
  requiresUsCitizenship: boolean;
  optFriendly: boolean;
}

export function classifyJobSignals(
  title: string,
  plainText: string,
  startup: StartupProfile,
  experienceYears?: string
): JobSignalClassification {
  const isSeniorTitle =
    /\b(senior|sr\.?|staff|principal|lead|director|vp|head of|chief)\b/i.test(title);

  let minExperienceYears: number | undefined;
  let maxExperienceYears: number | undefined;
  if (experienceYears) {
    const rangeMatch = experienceYears.match(/(\d{1,2})\s*[–-]\s*(\d{1,2})/);
    if (rangeMatch) {
      minExperienceYears = Number(rangeMatch[1]);
      maxExperienceYears = Number(rangeMatch[2]);
    } else {
      const plusMatch = experienceYears.match(/(\d{1,2})\+/);
      if (plusMatch) {
        minExperienceYears = Number(plusMatch[1]);
      }
    }
  }

  const isInternship =
    /\b(intern|internship|co-op|coop|summer analyst|fellowship|apprentice)\b/i.test(title);

  const isCampusRecruiterTitle =
    /\b(?:campus|university|early[- ]career|early[- ]talent)\s+recruit(?:er|ing|ment)\b/i.test(
      title
    );
  const titleNewGrad =
    !isCampusRecruiterTitle &&
    /\b(new grad|new graduate|recent grad|university grad|early career|class of 202[5-8]|associate product manager|apm|rotational)\b/i.test(
      title
    );
  const bodyNewGrad =
    !isSeniorTitle &&
    !isCampusRecruiterTitle &&
    (minExperienceYears === undefined || minExperienceYears <= 2) &&
    /\b(new grad|new graduate|recent grad|university grad|early career|class of 202[5-8]|rotational)\b/i.test(
      plainText
    );
  const isNewGrad = titleNewGrad || bodyNewGrad;

  const isAssociateEntryTitle =
    /\bassociate\b/i.test(title) &&
    !/\b(associate\s+(?:director|vp|partner|general counsel))\b/i.test(title) &&
    !isSeniorTitle;

  const isEntryTitle =
    !isSeniorTitle &&
    !/\bmanager\b/i.test(title) &&
    /\b(junior|entry[- ]level|coordinator|sdr|bdr|sales development|business development representative)\b/i.test(
      title
    );

  const isEarlyExpByYears =
    minExperienceYears !== undefined &&
    minExperienceYears <= 2 &&
    !isSeniorTitle &&
    !/\bmanager\b/i.test(title);

  const isEntryLevel =
    isInternship || isNewGrad || isEntryTitle || isAssociateEntryTitle || isEarlyExpByYears;

  let experienceLevel: ExperienceLevel;
  if (isInternship) {
    experienceLevel = "intern";
  } else if (isNewGrad) {
    experienceLevel = "new-grad";
  } else if (isEntryLevel) {
    experienceLevel = "entry";
  } else if (isSeniorTitle || (minExperienceYears ?? 0) >= 6) {
    experienceLevel = "senior";
  } else {
    experienceLevel = "mid";
  }

  const requiresUsCitizenship =
    /\b(u\.?s\.?\s+citizen(?:ship)?\s+(?:required|only)|must be a u\.?s\.?\s+citizen|u\.?s\.?\s+persons?\s+only|security clearance|ts\/sci|itar|export control|no visa sponsorship|will not sponsor|does not sponsor|do not sponsor|unable to sponsor|cannot sponsor|cannot provide visa sponsorship|cannot offer visa sponsorship|not able to sponsor|no sponsorship|without sponsorship|without visa sponsorship|without work sponsorship|sponsorship is not available|sponsorship not available|don['’]t sponsor|doesn['’]t sponsor|won['’]t sponsor)\b/i.test(
      plainText
    );

  const optFriendly =
    !requiresUsCitizenship &&
    (startup.h1bVerified ||
      isInternship ||
      isNewGrad ||
      /\b(opt|cpt|visa sponsorship|sponsorship available)\b/i.test(plainText));

  return {
    experienceLevel,
    isInternship,
    isNewGrad,
    isEntryLevel,
    minExperienceYears,
    maxExperienceYears,
    requiresUsCitizenship,
    optFriendly,
  };
}

export function deduplicateJobs(jobs: JobOpportunity[]): JobOpportunity[] {
  const dedupedMap = new Map<
    string,
    { job: JobOpportunity; extraLocations: Set<string> }
  >();

  for (const rawJob of jobs) {
    const job: JobOpportunity = { ...rawJob };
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
        existing.job.minExperienceYears = job.minExperienceYears;
        existing.job.maxExperienceYears = job.maxExperienceYears;
      }
      existing.job.isEntryLevel = Boolean(existing.job.isEntryLevel || job.isEntryLevel);
      existing.job.isInternship = Boolean(existing.job.isInternship || job.isInternship);
      existing.job.isNewGrad = Boolean(existing.job.isNewGrad || job.isNewGrad);
      existing.job.optFriendly = Boolean(existing.job.optFriendly || job.optFriendly);
      existing.job.requiresUsCitizenship = Boolean(
        existing.job.requiresUsCitizenship && job.requiresUsCitizenship
      );
      if (existing.job.isInternship) {
        existing.job.experienceLevel = "intern";
      } else if (existing.job.isNewGrad && existing.job.experienceLevel !== "intern") {
        existing.job.experienceLevel = "new-grad";
      } else if (
        existing.job.isEntryLevel &&
        existing.job.experienceLevel !== "intern" &&
        existing.job.experienceLevel !== "new-grad"
      ) {
        existing.job.experienceLevel = "entry";
      }
    }
  }

  return Array.from(dedupedMap.values()).map(({ job, extraLocations }) => {
    if (extraLocations.size > 0) {
      return {
        ...job,
        location: `${job.location} (+${extraLocations.size} more)`,
      };
    }
    return job;
  });
}

function computeHoursAgo(isoDate: string): number {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 48;
  return Math.max(0.2, Number(((Date.now() - ts) / (1000 * 60 * 60)).toFixed(1)));
}

const ATS_FETCH_INIT = {
  headers: { "User-Agent": "SenteRadar/1.0" },
  next: { revalidate: 900 },
} as RequestInit;

async function fetchAshbyJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  const res = await fetch(
    `https://api.ashbyhq.com/posting-api/job-board/${startup.atsSlug}?includeCompensation=true`,
    ATS_FETCH_INIT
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
    const signals = classifyJobSignals(job.title, plainText, startup, experienceYears);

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
      ...signals,
    });
  }
  return mapped;
}

async function fetchGreenhouseJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  const res = await fetch(
    `https://boards-api.greenhouse.io/v1/boards/${startup.atsSlug}/jobs?content=true`,
    ATS_FETCH_INIT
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
    const signals = classifyJobSignals(job.title, plainText, startup, experienceYears);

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
      ...signals,
    });
  }
  return mapped;
}

async function fetchLeverJobs(startup: StartupProfile): Promise<JobOpportunity[]> {
  const res = await fetch(
    `https://api.lever.co/v0/postings/${startup.atsSlug}?mode=json`,
    ATS_FETCH_INIT
  );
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
    const signals = classifyJobSignals(job.text, plainText, startup, experienceYears);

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
      ...signals,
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

const SNAPSHOT_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours max before falling back to live scrape

async function fetchSnapshotJobs(bypassCdn = false): Promise<{
  jobs: JobOpportunity[];
  syncedAt: string;
} | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || process.env.RADAR_SKIP_SNAPSHOT === "1") {
    return null;
  }

  try {
    const base = supabaseUrl.replace(/\/+$/, "");
    const url = `${base}/storage/v1/object/public/radar-cache/live-jobs.json${
      bypassCdn ? `?t=${Date.now()}` : ""
    }`;
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      jobs?: JobOpportunity[];
      syncedAt?: string;
    };
    if (!Array.isArray(payload.jobs) || payload.jobs.length === 0 || !payload.syncedAt) {
      return null;
    }

    const ageMs = Date.now() - new Date(payload.syncedAt).getTime();
    if (Number.isFinite(ageMs) && ageMs > SNAPSHOT_MAX_AGE_MS) {
      return null;
    }

    // Recompute live age/freshness against current clock (O(n) cheap pass)
    const jobs = payload.jobs
      .map((j) => {
        const hoursAgo = computeHoursAgo(j.postedAt);
        return {
          ...j,
          hoursAgo,
          isFresh24h: hoursAgo <= 24,
        };
      })
      .filter((j) => j.hoursAgo <= MAX_ROLE_AGE_HOURS);

    jobs.sort((a, b) => a.hoursAgo - b.hoursAgo);
    return { jobs, syncedAt: payload.syncedAt };
  } catch {
    return null;
  }
}

export async function scrapeAllLiveJobsFresh(): Promise<{
  jobs: JobOpportunity[];
  syncedAt: string;
}> {
  // Fetch in parallel batches of 16 to avoid rate limiting across 48 live ATS boards
  const results: JobOpportunity[][] = [];
  const batchSize = 16;
  for (let i = 0; i < FUNDED_STARTUPS.length; i += batchSize) {
    const batch = FUNDED_STARTUPS.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map((s) => fetchStartupJobs(s)));
    results.push(...batchResults);
  }

  // Deduplicate multi-city identical postings (e.g., same company + same title across 7 US cities)
  const allJobs = deduplicateJobs(results.flat());

  // Sort globally by freshest first
  allJobs.sort((a, b) => a.hoursAgo - b.hoursAgo);

  return { jobs: allJobs, syncedAt: new Date().toISOString() };
}

export async function getAllLiveJobs(forceRefresh = false): Promise<{
  jobs: JobOpportunity[];
  syncedAt: string;
}> {
  if (!forceRefresh && memoryCache && Date.now() < memoryCache.expiresAt) {
    return { jobs: memoryCache.jobs, syncedAt: memoryCache.syncedAt };
  }

  // Fast path: 1 single fetch from Supabase Storage snapshot (keeps Cloudflare Workers Free < 5ms CPU & 1 subrequest)
  const snapshot = await fetchSnapshotJobs(forceRefresh);
  if (snapshot) {
    memoryCache = {
      jobs: snapshot.jobs,
      syncedAt: snapshot.syncedAt,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    return snapshot;
  }

  const fresh = await scrapeAllLiveJobsFresh();
  memoryCache = {
    jobs: fresh.jobs,
    syncedAt: fresh.syncedAt,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return fresh;
}
