import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "stripe-signature, content-type" };

async function verifyStripeSignature(payload: string, signature: string, secret: string): Promise<boolean> {
  const parts = signature.split(",").reduce((map, item) => {
    const separator = item.indexOf("=");
    if (separator > 0) map.set(item.slice(0, separator), item.slice(separator + 1));
    return map;
  }, new Map<string, string>());
  const timestamp = parts.get("t");
  const signatures = signature.split(",").filter((item) => item.startsWith("v1=")).map((item) => item.slice(3));
  if (!timestamp || signatures.length === 0) return false;
  // Old events are refused so a captured webhook cannot be replayed later.
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${payload}`));
  const expectedHex = Array.from(new Uint8Array(expected)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some((candidate) => candidate.length === expectedHex.length && candidate.toLowerCase() === expectedHex);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return new Response("Stripe webhook not configured", { status: 503 });

  const payload = await req.text();
  const signature = req.headers.get("stripe-signature") ?? "";
  if (!await verifyStripeSignature(payload, signature, secret)) {
    return new Response("Invalid signature", { status: 400 });
  }

  const event = JSON.parse(payload);
  if (event.type !== "checkout.session.completed") {
    return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
  }

  const session = event.data?.object;
  const orderId = session?.metadata?.order_id;
  if (!orderId) return new Response("Missing order metadata", { status: 400 });
  // Delayed payment methods complete the session before the money arrives: wait for "paid".
  if (session.payment_status !== "paid") {
    return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: order } = await admin.from("orders").select("id, total_amount, status").eq("id", orderId).maybeSingle();
  if (!order) return new Response("Order not found", { status: 400 });
  // The amount Stripe collected must be the order total (US cents).
  if (session.amount_total !== Math.max(1, Math.round(Number(order.total_amount) * 100))) {
    console.error("stripe_amount_mismatch", orderId);
    return new Response("Amount mismatch", { status: 400 });
  }
  // A paid order that was cancelled meanwhile stays cancelled (the admin refunds it) but is marked paid.
  const { error } = await admin
    .from("orders")
    .update({ payment_status: "paid", ...(order.status === "pending" ? { status: "confirmed" } : {}) })
    .eq("id", orderId);
  if (error) {
    console.error("stripe_webhook_update_failed", error.message);
    return new Response("Update failed", { status: 500 });
  }

  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
