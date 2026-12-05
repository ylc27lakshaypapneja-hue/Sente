import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { matchJobsToProfile } from "@/lib/matcher";
import type { JobOpportunity, StartupProfile } from "@/lib/types";

function makeStartup(overrides: Partial<StartupProfile> = {}): StartupProfile {
  return {
    slug: "startup-a",
    name: "Startup A",
    domain: "startupa.com",
    atsType: "ashby",
    atsSlug: "startup-a",
    stage: "Series A",
    sector: "AI",
    fundingAmount: "$25M Series A",
    fundingDate: "Recent",
    leadInvestors: "Benchmark",
    fundingSummary: "Scaling enterprise AI tools.",
    hq: "San Francisco, CA",
    h1bVerified: true,
    h1bApprovalsRecent: 14,
    founderName: "Alex Founder",
    founderRole: "CEO",
    ...overrides,
  };
}

function makeJob(overrides: Partial<JobOpportunity> = {}): JobOpportunity {
  const startup = overrides.startup ?? makeStartup();
  return {
    id: `job-${Math.random().toString(36).slice(2, 8)}`,
    title: "Product Manager",
    department: "Product",
    roleFunction: "Product & Design",
    location: "San Francisco, CA",
    workMode: "Hybrid",
    applyUrl: "https://jobs.ashbyhq.com/startup-a/1",
    sourceName: "Ashby ATS",
    sourceBoardUrl: "https://jobs.ashbyhq.com/startup-a",
    postedAt: new Date().toISOString(),
    hoursAgo: 5,
    isFresh24h: true,
    startup,
    decisionMaker: {
      targetRole: "Head of Product",
      linkedinSearchUrl: "https://www.linkedin.com/search/results/people/",
      emailPattern: "first@startupa.com",
      outreachAngle: "Product velocity",
    },
    ...overrides,
  };
}

