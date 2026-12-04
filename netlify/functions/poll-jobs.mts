/**
 * Runs 24/7 in Netlify's cloud every 30 minutes—completely independent of your laptop or Antigravity.
 * Polls all live ATS boards and dispatches matching 30-minute email alerts.
 */
export default async function handler() {
  const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://trysente.com";
  const cronSecret = process.env.CRON_SECRET || "";

  try {
    const res = await fetch(`${siteUrl}/api/cron/poll`, {
      method: "GET",
      headers: cronSecret ? { Authorization: `Bearer ${cronSecret}` } : {},
    });
    const text = await res.text();
    console.log("Scheduled Sente poll:", res.status, text.slice(0, 200));
  } catch (err) {
    console.error("Scheduled Sente poll error:", err);
  }
}

export const config = {
  schedule: "*/30 * * * *",
};
