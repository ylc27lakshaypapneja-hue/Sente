import { NextRequest, NextResponse } from "next/server";
import { getAllLiveJobs } from "@/lib/ats";
import { FUNDED_STARTUPS } from "@/lib/startups";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const refresh = searchParams.get("refresh") === "1";
    const stage = searchParams.get("stage") || "all";
    const sector = searchParams.get("sector") || "all";
    const workMode = searchParams.get("workMode") || "all";
    const fn = searchParams.get("fn") || "all";
    const level = searchParams.get("level") || "all";
    const h1bOnly = searchParams.get("h1b") === "1";
    const optOnly = searchParams.get("opt") === "1";
    const freshOnly = searchParams.get("fresh") === "1";
    const query = (searchParams.get("q") || "").trim().toLowerCase();
    const rawLimit = Number(searchParams.get("limit") || 60);
    const rawOffset = Number(searchParams.get("offset") || 0);
    const limit = Math.min(200, Math.max(20, Number.isFinite(rawLimit) ? rawLimit : 60));
    const offset = Math.max(0, Number.isFinite(rawOffset) ? rawOffset : 0);

    const { jobs, syncedAt } = await getAllLiveJobs(refresh);

    const filtered = jobs.filter((job) => {
      if (stage !== "all" && job.startup.stage !== stage) return false;
      if (sector !== "all" && job.startup.sector !== sector) return false;
      if (workMode !== "all" && job.workMode !== workMode) return false;
      if (fn !== "all" && job.roleFunction !== fn) return false;
      if (level === "entry" && !job.isEntryLevel) return false;
      if (level === "intern" && !job.isInternship) return false;
      if (level === "new-grad" && !job.isNewGrad) return false;
      if (h1bOnly && !job.startup.h1bVerified) return false;
      if (optOnly && (!job.optFriendly || job.requiresUsCitizenship)) return false;
      if (freshOnly && !job.isFresh24h) return false;
      if (query) {
        const haystack =
          `${job.title} ${job.department} ${job.location} ${job.startup.name} ${job.startup.sector} ${job.startup.fundingAmount}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const fresh24hCount = jobs.filter((j) => j.isFresh24h).length;
    const h1bCount = jobs.filter((j) => j.startup.h1bVerified).length;
    const entryLevelCount = jobs.filter((j) => Boolean(j.isEntryLevel)).length;
    const internCount = jobs.filter((j) => Boolean(j.isInternship)).length;
    const newGradCount = jobs.filter((j) => Boolean(j.isNewGrad)).length;
    const optFriendlyCount = jobs.filter(
      (j) => Boolean(j.optFriendly) && !j.requiresUsCitizenship
    ).length;

    const functionCounts: Record<string, number> = {};
    for (const j of jobs) {
      functionCounts[j.roleFunction] = (functionCounts[j.roleFunction] || 0) + 1;
    }

    const response = NextResponse.json({
      jobs: filtered.slice(offset, offset + limit),
      totalMatched: filtered.length,
      hasMore: offset + limit < filtered.length,
      functionCounts,
      stats: {
        totalLiveJobs: jobs.length,
        startupsTracked: FUNDED_STARTUPS.length,
        fresh24hCount,
        h1bCount,
        entryLevelCount,
        internCount,
        newGradCount,
        optFriendlyCount,
      },
      syncedAt,
    });

    // Serve from Netlify Edge CDN for 5 minutes, keyed by ALL filter query params
    // so changing fn/q/stage/sector/workMode/h1b/fresh/offset always returns exact filtered results.
    response.headers.set(
      "Netlify-Vary",
      "query=fn|q|stage|sector|workMode|h1b|opt|level|fresh|limit|offset|refresh"
    );
    if (!refresh) {
      response.headers.set(
        "Cache-Control",
        "public, s-maxage=300, stale-while-revalidate=600"
      );
    } else {
      response.headers.set("Cache-Control", "no-store");
    }

    return response;
  } catch (err) {
    console.error("Error in /api/jobs:", err);
    return NextResponse.json(
      { error: "Failed to fetch live ATS roles" },
      { status: 500 }
    );
  }
}
