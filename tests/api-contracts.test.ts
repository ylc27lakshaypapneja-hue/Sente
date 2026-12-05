import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET as getJobs } from "@/app/api/jobs/route";
import { POST as postMatch } from "@/app/api/match/route";
import { POST as postPitch } from "@/app/api/pitch/route";
import {
  DELETE as deleteAlert,
  GET as getAlerts,
  POST as postAlert,
} from "@/app/api/alerts/route";
import { POST as postCheckout } from "@/app/api/checkout/route";
import type { JobOpportunity, StartupProfile } from "@/lib/types";

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createAtsMockFetch(): typeof fetch {
  const recentIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  return async (input: string | URL | Request): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    // Resend (Ashby, h1bVerified: false)
    if (url.includes("api.ashbyhq.com/posting-api/job-board/resend")) {
      return makeJsonResponse({
        jobs: [
          {
            id: "r-swe",
            title: "Software Engineer",
            department: "Engineering",
            location: "San Francisco, CA",
            publishedAt: recentIso,
            descriptionPlain: "Building distributed systems.",
            jobUrl: "https://jobs.ashbyhq.com/resend/r-swe",
          },
          {
            id: "r-uk",
            title: "Account Executive",
            department: "Sales",
            location: "London, UK",
            publishedAt: recentIso,
            descriptionPlain: "Selling across EMEA.",
            jobUrl: "https://jobs.ashbyhq.com/resend/r-uk",
          },
          {
            id: "r-intern",
            title: "Product Manager Intern",
            department: "Product",
            location: "San Francisco, CA",
            publishedAt: recentIso,
            descriptionPlain: "Summer internship paying $35/hr for product builders.",
            jobUrl: "https://jobs.ashbyhq.com/resend/r-intern",
          },
        ],
      });
    }

    // Mercury (Greenhouse, h1bVerified: true)
    if (url.includes("boards-api.greenhouse.io/v1/boards/mercury/jobs")) {
      return makeJsonResponse({
        jobs: [
          {
            id: 101,
            title: "Associate Product Manager",
            departments: [{ name: "Product" }],
            location: { name: "New York, NY" },
            updated_at: recentIso,
            absolute_url: "https://boards.greenhouse.io/mercury/jobs/101",
            content:
              "<p>New grad APM program. 0-2 years of experience. $130,000 - $155,000.</p>",
          },
          {
            id: 102,
            title: "Enterprise Account Executive",
            departments: [{ name: "Sales" }],
            location: { name: "Remote" },
            updated_at: recentIso,
            absolute_url: "https://boards.greenhouse.io/mercury/jobs/102",
            content: "<p>5+ years closing enterprise fintech. $170,000 - $220,000.</p>",
          },
          {
            id: 103,
            title: "Operations Coordinator",
            departments: [{ name: "Operations" }],
            location: { name: "San Francisco, CA" },
            updated_at: recentIso,
            absolute_url: "https://boards.greenhouse.io/mercury/jobs/103",
            content: "<p>Must be a U.S. Citizen. Entry level compliance ops.</p>",
          },
        ],
      });
    }

    // Ro (Lever, h1bVerified: true)
    if (url.includes("api.lever.co/v0/postings/ro")) {
      return makeJsonResponse([
        {
          id: "ro-growth",
          text: "Growth Marketing Intern",
          categories: { team: "Marketing", location: "New York, NY" },
          createdAt: Date.now() - 3 * 60 * 60 * 1000,
          hostedUrl: "https://jobs.lever.co/ro/ro-growth",
          descriptionPlain: "Paid $30/hr summer marketing internship.",
        },
      ]);
    }

    return makeJsonResponse({ error: "Not found" }, 404);
  };
}

function makeSampleJob(overrides: Partial<JobOpportunity> = {}): JobOpportunity {
  const startup: StartupProfile = {
    slug: "resend",
    name: "Resend",
    domain: "resend.com",
    atsType: "ashby",
    atsSlug: "resend",
    stage: "Seed",
    sector: "DevTools",
    fundingAmount: "$3M Seed",
    fundingDate: "Recent",
    leadInvestors: "SV Angel, Y Combinator",
    fundingSummary: "Building the modern developer email API.",
    hq: "San Francisco, CA",
    h1bVerified: false,
    h1bApprovalsRecent: 0,
    founderName: "Zeno Rocha",
    founderRole: "CEO & Co-Founder",
  };
  return {
    id: "ashby:resend:r-intern",
    title: "Product Manager Intern",
    department: "Product",
    roleFunction: "Product & Design",
    salaryRange: "$35/hr",
    location: "San Francisco, CA",
    workMode: "Hybrid",
    applyUrl: "https://jobs.ashbyhq.com/resend/r-intern",
    sourceName: "Ashby ATS",
    sourceBoardUrl: "https://jobs.ashbyhq.com/resend",
    postedAt: new Date().toISOString(),
    hoursAgo: 2,
    isFresh24h: true,
    experienceLevel: "intern",
    isInternship: true,
    isEntryLevel: true,
    optFriendly: true,
    startup,
    decisionMaker: {
      targetRole: "CEO & Co-Founder",
      nameHint: "Zeno Rocha",
      linkedinSearchUrl: "https://www.linkedin.com/search/results/people/",
      emailPattern: "first@resend.com",
      outreachAngle: "Seed scaling",
    },
    ...overrides,
  };
}

