import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * Dodo Payments Webhook handler (set webhook URL to https://trysente.com/api/webhooks/dodo).
 * Automatically upgrades a customer's Supabase profile plan to "pro" or "sprint" upon payment.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const eventType = String(body?.type || body?.event_type || "").toLowerCase();
    const data = body?.data || body;

    const isSuccess =
      eventType.includes("payment.succeeded") ||
      eventType.includes("subscription.active") ||
      eventType.includes("subscription.renewed");

    if (!isSuccess) {
      return NextResponse.json({ ok: true, ignored: eventType });
    }

    const email = String(
      data?.customer?.email || data?.customer_email || ""
    )
      .trim()
      .toLowerCase();
    const planRaw = String(data?.metadata?.plan || "pro").toLowerCase();
    const plan = planRaw === "sprint" ? "sprint" : "pro";

    if (!email) {
      return NextResponse.json({ ok: true, note: "No customer email in webhook" });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: list } = await supabase.auth.admin.listUsers({ perPage: 1000 });
      const user = list?.users?.find((u) => u.email?.toLowerCase() === email);
      if (user) {
        await supabase.auth.admin.updateUserById(user.id, {
          user_metadata: {
            ...(user.user_metadata || {}),
            plan,
            upgraded_at: new Date().toISOString(),
          },
        });
      }
    }

    return NextResponse.json({ ok: true, email, plan });
  } catch (err) {
    console.error("Dodo webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
