import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classifyJobSignals,
  classifyRoleFunction,
  deduplicateJobs,
  extractExperienceFromText,
  extractSalaryFromText,
  isEngineeringRole,
  isUsFriendlyLocation,
} from "@/lib/ats";
import type { JobOpportunity, StartupProfile } from "@/lib/types";

function makeStartup(overrides: Partial<StartupProfile> = {}): StartupProfile {
  return {
    slug: "acme-ai",
    name: "Acme AI",
    domain: "acme.ai",
    atsType: "ashby",
    atsSlug: "acme-ai",
    stage: "Series A",
    sector: "AI",
    fundingAmount: "$20M Series A",
    fundingDate: "Recent",
    leadInvestors: "Sequoia Capital",
    fundingSummary: "Scaling enterprise AI workflow automation.",
    hq: "San Francisco, CA",
    h1bVerified: true,
    h1bApprovalsRecent: 12,
    founderName: "Jane Doe",
    founderRole: "CEO & Co-Founder",
    ...overrides,
  };
}

function makeJob(overrides: Partial<JobOpportunity> = {}): JobOpportunity {
  const startup = overrides.startup ?? makeStartup();
  return {
    id: "ashby:acme-ai:1",
    title: "Product Manager Intern",
    department: "Product",
    roleFunction: "Product & Design",
    location: "San Francisco, CA",
    workMode: "Hybrid",
    applyUrl: "https://jobs.ashbyhq.com/acme-ai/1",
    sourceName: "Ashby ATS",
    sourceBoardUrl: "https://jobs.ashbyhq.com/acme-ai",
    postedAt: new Date().toISOString(),
    hoursAgo: 4,
    isFresh24h: true,
    startup,
    decisionMaker: {
      targetRole: "Head of Product",
      linkedinSearchUrl: "https://www.linkedin.com/search/results/people/",
      emailPattern: "first@acme.ai",
      outreachAngle: "Product scaling",
    },
    ...overrides,
  };
}

describe("ATS Pipeline: isEngineeringRole", () => {
  it("excludes software, data, ML research, and technical roles", () => {
    assert.equal(isEngineeringRole("Software Engineer", "Product"), true);
    assert.equal(isEngineeringRole("Data Analyst", "Operations"), true);
    assert.equal(isEngineeringRole("SWE Intern", "General"), true);
    assert.equal(isEngineeringRole("ML Research Intern", "General"), true);
    assert.equal(isEngineeringRole("AI Research Intern", "AI"), true);
    assert.equal(isEngineeringRole("Member of Technical Staff", "General"), true);
    assert.equal(isEngineeringRole("Solutions Architect", "Sales"), true);
    assert.equal(isEngineeringRole("DevOps Engineer", "Infrastructure"), true);
  });

  it("preserves non-engineering roles and non-eng internships even in Engineering/R&D departments", () => {
    assert.equal(isEngineeringRole("Product Manager Intern", "Engineering"), false);
    assert.equal(isEngineeringRole("Product Design Intern", "R&D"), false);
    assert.equal(isEngineeringRole("Growth Marketing Intern", "Marketing"), false);
    assert.equal(isEngineeringRole("Account Executive", "Sales"), false);
    assert.equal(isEngineeringRole("Chief of Staff", "Executive"), false);
    assert.equal(isEngineeringRole("Associate Product Manager", "Product"), false);
    assert.equal(isEngineeringRole("Market Research Analyst", "Strategy"), false);
    assert.equal(isEngineeringRole("Market Research Intern", "Marketing"), false);
    assert.equal(isEngineeringRole("Market Research Intern", "Strategy"), false);
    assert.equal(isEngineeringRole("UX Research", "Product"), false);
  });
});