describe("API Route Handler Contracts", () => {
  const originalFetch = globalThis.fetch;
  const savedEnv: Record<string, string | undefined> = {};

  const envKeys = [
    "GEMINI_API_KEY",
    "DODO_PAYMENTS_API_KEY",
    "DODO_PRODUCT_PRO_ID",
    "DODO_PRODUCT_SPRINT_ID",
    "NEXT_PUBLIC_APP_URL",
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ];

  beforeEach(() => {
    for (const key of envKeys) {
      savedEnv[key] = process.env[key];
    }
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    globalThis.fetch = createAtsMockFetch();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it("GET /api/jobs preserves schema, cache headers, and supports level & opt filters", async () => {
    const refreshRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?refresh=1")
    );
    assert.equal(refreshRes.status, 200);
    assert.equal(refreshRes.headers.get("Cache-Control"), "no-store");

    const allData = (await refreshRes.json()) as {
      jobs: JobOpportunity[];
      totalMatched: number;
      hasMore: boolean;
      functionCounts: Record<string, number>;
      stats: {
        totalLiveJobs: number;
        startupsTracked: number;
        fresh24hCount: number;
        h1bCount: number;
        entryLevelCount: number;
        internCount: number;
        newGradCount: number;
        optFriendlyCount: number;
      };
      syncedAt: string;
    };

    assert.equal(allData.jobs.length, 5);
    assert.equal(allData.totalMatched, 5);
    assert.equal(allData.hasMore, false);
    assert.ok(allData.syncedAt);
    assert.equal(typeof allData.stats.totalLiveJobs, "number");
    assert.equal(typeof allData.stats.startupsTracked, "number");
    assert.equal(allData.stats.internCount, 2);
    assert.equal(allData.stats.newGradCount, 1);
    assert.equal(allData.stats.entryLevelCount, 4);
    assert.equal(allData.stats.optFriendlyCount, 4);

    // Ensure Software Engineer and London UK were strictly filtered out
    assert.equal(
      allData.jobs.some((j) => j.title === "Software Engineer" || j.location.includes("London")),
      false
    );

    // Cached CDN header check when refresh is omitted
    const internRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?level=intern")
    );
    assert.equal(internRes.status, 200);
    assert.equal(
      internRes.headers.get("Cache-Control"),
      "public, s-maxage=300, stale-while-revalidate=600"
    );
    const internData = (await internRes.json()) as { jobs: JobOpportunity[] };
    assert.equal(internData.jobs.length, 2);
    assert.ok(internData.jobs.every((j) => j.isInternship));

    // new-grad filter
    const newGradRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?level=new-grad")
    );
    const newGradData = (await newGradRes.json()) as { jobs: JobOpportunity[] };
    assert.equal(newGradData.jobs.length, 1);
    assert.equal(newGradData.jobs[0]?.title, "Associate Product Manager");

    // entry filter
    const entryRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?level=entry")
    );
    const entryData = (await entryRes.json()) as { jobs: JobOpportunity[] };
    assert.equal(entryData.jobs.length, 4);

    // opt=1 excludes citizenship-locked role, while keeping H-1B + intern OPT-friendly roles
    const optRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?opt=1")
    );
    const optData = (await optRes.json()) as { jobs: JobOpportunity[] };
    assert.equal(optData.jobs.length, 4);
    assert.equal(
      optData.jobs.some((j) => j.title === "Operations Coordinator"),
      false
    );

    // h1b=1 strictly filters to startup.h1bVerified
    const h1bRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?h1b=1")
    );
    const h1bData = (await h1bRes.json()) as { jobs: JobOpportunity[] };
    assert.ok(h1bData.jobs.every((j) => j.startup.h1bVerified));

    // Backwards-compatible query params: fn, stage, q, and pagination
    const fnRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?fn=Product+%26+Design&q=intern")
    );
    const fnData = (await fnRes.json()) as { jobs: JobOpportunity[] };
    assert.equal(fnData.jobs.length, 1);
    assert.equal(fnData.jobs[0]?.title, "Product Manager Intern");

    const stageRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?stage=Seed")
    );
    const stageData = (await stageRes.json()) as { jobs: JobOpportunity[] };
    assert.ok(stageData.jobs.every((j) => j.startup.stage === "Seed"));

    // Non-numeric limit/offset must fall back safely (never NaN slice returning 0 jobs)
    const nanParamsRes = await getJobs(
      new NextRequest("http://localhost:3000/api/jobs?limit=abc&offset=abc")
    );
    assert.equal(nanParamsRes.status, 200);
    const nanParamsData = (await nanParamsRes.json()) as {
      jobs: JobOpportunity[];
      totalMatched: number;
    };
    assert.equal(nanParamsData.totalMatched, 5);
    assert.equal(nanParamsData.jobs.length, 5);
  });

  it("GET /api/jobs enforces 45-day freshness cutoff (MAX_ROLE_AGE_HOURS)", async () => {
    const recentIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const staleIso = new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString();

    globalThis.fetch = async (input: string | URL | Request): Promise<Response> => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("api.ashbyhq.com/posting-api/job-board/resend")) {
        return makeJsonResponse({
          jobs: [
            {
              id: "r-fresh",
              title: "Growth Associate",
              department: "Marketing",
              location: "San Francisco, CA",
              publishedAt: recentIso,
              descriptionPlain: "Fresh role.",
              jobUrl: "https://jobs.ashbyhq.com/resend/r-fresh",
            },
            {
              id: "r-stale",
              title: "Stale Account Executive",
              department: "Sales",
              location: "San Francisco, CA",
              publishedAt: staleIso,
              descriptionPlain: "Posted 50 days ago.",
              jobUrl: "https://jobs.ashbyhq.com/resend/r-stale",
            },
          ],
        });
      }
      return makeJsonResponse({ error: "Not found" }, 404);
    };

    const res = await getJobs(new NextRequest("http://localhost:3000/api/jobs?refresh=1"));
    assert.equal(res.status, 200);
    const data = (await res.json()) as { jobs: JobOpportunity[] };
    assert.equal(data.jobs.length, 1);
    assert.equal(data.jobs[0]?.title, "Growth Associate");
    assert.equal(
      data.jobs.some((j) => j.title === "Stale Account Executive"),
      false
    );
  });

  it("POST /api/match validates input and returns candidateTrack + ranked matches", async () => {
    const badRes = await postMatch(
      new NextRequest("http://localhost:3000/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileText: "   " }),
      })
    );
    assert.equal(badRes.status, 400);

    const malformedRes = await postMatch(
      new NextRequest("http://localhost:3000/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      })
    );
    assert.equal(malformedRes.status, 400);

    // Ensure cache is populated first
    await getJobs(new NextRequest("http://localhost:3000/api/jobs?refresh=1"));

    const matchRes = await postMatch(
      new NextRequest("http://localhost:3000/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileText:
            "College student looking for Summer Product Manager internship. F-1 CPT eligible.",
        }),
      })
    );
    assert.equal(matchRes.status, 200);
    const data = (await matchRes.json()) as {
      detectedFunction: string;
      detectedSkills: string[];
      candidateYears: number | null;
      candidateTrack: string;
      totalEvaluated: number;
      matches: Array<JobOpportunity & { matchScore: number; matchReason: string }>;
    };
    assert.equal(data.candidateTrack, "student-intern");
    assert.ok(data.totalEvaluated >= 5);
    assert.ok(data.matches.length >= 1);
    assert.equal(data.matches[0]?.title, "Product Manager Intern");
  });

  it("POST /api/pitch works without GEMINI_API_KEY and falls back cleanly when Gemini throws", async () => {
    const missingCtxRes = await postPitch(
      new NextRequest("http://localhost:3000/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateBackground: "hello" }),
      })
    );
    assert.equal(missingCtxRes.status, 400);

    const malformedPitchRes = await postPitch(
      new NextRequest("http://localhost:3000/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      })
    );
    assert.equal(malformedPitchRes.status, 400);

    const job = makeSampleJob();

    // 1. Without GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY;
    const noKeyRes = await postPitch(
      new NextRequest("http://localhost:3000/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job,
          candidateBackground: "Junior at Stanford building campus developer clubs",
          candidateName: "Maya",
          channel: "email",
          templateId: "student",
        }),
      })
    );
    assert.equal(noKeyRes.status, 200);
    const noKeyData = (await noKeyRes.json()) as {
      subject?: string;
      body: string;
      source: string;
      templateId?: string;
      templateLabel?: string;
    };
    assert.equal(noKeyData.source, "template");
    assert.equal(noKeyData.templateId, "student");
    assert.ok(noKeyData.templateLabel);
    assert.ok(noKeyData.subject && noKeyData.subject.length > 0);
    assert.ok(noKeyData.body.length > 20);

    // 2. With GEMINI_API_KEY set and Gemini fetch throwing (must NOT throw Body already used 500)
    process.env.GEMINI_API_KEY = "fake-gemini-key-for-fallback-test";
    globalThis.fetch = async (input: string | URL | Request): Promise<Response> => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("generativelanguage.googleapis.com")) {
        throw new Error("Simulated Gemini API failure");
      }
      return makeJsonResponse({ error: "unexpected" }, 500);
    };

    const fallbackRes = await postPitch(
      new NextRequest("http://localhost:3000/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job,
          candidateBackground: "MS graduate on F-1 OPT",
          candidateName: "Rohan",
          channel: "linkedin",
          templateId: "opt-h1b",
        }),
      })
    );
    assert.equal(fallbackRes.status, 200);
    const fallbackData = (await fallbackRes.json()) as {
      body: string;
      source: string;
      templateId?: string;
    };
    assert.equal(fallbackData.source, "template");
    assert.equal(fallbackData.templateId, "opt-h1b");
    assert.ok(fallbackData.body.length > 20);
  });

  it("GET/POST/DELETE /api/alerts works in local fallback mode and validates email", async () => {
    await getJobs(new NextRequest("http://localhost:3000/api/jobs?refresh=1"));

    const invalidRes = await postAlert(
      new NextRequest("http://localhost:3000/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "not-an-email" }),
      })
    );
    assert.equal(invalidRes.status, 400);

    const createRes = await postAlert(
      new NextRequest("http://localhost:3000/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "student@university.edu",
          channel: "email",
          stages: ["Seed", "Series B"],
          sectors: [],
          workModes: [],
          roleKeywords: "Product",
          h1bOnly: false,
        }),
      })
    );
    assert.equal(createRes.status, 200);
    const created = (await createRes.json()) as {
      watcher: { id: string; email: string; matchedLiveCount: number };
      storage: string;
    };
    assert.equal(created.storage, "local");
    assert.equal(created.watcher.email, "student@university.edu");
    assert.ok(created.watcher.matchedLiveCount >= 1);

    const listRes = await getAlerts();
    assert.equal(listRes.status, 200);
    const listed = (await listRes.json()) as {
      watchers: Array<{ id: string }>;
      storage: string;
    };
    assert.equal(listed.storage, "local");
    assert.ok(listed.watchers.some((w) => w.id === created.watcher.id));

    const delRes = await deleteAlert(
      new NextRequest(`http://localhost:3000/api/alerts?id=${created.watcher.id}`, {
        method: "DELETE",
      })
    );
    assert.equal(delRes.status, 200);
    const delData = (await delRes.json()) as { ok: boolean };
    assert.equal(delData.ok, true);
  });

  it("POST /api/checkout validates config and forwards email + plan to Dodo Payments", async () => {
    delete process.env.DODO_PAYMENTS_API_KEY;
    delete process.env.DODO_PRODUCT_PRO_ID;
    delete process.env.DODO_PRODUCT_SPRINT_ID;

    const unconfiguredRes = await postCheckout(
      new NextRequest("http://localhost:3000/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      })
    );
    assert.equal(unconfiguredRes.status, 500);

    process.env.DODO_PAYMENTS_API_KEY = "dodo_test_secret";
    process.env.DODO_PRODUCT_PRO_ID = "prod_pro_test";
    process.env.DODO_PRODUCT_SPRINT_ID = "prod_sprint_test";

    const captured = {
      payload: null as Record<string, unknown> | null,
      url: "",
    };
    globalThis.fetch = async (
      input: string | URL | Request,
      init?: RequestInit
    ): Promise<Response> => {
      captured.url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (init?.body) {
        captured.payload = JSON.parse(String(init.body)) as Record<string, unknown>;
      }
      return makeJsonResponse({
        checkout_url: "https://test.dodopayments.com/session/chk_123",
        session_id: "chk_123",
      });
    };

    const okRes = await postCheckout(
      new NextRequest("http://localhost:3000/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ plan: "sprint", email: "founder@example.com" }),
      })
    );
    assert.equal(okRes.status, 200);
    const okData = (await okRes.json()) as { checkoutUrl: string; sessionId: string };
    assert.equal(okData.checkoutUrl, "https://test.dodopayments.com/session/chk_123");
    assert.equal(okData.sessionId, "chk_123");
    assert.equal(captured.url, "https://test.dodopayments.com/checkouts");
    assert.deepEqual(captured.payload?.customer, { email: "founder@example.com" });
    assert.deepEqual(captured.payload?.metadata, {
      plan: "sprint",
      source: "trysente.com",
    });
  });
});
