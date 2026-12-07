import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BodySchema = z.object({
  order_id: z.string().uuid(),
  success_url: z.string().url(),
  cancel_url: z.string().url(),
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
      .select("id, order_number, total_amount, user_id, shipping_address")
      .eq("id", parsed.data.order_id)
      .eq("user_id", authData.user.id)
      .single();
    if (orderError || !order) return json({ success: false, error: "Order not found" }, 404);

    const shippingAddress = order.shipping_address as Record<string, unknown> | null;
    const country = String(shippingAddress?.country ?? "").toLowerCase();
    const currency = country.includes("united kingdom") || country === "gb" || country === "uk"
      ? "gbp"
      : country.includes("canada") || country === "ca"
        ? "cad"
        : "usd";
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
  } catch (error) {
    console.error("create_stripe_checkout_failed");
    return json({
      success: false,
      error: error instanceof Error ? error.message : "Stripe checkout failed",
    }, 500);
  }
});