describe("Smart Matcher: matchJobsToProfile", () => {
  it("detects student-intern track and ranks internships above VP/Senior roles", () => {
    const internJob = makeJob({
      id: "intern-pm",
      title: "Product Manager Intern",
      roleFunction: "Product & Design",
      experienceLevel: "intern",
      isInternship: true,
      isEntryLevel: true,
      minExperienceYears: 0,
      maxExperienceYears: 1,
      startup: makeStartup({ slug: "intern-co", name: "InternCo" }),
    });
    const vpJob = makeJob({
      id: "vp-prod",
      title: "VP of Product",
      roleFunction: "Product & Design",
      experienceLevel: "senior",
      experienceYears: "10+ yrs",
      minExperienceYears: 10,
      startup: makeStartup({ slug: "vp-co", name: "VPCo" }),
    });

    const result = matchJobsToProfile([vpJob, internJob], {
      profileText:
        "Junior college student studying Economics & CS, seeking a Summer Product Manager internship. F-1 CPT eligible.",
    });

    assert.equal(result.candidateTrack, "student-intern");
    assert.equal(result.totalEvaluated, 2);
    assert.equal(result.matches[0]?.id, "intern-pm");
    assert.ok(result.matches[0].matchScore > result.matches[1].matchScore);
  });

  it("detects new-grad track and ranks entry/new-grad roles above senior roles", () => {
    const newGradBdr = makeJob({
      id: "ng-bdr",
      title: "Sales Development Representative (New Grad)",
      roleFunction: "Sales & GTM",
      experienceLevel: "new-grad",
      isNewGrad: true,
      isEntryLevel: true,
      experienceYears: "0–1 yrs",
      minExperienceYears: 0,
      maxExperienceYears: 1,
      startup: makeStartup({ slug: "gtm-co", name: "GTMCo" }),
    });
    const seniorDirectorSales = makeJob({
      id: "dir-sales",
      title: "Senior Director of Enterprise Sales",
      roleFunction: "Sales & GTM",
      experienceLevel: "senior",
      experienceYears: "8+ yrs",
      minExperienceYears: 8,
      startup: makeStartup({ slug: "ent-co", name: "EntCo" }),
    });

    const result = matchJobsToProfile([seniorDirectorSales, newGradBdr], {
      profileText:
        "Class of 2026 recent graduate with 1 year experience in SDR and GTM outbound pipeline, looking for entry-level Sales Development role.",
    });

    assert.equal(result.candidateTrack, "new-grad");
    assert.equal(result.detectedFunction, "Sales & GTM");
    assert.equal(result.matches[0]?.id, "ng-bdr");
  });

  it("prioritizes H-1B verified non-locked roles and penalizes citizenship-locked roles for F-1/OPT/H-1B candidates", () => {
    const h1bOpen = makeJob({
      id: "pm-h1b",
      title: "Associate Product Manager",
      roleFunction: "Product & Design",
      experienceLevel: "new-grad",
      isNewGrad: true,
      isEntryLevel: true,
      requiresUsCitizenship: false,
      optFriendly: true,
      startup: makeStartup({ slug: "open-co", name: "OpenCo", h1bVerified: true }),
    });
    const citizenshipLocked = makeJob({
      id: "pm-locked",
      title: "Associate Product Manager",
      roleFunction: "Product & Design",
      experienceLevel: "new-grad",
      isNewGrad: true,
      isEntryLevel: true,
      requiresUsCitizenship: true,
      optFriendly: false,
      startup: makeStartup({ slug: "locked-co", name: "LockedCo", h1bVerified: true }),
    });

    const result = matchJobsToProfile([citizenshipLocked, h1bOpen], {
      profileText:
        "New grad on F-1 OPT seeking H-1B sponsorship for Associate Product Manager roles at AI startups.",
    });

    assert.equal(result.matches[0]?.id, "pm-h1b");
    assert.ok(result.matches[0].matchScore > result.matches[1].matchScore);
  });

  it("accurately matches experienced GTM operators and detects years & function", () => {
    const aeRole = makeJob({
      id: "ent-ae",
      title: "Enterprise Account Executive",
      roleFunction: "Sales & GTM",
      experienceLevel: "senior",
      experienceYears: "5+ yrs",
      minExperienceYears: 5,
      startup: makeStartup({ slug: "sales-co", name: "SalesCo" }),
    });
    const controllerRole = makeJob({
      id: "controller",
      title: "Corporate Controller",
      roleFunction: "Finance, Legal & People",
      experienceLevel: "senior",
      experienceYears: "7+ yrs",
      minExperienceYears: 7,
      startup: makeStartup({ slug: "fin-co", name: "FinCo" }),
    });

    const result = matchJobsToProfile([controllerRole, aeRole], {
      profileText:
        "7 years closing enterprise B2B SaaS deals as Account Executive, MEDDIC, quota attainment, $2M ARR.",
    });

    assert.equal(result.candidateTrack, "experienced");
    assert.equal(result.detectedFunction, "Sales & GTM");
    assert.equal(result.candidateYears, 7);
    assert.equal(result.matches[0]?.id, "ent-ae");
  });

  it("enforces per-company diversity cap of 4 matches per startup and max 40 results", () => {
    const sameStartup = makeStartup({ slug: "mega-co", name: "MegaCo" });
    const manyJobs: JobOpportunity[] = Array.from({ length: 12 }, (_, idx) =>
      makeJob({
        id: `mega-${idx}`,
        title: `Operations Manager ${idx}`,
        roleFunction: "Ops & Chief of Staff",
        startup: sameStartup,
      })
    );

    const result = matchJobsToProfile(manyJobs, {
      profileText: "4 years in BizOps and strategic operations at SaaS startups.",
    });

    assert.equal(result.matches.length, 4);
  });

  it("distinguishes college alum experienced/new-grad tracks and ranks same-function interns above wrong-function interns", () => {
    const aeIntern = makeJob({
      id: "ae-intern",
      title: "Account Executive Intern",
      roleFunction: "Sales & GTM",
      experienceLevel: "intern",
      isInternship: true,
      isEntryLevel: true,
      hoursAgo: 1,
      startup: makeStartup({ slug: "sales-intern-co", name: "SalesInternCo" }),
    });
    const opsIntern = makeJob({
      id: "ops-intern",
      title: "Operations Intern",
      roleFunction: "Ops & Chief of Staff",
      experienceLevel: "intern",
      isInternship: true,
      isEntryLevel: true,
      hoursAgo: 3,
      startup: makeStartup({ slug: "ops-intern-co", name: "OpsInternCo" }),
    });

    const alumExperienced = matchJobsToProfile([aeIntern, opsIntern], {
      profileText: "Boston College, 7 years Account Executive experience",
    });
    assert.equal(alumExperienced.candidateTrack, "experienced");

    const collegeGrad = matchJobsToProfile([aeIntern, opsIntern], {
      profileText: "Graduated from college in 2025, seeking full-time Associate Product Manager role",
    });
    assert.equal(collegeGrad.candidateTrack, "new-grad");

    const opsStudent = matchJobsToProfile([aeIntern, opsIntern], {
      profileText: "College student seeking Operations intern role",
    });
    assert.equal(opsStudent.candidateTrack, "student-intern");
    assert.equal(opsStudent.matches[0]?.id, "ops-intern");
    assert.ok(opsStudent.matches[0].matchScore > opsStudent.matches[1].matchScore);
  });
});
