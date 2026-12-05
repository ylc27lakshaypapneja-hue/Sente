import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { getAllLiveJobs } from "@/lib/ats";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * Invoked every 30 minutes via Vercel Cron (vercel.json).
 * Polls live ATS endpoints, detects brand-new roles (<1h), and emails matching watchers via Resend.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { jobs, syncedAt } = await getAllLiveJobs(true);
  const brandNewJobs = jobs.filter((j) => j.hoursAgo <= 1);

  const supabase = getSupabaseAdmin();
  const resendKey = process.env.RESEND_API_KEY;
  let alertsDispatched = 0;

  if (supabase && resendKey && brandNewJobs.length > 0) {
    const resend = new Resend(resendKey);
    const { data: watchers } = await supabase
      .from("alert_watchers")
      .select("*")
      .eq("is_active", true);

    for (const watcher of watchers || []) {
      const kw = String(watcher.role_keywords || "").trim().toLowerCase();
      const matched = brandNewJobs.filter((j) => {
        if (watcher.stages?.length && !watcher.stages.includes(j.startup.stage)) return false;
        if (watcher.sectors?.length && !watcher.sectors.includes(j.startup.sector)) return false;
        if (watcher.work_modes?.length && !watcher.work_modes.includes(j.workMode)) return false;
        if (watcher.h1b_only && !j.startup.h1bVerified) return false;
        if (kw && !`${j.title} ${j.department} ${j.startup.name}`.toLowerCase().includes(kw)) {
          return false;
        }
        return true;
      });

      if (matched.length === 0) continue;

      // Dispatch to Slack Incoming Webhook if configured
      if (
        watcher.channel === "slack" &&
        typeof watcher.webhook_or_handle === "string" &&
        watcher.webhook_or_handle.startsWith("https://hooks.slack.com/")
      ) {
        const lines = matched
          .slice(0, 5)
          .map(
            (j) =>
              `• *${j.startup.name}* (${j.startup.fundingAmount}) — <${j.applyUrl}|${j.title}>${
                j.salaryRange ? ` \`${j.salaryRange}\`` : ""
              } (${j.location})`
          )
          .join("\n");

        try {
          await fetch(watcher.webhook_or_handle, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: `⚡ *Sente First-Mover Alert* — ${matched.length} fresh non-engineering role${
                matched.length > 1 ? "s" : ""
              } just went live:\n${lines}\n\n<https://trysente.com/radar|Open Direct Pitch Kit →>`,
            }),
          });
          alertsDispatched++;
        } catch (slackErr) {
          console.error("Slack webhook dispatch error:", slackErr);
        }
        continue;
      }

      const listHtml = matched
        .slice(0, 5)
        .map(
          (j) =>
            `<li style="margin-bottom:12px;"><strong>${j.startup.name}</strong> (${j.startup.fundingAmount}) — <a href="${j.applyUrl}">${j.title}</a>${
              j.salaryRange ? ` <strong>(${j.salaryRange})</strong>` : ""
            } (${j.location})<br/><span style="color:#666;font-size:13px;">Target: ${j.decisionMaker.targetRole} (${j.decisionMaker.emailPattern})</span></li>`
        )
        .join("");

      await resend.emails.send({
        from: process.env.ALERT_FROM_EMAIL || "Sente <alerts@mail.trysente.com>",
        to: watcher.email,
        subject: `⚡ ${matched.length} fresh startup role${matched.length > 1 ? "s" : ""} just went live (<30 min)`,
        html: `<div style="font-family:sans-serif;max-width:560px;"><h2>First-Mover Alert from Sente</h2><p>These freshly funded US startups just published matching roles across 200+ job portals before hitting LinkedIn:</p><ul>${listHtml}</ul><p><a href="https://trysente.com/radar">Open your Direct Pitch Kit →</a></p></div>`,
      });
      alertsDispatched++;
    }
  }

  return NextResponse.json({
    ok: true,
    syncedAt,
    totalJobsPolled: jobs.length,
    brandNewUnder1h: brandNewJobs.length,
    alertsDispatched,
  });
}
