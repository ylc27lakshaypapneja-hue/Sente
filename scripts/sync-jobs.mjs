import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

// Load .env.local when running locally
if (fs.existsSync(".env.local")) {
  for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sente-sync-"));
try {
  const tscBin = path.resolve("node_modules/.bin/tsc");
  execFileSync(
    tscBin,
    [
      "--module",
      "commonjs",
      "--moduleResolution",
      "node",
      "--target",
      "ES2022",
      "--esModuleInterop",
      "--skipLibCheck",
      "--outDir",
      tmpDir,
      "src/lib/ats.ts",
    ],
    { stdio: "inherit" }
  );

  const atsMod = require(path.join(tmpDir, "ats.js"));
  console.log("Scraping all 48 live US startup ATS boards...");
  const { jobs, syncedAt } = await atsMod.scrapeAllLiveJobsFresh();
  console.log(`Scraped ${jobs.length} verified non-engineering US roles at ${syncedAt}`);

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // Ensure radar-cache bucket exists
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b) => b.name === "radar-cache")) {
    await supabase.storage.createBucket("radar-cache", { public: true });
  }

  const payload = JSON.stringify({ jobs, syncedAt });
  const { error } = await supabase.storage
    .from("radar-cache")
    .upload("live-jobs.json", Buffer.from(payload, "utf8"), {
      upsert: true,
      contentType: "application/json",
      cacheControl: "120",
    });

  if (error) {
    console.error("Failed uploading live-jobs.json to Supabase Storage:", error);
    process.exit(1);
  }

  console.log(
    `Uploaded live-jobs.json (${(payload.length / 1024).toFixed(1)} KB, ${jobs.length} roles) to Supabase radar-cache.`
  );

  // Optionally ping /api/cron/poll to trigger 30-minute Email/Slack alert watchers
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://trysente.com").replace(/\/+$/, "");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && process.env.SYNC_TRIGGER_ALERTS === "1") {
    const res = await fetch(`${appUrl}/api/cron/poll?secret=${encodeURIComponent(cronSecret)}`, {
      method: "POST",
    });
    console.log(`Triggered ${appUrl}/api/cron/poll -> HTTP ${res.status}`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
