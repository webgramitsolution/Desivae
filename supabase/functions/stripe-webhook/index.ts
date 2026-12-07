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

  const orderId = event.data?.object?.metadata?.order_id;
  if (!orderId) return new Response("Missing order metadata", { status: 400 });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { error } = await admin
    .from("orders")
    .update({
      payment_status: "paid",
      status: "confirmed",
    })
    .eq("id", orderId);
  if (error) return new Response(error.message, { status: 500 });

  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