describe("ATS Pipeline: classifyRoleFunction", () => {
  it("classifies core and student/new-grad roles into the 6 non-engineering functions", () => {
    assert.equal(classifyRoleFunction("Associate Product Manager", "General"), "Product & Design");
    assert.equal(classifyRoleFunction("APM", "Product"), "Product & Design");
    assert.equal(classifyRoleFunction("Product Intern", "General"), "Product & Design");
    assert.equal(classifyRoleFunction("Design Intern", "General"), "Product & Design");
    assert.equal(classifyRoleFunction("BDR Intern", "General"), "Sales & GTM");
    assert.equal(classifyRoleFunction("SDR Intern", "General"), "Sales & GTM");
    assert.equal(classifyRoleFunction("Sales Intern", "General"), "Sales & GTM");
    assert.equal(classifyRoleFunction("GTM Intern", "General"), "Sales & GTM");
    assert.equal(classifyRoleFunction("Growth Intern", "General"), "Growth & Marketing");
    assert.equal(classifyRoleFunction("Marketing Intern", "General"), "Growth & Marketing");
    assert.equal(classifyRoleFunction("Recruiting Coordinator", "General"), "Finance, Legal & People");
    assert.equal(classifyRoleFunction("Customer Success Manager", "CS"), "Partnerships & CS");
    assert.equal(classifyRoleFunction("Chief of Staff", "Operations"), "Ops & Chief of Staff");
  });
});

describe("ATS Pipeline: isUsFriendlyLocation", () => {
  it("excludes non-US countries, cities, and foreign-targeted titles", () => {
    assert.equal(isUsFriendlyLocation("London, UK", "Onsite"), false);
    assert.equal(isUsFriendlyLocation("Canada", "Hybrid"), false);
    assert.equal(isUsFriendlyLocation("Vancouver, BC", "Hybrid"), false);
    assert.equal(isUsFriendlyLocation("Bengaluru, India", "Onsite"), false);
    assert.equal(isUsFriendlyLocation("Berlin, Germany", "Remote"), false);
    assert.equal(isUsFriendlyLocation("EMEA", "Remote"), false);
    assert.equal(isUsFriendlyLocation("Remote", "Remote", "Account Executive - EMEA"), false);
  });

  it("accepts US cities, states, and US Remote locations", () => {
    assert.equal(isUsFriendlyLocation("San Francisco, CA", "Hybrid"), true);
    assert.equal(isUsFriendlyLocation("New York, NY", "Onsite"), true);
    assert.equal(isUsFriendlyLocation("Austin, TX", "Hybrid"), true);
    assert.equal(isUsFriendlyLocation("Remote", "Remote"), true);
    assert.equal(isUsFriendlyLocation("United States (Remote)", "Remote"), true);
  });
});

describe("ATS Pipeline: extractSalaryFromText", () => {
  it("parses annual USD ranges across formats", () => {
    assert.equal(extractSalaryFromText("Base salary: $140,000 - $195,000"), "$140K – $195K");
    assert.equal(extractSalaryFromText("Compensation: $190,000 $230,000 USD"), "$190K – $230K");
    assert.equal(extractSalaryFromText("Target OTE $120k - $160k"), "$120K – $160K");
  });

  it("parses explicit hourly USD ranges and single hourly rates without false positives", () => {
    assert.equal(extractSalaryFromText("Internship pay: $28 - $45/hr"), "$28 – $45/hr");
    assert.equal(extractSalaryFromText("Hourly compensation: $25 - $45/hr"), "$25 – $45/hr");
    assert.equal(extractSalaryFromText("Paid $30/hr for summer term"), "$30/hr");
    assert.equal(extractSalaryFromText("Compensation is $35 per hour"), "$35/hr");
    assert.equal(extractSalaryFromText("Includes $30 lunch credit and $50M funding"), undefined);
    assert.equal(extractSalaryFromText("Stipend $10/hr or consulting $250/hr"), undefined);
  });
});

describe("ATS Pipeline: extractExperienceFromText", () => {
  it("parses 0-2 yrs, up-to ranges, standard ranges, and N+ yrs", () => {
    assert.equal(extractExperienceFromText("Requires 0-2 years of experience"), "0–2 yrs");
    assert.equal(extractExperienceFromText("0-1 years in GTM or consulting"), "0–1 yrs");
    assert.equal(extractExperienceFromText("Up to 2 years of relevant experience"), "0–2 yrs");
    assert.equal(extractExperienceFromText("1-3 years in product operations"), "1–3 yrs");
    assert.equal(extractExperienceFromText("At least 3 years of experience selling SaaS"), "3+ yrs");
    assert.equal(extractExperienceFromText("5+ years leading revenue teams"), "5+ yrs");
  });
});

