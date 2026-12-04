import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAllLiveJobs } from "@/lib/ats";
import { AlertWatcher, FundingStage, WorkMode } from "@/lib/types";

// Local in-memory fallback when Supabase isn't configured yet
const localWatchers: AlertWatcher[] = [];

function countMatches(
  jobs: Awaited<ReturnType<typeof getAllLiveJobs>>["jobs"],
  watcher: Omit<AlertWatcher, "id" | "createdAt">
) {
  const kw = watcher.roleKeywords.trim().toLowerCase();
  return jobs.filter((j) => {
    if (watcher.stages.length > 0 && !watcher.stages.includes(j.startup.stage)) return false;
    if (watcher.sectors.length > 0 && !watcher.sectors.includes(j.startup.sector)) return false;
    if (watcher.workModes.length > 0 && !watcher.workModes.includes(j.workMode)) return false;
    if (watcher.h1bOnly && !j.startup.h1bVerified) return false;
    if (kw) {
      const text = `${j.title} ${j.department} ${j.startup.name}`.toLowerCase();
      if (!text.includes(kw)) return false;
    }
    return true;
  }).length;
}

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("alert_watchers")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(20);

    if (!error && data) {
      const mapped: AlertWatcher[] = data.map((row) => ({
        id: row.id,
        email: row.email,
        channel: row.channel,
        webhookOrHandle: row.webhook_or_handle ?? undefined,
        stages: row.stages ?? [],
        sectors: row.sectors ?? [],
        workModes: row.work_modes ?? [],
        roleKeywords: row.role_keywords ?? "",
        h1bOnly: Boolean(row.h1b_only),
        cadenceMinutes: row.cadence_minutes ?? 30,
        createdAt: row.created_at,
      }));
      return NextResponse.json({ watchers: mapped, storage: "supabase" });
    }
  }

  return NextResponse.json({ watchers: localWatchers, storage: "local" });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
    }

    const stages: FundingStage[] = Array.isArray(body.stages) ? body.stages : [];
    const sectors: string[] = Array.isArray(body.sectors) ? body.sectors : [];
    const workModes: WorkMode[] = Array.isArray(body.workModes) ? body.workModes : [];
    const roleKeywords = String(body.roleKeywords || "");
    const h1bOnly = Boolean(body.h1bOnly);
    const channel = body.channel === "slack" || body.channel === "whatsapp" ? body.channel : "email";
    const webhookOrHandle = body.webhookOrHandle ? String(body.webhookOrHandle) : undefined;

    const { jobs } = await getAllLiveJobs(false);
    const matchedLiveCount = countMatches(jobs, {
      email,
      channel,
      webhookOrHandle,
      stages,
      sectors,
      workModes,
      roleKeywords,
      h1bOnly,
      cadenceMinutes: 30,
    });

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data, error } = await supabase
        .from("alert_watchers")
        .insert({
          email,
          channel,
          webhook_or_handle: webhookOrHandle || null,
          stages,
          sectors,
          work_modes: workModes,
          role_keywords: roleKeywords,
          h1b_only: h1bOnly,
          cadence_minutes: 30,
        })
        .select("*")
        .single();

      if (!error && data) {
        return NextResponse.json({
          watcher: {
            id: data.id,
            email: data.email,
            channel: data.channel,
            webhookOrHandle: data.webhook_or_handle ?? undefined,
            stages: data.stages ?? [],
            sectors: data.sectors ?? [],
            workModes: data.work_modes ?? [],
            roleKeywords: data.role_keywords ?? "",
            h1bOnly: Boolean(data.h1b_only),
            cadenceMinutes: data.cadence_minutes ?? 30,
            createdAt: data.created_at,
            matchedLiveCount,
          },
          storage: "supabase",
        });
      }
    }

    const created: AlertWatcher = {
      id: `local-${Date.now()}`,
      email,
      channel,
      webhookOrHandle,
      stages,
      sectors,
      workModes,
      roleKeywords,
      h1bOnly,
      cadenceMinutes: 30,
      createdAt: new Date().toISOString(),
      matchedLiveCount,
    };
    localWatchers.unshift(created);

    return NextResponse.json({ watcher: created, storage: "local" });
  } catch (err) {
    console.error("Error in POST /api/alerts:", err);
    return NextResponse.json({ error: "Failed to create alert watcher" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (supabase && !id.startsWith("local-")) {
    await supabase.from("alert_watchers").delete().eq("id", id);
  } else {
    const idx = localWatchers.findIndex((w) => w.id === id);
    if (idx !== -1) localWatchers.splice(idx, 1);
  }

  return NextResponse.json({ ok: true });
}
