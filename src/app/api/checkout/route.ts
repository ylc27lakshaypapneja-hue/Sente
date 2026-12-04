import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const plan = body?.plan === "sprint" ? "sprint" : "pro";
    const customerEmail = body?.email ? String(body.email).trim() : undefined;

    const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
    const productId =
      plan === "sprint"
        ? process.env.DODO_PRODUCT_SPRINT_ID?.trim()
        : process.env.DODO_PRODUCT_PRO_ID?.trim();

    if (!apiKey || !productId) {
      return NextResponse.json(
        { error: "Checkout is not configured yet." },
        { status: 500 }
      );
    }

    const isTest = apiKey.startsWith("dodo_test_");
    const baseUrl = isTest
      ? "https://test.dodopayments.com"
      : "https://live.dodopayments.com";

    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://trysente.com";

    const payload: Record<string, unknown> = {
      product_cart: [{ product_id: productId, quantity: 1 }],
      return_url: `${origin}/radar?upgraded=1&plan=${plan}`,
      metadata: {
        plan,
        source: "trysente.com",
      },
    };

    if (customerEmail) {
      payload.customer = { email: customerEmail };
    }

    const res = await fetch(`${baseUrl}/checkouts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok || !data.checkout_url) {
      console.error("Dodo checkout error:", res.status, data);
      return NextResponse.json(
        { error: data?.message || "Could not create checkout session" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      checkoutUrl: data.checkout_url,
      sessionId: data.session_id,
    });
  } catch (err) {
    console.error("Checkout API error:", err);
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}