describe("ATS Pipeline: classifyJobSignals", () => {
  const h1bStartup = makeStartup({ h1bVerified: true, h1bApprovalsRecent: 15 });
  const nonH1bStartup = makeStartup({ h1bVerified: false, h1bApprovalsRecent: 0 });

  it("classifies internship, new-grad, entry-level, and senior levels accurately", () => {
    const internSignals = classifyJobSignals(
      "Product Manager Intern",
      "Summer internship paying $35/hr",
      nonH1bStartup
    );
    assert.equal(internSignals.isInternship, true);
    assert.equal(internSignals.isEntryLevel, true);
    assert.equal(internSignals.experienceLevel, "intern");
    assert.equal(internSignals.optFriendly, true);

    const newGradSignals = classifyJobSignals(
      "Associate Product Manager",
      "0-2 years of experience",
      h1bStartup,
      "0–2 yrs"
    );
    assert.equal(newGradSignals.isNewGrad, true);
    assert.equal(newGradSignals.isEntryLevel, true);
    assert.equal(newGradSignals.experienceLevel, "new-grad");
    assert.equal(newGradSignals.minExperienceYears, 0);
    assert.equal(newGradSignals.maxExperienceYears, 2);

    const entrySignals = classifyJobSignals(
      "Sales Development Representative",
      "1-2 years of outbound experience",
      h1bStartup,
      "1–2 yrs"
    );
    assert.equal(entrySignals.isInternship, false);
    assert.equal(entrySignals.isNewGrad, false);
    assert.equal(entrySignals.isEntryLevel, true);
    assert.equal(entrySignals.experienceLevel, "entry");
  });

  it("does not misclassify senior campus recruiter or VP roles as new-grad", () => {
    const campusRecruiter = classifyJobSignals(
      "Senior Campus Recruiter",
      "Lead campus recruiting and university grad hiring programs.",
      h1bStartup,
      "5+ yrs"
    );
    assert.equal(campusRecruiter.isNewGrad, false);
    assert.equal(campusRecruiter.isEntryLevel, false);
    assert.equal(campusRecruiter.experienceLevel, "senior");
    assert.equal(campusRecruiter.minExperienceYears, 5);

    const associateDirector = classifyJobSignals(
      "Associate Director of Partnerships",
      "Own strategic enterprise channel partnerships.",
      h1bStartup
    );
    assert.equal(associateDirector.isEntryLevel, false);
    assert.equal(associateDirector.experienceLevel, "senior");

    const opsAssociate = classifyJobSignals(
      "Operations Associate",
      "Support GTM and customer ops.",
      h1bStartup
    );
    assert.equal(opsAssociate.isEntryLevel, true);
    assert.equal(opsAssociate.experienceLevel, "entry");

    for (const title of ["University Recruiter", "Early Career Recruiter"]) {
      const recSignals = classifyJobSignals(
        title,
        "Manage our New Grad and early career hiring across US campuses.",
        h1bStartup
      );
      assert.equal(recSignals.isNewGrad, false, `Expected ${title} not to be classified as new-grad`);
    }

    const seniorGtmTitles = [
      "Director of Sales Development",
      "VP of Sales Development",
      "BDR Manager",
      "Manager, Sales Development",
      "Senior Recruiting Coordinator",
    ];
    for (const title of seniorGtmTitles) {
      const signals = classifyJobSignals(title, "Lead outbound and recruiting teams.", h1bStartup);
      assert.equal(signals.isEntryLevel, false, `Expected ${title} not to be entry-level`);
      assert.notEqual(signals.experienceLevel, "entry", `Expected ${title} experienceLevel !== 'entry'`);
    }
  });

  it("detects citizenship/no-sponsorship locks and disables optFriendly accordingly", () => {
    const lockedByCitizenship = classifyJobSignals(
      "Operations Associate",
      "Must be a U.S. Citizen. Security clearance eligible.",
      h1bStartup
    );
    assert.equal(lockedByCitizenship.requiresUsCitizenship, true);
    assert.equal(lockedByCitizenship.optFriendly, false);

    const lockedByNoSponsor = classifyJobSignals(
      "Product Manager Intern",
      "This company does not sponsor visas for this position.",
      h1bStartup
    );
    assert.equal(lockedByNoSponsor.requiresUsCitizenship, true);
    assert.equal(lockedByNoSponsor.optFriendly, false);

    const lockedByUnableToSponsor = classifyJobSignals(
      "Growth Associate",
      "We are unable to sponsor work visas at this time.",
      h1bStartup
    );
    assert.equal(lockedByUnableToSponsor.requiresUsCitizenship, true);
    assert.equal(lockedByUnableToSponsor.optFriendly, false);

    const noSponsorPhrases = [
      "Must be authorized to work in the US without visa sponsorship.",
      "We cannot provide visa sponsorship at this time.",
      "Sponsorship is not available for this role.",
      "We don't sponsor work visas.",
    ];
    for (const phrase of noSponsorPhrases) {
      const locked = classifyJobSignals("Operations Associate", phrase, h1bStartup);
      assert.equal(locked.requiresUsCitizenship, true, `Expected requiresUsCitizenship for: ${phrase}`);
      assert.equal(locked.optFriendly, false, `Expected optFriendly=false for: ${phrase}`);
    }

    const usPersonsOnly = classifyJobSignals(
      "Growth Associate",
      "ITAR compliance: U.S. persons only.",
      h1bStartup
    );
    assert.equal(usPersonsOnly.requiresUsCitizenship, true);
    assert.equal(usPersonsOnly.optFriendly, false);

    const optExplicit = classifyJobSignals(
      "Account Executive",
      "Open to F-1 OPT and visa sponsorship available.",
      nonH1bStartup
    );
    assert.equal(optExplicit.requiresUsCitizenship, false);
    assert.equal(optExplicit.optFriendly, true);
  });
});

