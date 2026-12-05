import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

function getOtpSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "sente-otp-fallback-secret"
  );
}

function verifyChallenge(
  email: string,
  code: string,
  challengeToken: string
): { valid: boolean; reason?: string } {
  try {
    const decoded = Buffer.from(challengeToken, "base64url").toString("utf8");
    const [expStr, sigHex] = decoded.split(".");
    const expiresAt = Number(expStr);
    if (!expiresAt || !sigHex || Date.now() > expiresAt) {
      return { valid: false, reason: "Code expired. Please request a new 6-digit code." };
    }

    const expectedHex = crypto
      .createHmac("sha256", getOtpSecret())
      .update(`${email.toLowerCase()}|${code}|${expiresAt}`)
      .digest("hex");

    const a = Buffer.from(sigHex, "hex");
    const b = Buffer.from(expectedHex, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: "Incorrect 6-digit code. Please check and try again." };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: "Invalid verification session. Please request a new code." };
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const code = String(body?.code || "").replace(/\s+/g, "").trim();
    const challengeToken = String(body?.challengeToken || "").trim();

    if (!email || !code || !challengeToken) {
      return NextResponse.json({ error: "Missing email or 6-digit code." }, { status: 400 });
    }

    const check = verifyChallenge(email, code, challengeToken);
    if (!check.valid) {
      return NextResponse.json({ error: check.reason }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: "Auth service not configured." }, { status: 500 });
    }

    // Generate a one-time Supabase session token_hash so the browser signs in immediately in-place
    const { data, error } = await supabase.auth.admin.generateLink({
      type: "magiclink",
      email,
    });

    if (error || !data?.properties?.hashed_token) {
      console.error("Supabase generateLink error:", error);
      return NextResponse.json(
        { error: error?.message || "Could not establish session." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      tokenHash: data.properties.hashed_token,
    });
  } catch (err) {
    console.error("Error in /api/auth/otp/verify:", err);
    return NextResponse.json({ error: "Verification failed." }, { status: 500 });
  }
}
