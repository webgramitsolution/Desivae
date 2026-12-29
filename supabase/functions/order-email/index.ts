// Sends waiting rows of public.order_emails. Called every minute by the "migrate" service in deploy/backend.yml.
// It takes no input and only sends what the database queued, so a call from outside can do nothing extra.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { orderEmail } from "./template.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async () => {
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASS");
  if (!user || !pass) return json({ error: "E-mail is not configured" }, 503);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = Date.now();
  const { data: rows, error } = await admin
    .from("order_emails")
    .select("id, kind, attempts, orders(order_number, user_id, payment_status, subtotal, tax, shipping, discount_amount, total_amount, shipping_address, order_items(product_name, variation_details, quantity, total))")
    .is("sent_at", null)
    .lt("attempts", 5)
    .lte("next_try_at", new Date(now).toISOString())
    // old news is not sent, e.g. when the mailbox is set up days later
    .gt("created_at", new Date(now - 2 * 86_400_000).toISOString())
    .order("created_at")
    .limit(5);
  if (error) {
    console.error("order_email_queue_failed", error.message);
    return json({ error: "Queue unavailable" }, 500);
  }
  if (!rows?.length) return json({ sent: 0 });

  const mailer = nodemailer.createTransport({
    host: Deno.env.get("SMTP_HOST") || "smtp.hostinger.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 8_000,
  });

  let sent = 0;
  for (const row of rows) {
    // Claim the row first, so two runs at the same time never send it twice.
    const { data: claimed } = await admin
      .from("order_emails")
      .update({ attempts: row.attempts + 1, next_try_at: new Date(Date.now() + 5 * 60_000).toISOString() })
      .eq("id", row.id).eq("attempts", row.attempts).is("sent_at", null)
      .select("id");
    if (!claimed?.length) continue;
    try {
      // deno-lint-ignore no-explicit-any
      const order = row.orders as any;
      // the account's own address, not the profile row, which the customer can edit
      const { data: account } = await admin.auth.admin.getUserById(order.user_id);
      const customer = account?.user?.email;
      const forAdmin = row.kind.startsWith("admin_");
      if (!customer && !forAdmin) throw new Error("No account e-mail");
      // the store's notice goes to the mailbox that sends the e-mails; a reply to it goes to the customer
      await mailer.sendMail({
        from: { name: "Desivae", address: user },
        to: forAdmin ? user : customer,
        ...(forAdmin && customer ? { replyTo: customer } : {}),
        ...orderEmail(row.kind, order, customer),
      });
      await admin.from("order_emails").update({ sent_at: new Date().toISOString(), last_error: null }).eq("id", row.id);
      sent++;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Send failed";
      console.error("order_email_failed", row.id, message);
      await admin.from("order_emails").update({ last_error: message.slice(0, 300) }).eq("id", row.id);
    }
  }
  return json({ sent });
});
