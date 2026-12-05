import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";

function getOtpSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "sente-otp-fallback-secret"
  );
}

export function signChallenge(email: string, code: string, expiresAt: number): string {
  const payload = `${email.toLowerCase()}|${code}|${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", getOtpSecret())
    .update(payload)
    .digest("hex");
  return Buffer.from(`${expiresAt}.${sig}`).toString("base64url");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      return NextResponse.json(
        { error: "Email service is not configured yet. Use Password tab for now." },
        { status: 500 }
      );
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    const challengeToken = signChallenge(email, code, expiresAt);

    const resend = new Resend(resendKey);
    const preferredFrom =
      process.env.OTP_FROM_EMAIL?.trim() || "Sente <login@mail.trysente.com>";
    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:460px;margin:0 auto;padding:24px;color:#09090b;">
        <div style="font-size:18px;font-weight:600;margin-bottom:12px;">先 Sente</div>
        <h2 style="font-size:20px;font-weight:600;margin:0 0 8px;">Your 6-digit sign-in code</h2>
        <p style="font-size:14px;color:#52525b;margin:0 0 20px;">Enter this code on <strong>trysente.com</strong> to sign in instantly on your current device:</p>
        <div style="background:#f4f4f5;border:1px solid #e4e4e7;border-radius:12px;padding:18px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#09090b;">
          ${code}
        </div>
        <p style="font-size:12px;color:#71717a;margin-top:20px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `;

    const idempotencyKey = `sente-otp/${email}/${Math.floor(Date.now() / 15000)}`;
    let sendRes = await resend.emails.send(
      {
        from: preferredFrom,
        to: email,
        subject: `${code} is your Sente sign-in code`,
        html,
      },
      { idempotencyKey }
    );

    // If custom sending domain isn't verified in DNS yet, gracefully fall back to Resend's test sender
    if (sendRes.error && /not verified|domain/i.test(sendRes.error.message || "")) {
      sendRes = await resend.emails.send({
        from: "Sente <onboarding@resend.dev>",
        to: email,
        subject: `${code} is your Sente sign-in code`,
        html,
      });
    }

    if (sendRes.error) {
      console.error("Resend OTP error:", sendRes.error);
      return NextResponse.json(
        {
          error:
            sendRes.error.message ||
            "Could not send code right now. Verify mail.trysente.com DNS or use Password sign-in.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      challengeToken,
      emailId: sendRes.data?.id,
    });
  } catch (err) {
    console.error("Error in /api/auth/otp/send:", err);
    return NextResponse.json({ error: "Failed to send verification code." }, { status: 500 });
  }
}