describe("ATS Pipeline: deduplicateJobs", () => {
  it("collapses multi-city postings, keeps freshest timestamp, and merges metadata and flags", () => {
    const sfCopy = makeJob({
      id: "ashby:acme-ai:sf",
      title: "Operations Associate",
      location: "San Francisco, CA",
      hoursAgo: 18,
      postedAt: "2026-12-04T12:00:00.000Z",
      isFresh24h: true,
      salaryRange: undefined,
      experienceYears: undefined,
      isEntryLevel: false,
      optFriendly: false,
      requiresUsCitizenship: true,
    });
    const nycCopy = makeJob({
      id: "ashby:acme-ai:nyc",
      title: "  operations associate ",
      location: "New York, NY",
      hoursAgo: 3,
      postedAt: "2026-12-05T03:00:00.000Z",
      isFresh24h: true,
      salaryRange: "$90K – $115K",
      experienceYears: "0–2 yrs",
      isEntryLevel: true,
      optFriendly: true,
      requiresUsCitizenship: false,
    });
    const austinCopy = makeJob({
      id: "ashby:acme-ai:atx",
      title: "Operations Associate",
      location: "Austin, TX",
      hoursAgo: 30,
      isFresh24h: false,
      requiresUsCitizenship: true,
    });

    const deduped = deduplicateJobs([sfCopy, nycCopy, austinCopy]);
    assert.equal(deduped.length, 1);
    const merged = deduped[0];
    assert.equal(merged.location, "San Francisco, CA (+2 more)");
    assert.equal(merged.hoursAgo, 3);
    assert.equal(merged.postedAt, "2026-12-05T03:00:00.000Z");
    assert.equal(merged.salaryRange, "$90K – $115K");
    assert.equal(merged.experienceYears, "0–2 yrs");
    assert.equal(merged.isEntryLevel, true);
    assert.equal(merged.optFriendly, true);
    assert.equal(merged.requiresUsCitizenship, false);
  });
});
