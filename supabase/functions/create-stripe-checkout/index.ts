import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// After paying, Stripe sends the shopper to these URLs: only our own site, never a link an attacker chose.
const ALLOWED_ORIGINS = ["https://desivae.com", "https://www.desivae.com", "http://localhost:8080"];
const ownUrl = z.string().url().refine((value) => ALLOWED_ORIGINS.includes(new URL(value).origin));

const BodySchema = z.object({
  order_id: z.string().uuid(),
  success_url: ownUrl,
  cancel_url: ownUrl,
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeSecretKey) {
      return json({ success: false, error: "Stripe is not configured. Add STRIPE_SECRET_KEY." }, 503);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ success: false, error: "Unauthorized" }, 401);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ success: false, error: "Unauthorized" }, 401);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ success: false, error: "Invalid Stripe checkout request" }, 400);

    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, order_number, total_amount, user_id, status, payment_status")
      .eq("id", parsed.data.order_id)
      .eq("user_id", authData.user.id)
      .single();
    if (orderError || !order) return json({ success: false, error: "Order not found" }, 404);
    // Never reopen payment for an order that is paid, cash-on-delivery or cancelled.
    if (order.status !== "pending" || !["pending", "pending_stripe"].includes(order.payment_status ?? "pending")) {
      return json({ success: false, error: "This order cannot be paid online" }, 409);
    }

    // USA store: order totals are US dollars, so every order is charged in USD
    // (UK/Canada/Australia cards pay in USD; their bank converts).
    const currency = "usd";
    const amount = Math.max(1, Math.round(Number(order.total_amount) * 100));
    const params = new URLSearchParams({
      mode: "payment",
      success_url: parsed.data.success_url,
      cancel_url: parsed.data.cancel_url,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": currency,
      "line_items[0][price_data][unit_amount]": String(amount),
      "line_items[0][price_data][product_data][name]": `desivae order ${order.order_number ?? order.id}`,
      "metadata[order_id]": order.id,
      "metadata[order_number]": order.order_number ?? order.id,
    });
    if (authData.user.email) params.set("customer_email", authData.user.email);

    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const session = await response.json();
    if (!response.ok || !session.url) {
      console.error("stripe_session_failed", session.error?.message ?? "unknown");
      return json({ success: false, error: "Unable to create Stripe checkout" }, 502);
    }

    await admin
      .from("orders")
      .update({ payment_status: "pending_stripe" })
      .eq("id", order.id);

    return json({ success: true, url: session.url, session_id: session.id });
  } catch {
    console.error("create_stripe_checkout_failed");
    return json({ success: false, error: "Stripe checkout failed" }, 500);
  }
});
