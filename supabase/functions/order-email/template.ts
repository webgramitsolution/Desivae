export type EmailKind = "confirmed" | "cancelled" | "delivered" | "admin_confirmed" | "admin_cancelled";
export type EmailOrder = {
  order_number: string | null;
  payment_status: string | null;
  subtotal: number | null;
  tax: number | null;
  shipping: number | null;
  discount_amount: number | null;
  total_amount: number;
  shipping_address: { [k in "full_name" | "address" | "city" | "state" | "postal_code" | "country"]?: string | null } | null;
  order_items: { product_name: string | null; variation_details: string | null; quantity: number; total: number }[];
};

const COPY: Record<EmailKind, { subject: string; title: string; line: string }> = {
  confirmed: { subject: "Order confirmed", title: "Thank you for your order", line: "We have received your order and will start preparing it." },
  cancelled: { subject: "Order cancelled", title: "Your order is cancelled", line: "This order has been cancelled and will not be shipped." },
  delivered: { subject: "Order delivered", title: "Your order is complete", line: "Your order has been delivered. We hope you enjoy it." },
  admin_confirmed: { subject: "New order", title: "New order received", line: "A customer has placed a new order." },
  admin_cancelled: { subject: "Cancelled order", title: "An order was cancelled", line: "Do not ship this order." },
};

// Names and addresses are typed by customers: never put them in the HTML unescaped.
const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const usd = (n: unknown) => `$${Number(n ?? 0).toFixed(2)} USD`;

export function orderEmail(kind: EmailKind, order: EmailOrder, customerEmail = "unknown"): { subject: string; html: string; text: string } {
  const copy = COPY[kind];
  const forAdmin = kind.startsWith("admin_");
  const a = order.shipping_address ?? {};
  const name = String(a.full_name ?? "").trim();
  const hi = forAdmin ? "Hello," : `Hi${name ? ` ${name}` : ""},`;
  const line = copy.line
    + (forAdmin ? ` Customer: ${customerEmail}. Payment: ${order.payment_status === "cod" ? "cash on delivery" : order.payment_status ?? "unknown"}.` : "")
    + (kind === "cancelled" && order.payment_status === "paid" ? " Reply to this e-mail for help with your refund." : "");
  const items = order.order_items.map((i) => ({
    label: `${i.product_name ?? "Item"}${i.variation_details ? ` (${i.variation_details})` : ""} × ${i.quantity}`,
    total: usd(i.total),
  }));
  const sums = ([["Subtotal", order.subtotal], ["Discount", order.discount_amount], ["Tax", order.tax], ["Shipping", order.shipping]] as const)
    .filter(([, n]) => Number(n) > 0)
    .map(([label, n]) => ({ label, total: (label === "Discount" ? "-" : "") + usd(n) }));
  const total = { label: "Total", total: usd(order.total_amount) };
  const address = [name, a.address, [a.city, a.state, a.postal_code].filter(Boolean).join(", "), a.country].filter(Boolean).map(String);
  const row = (r: { label: string; total: string }, style = "") =>
    `<tr><td style="padding:8px 0;${style}">${esc(r.label)}</td><td align="right" style="padding:8px 0 8px 12px;white-space:nowrap;${style}">${esc(r.total)}</td></tr>`;

  return {
    subject: `${copy.subject} - ${order.order_number ?? "Desivae"}`,
    html: `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#F7F5EF;font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#26382F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #E4E8DF;border-radius:12px"><tr><td style="padding:28px 24px">
<img src="https://desivae.com/cdn/desivae-logo-transparent.png" alt="Desivae" width="130" style="display:block;margin-bottom:24px">
<h1 style="margin:0 0 12px;font-size:22px">${copy.title}</h1>
<p style="margin:0 0 8px">${esc(hi)}</p>
<p style="margin:0 0 20px">${esc(line)}</p>
<p style="margin:0 0 8px"><strong>Order ${esc(order.order_number)}</strong></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #E4E8DF">
${[...items, ...sums].map((r) => row(r)).join("\n")}
${row(total, "font-weight:bold;border-top:1px solid #E4E8DF;")}
</table>
${address.length && !kind.endsWith("cancelled") ? `<p style="margin:20px 0 0;font-size:14px"><strong>${kind === "delivered" ? "Delivered to" : "Delivering to"}</strong><br>${address.map(esc).join("<br>")}</p>` : ""}
<p style="margin:24px 0 0;font-size:14px">${forAdmin
  ? `Reply to write to the customer, or open <a href="https://desivae.com/admin/orders" style="color:#AD614B">Admin &gt; Orders</a>.`
  : `Questions? Reply to this e-mail or visit <a href="https://desivae.com/help" style="color:#AD614B">desivae.com/help</a>.`}</p>
</td></tr></table></body></html>`,
    text: [copy.title, "", hi, line, "", `Order ${order.order_number ?? ""}`,
      ...[...items, ...sums, total].map((r) => `${r.label}: ${r.total}`), "",
      forAdmin ? "Reply to write to the customer, or open https://desivae.com/admin/orders" : "Questions? Reply to this e-mail or visit https://desivae.com/help"].join("\n"),
  };
}
