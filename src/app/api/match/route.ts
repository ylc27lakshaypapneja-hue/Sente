import { NextRequest, NextResponse } from "next/server";
import { getAllLiveJobs } from "@/lib/ats";
import { matchJobsToProfile } from "@/lib/matcher";

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const profileText = String(body?.profileText || "").trim();
    const linkedinUrl = String(body?.linkedinUrl || "").trim();
    const combinedRaw = `${profileText} ${linkedinUrl}`.trim();

    if (!combinedRaw) {
      return NextResponse.json(
        { error: "Please paste your resume, career summary, or LinkedIn URL." },
        { status: 400 }
      );
    }

    const { jobs } = await getAllLiveJobs(false);
    const result = matchJobsToProfile(jobs, { profileText, linkedinUrl });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Error in /api/match:", err);
    return NextResponse.json({ error: "Failed to match profile" }, { status: 500 });
  }
}
