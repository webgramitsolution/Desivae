import { describe, expect, it } from "vitest";
import { orderEmail, type EmailOrder } from "../../supabase/functions/order-email/template";

const order: EmailOrder = {
  order_number: "DV1001", payment_status: "paid", subtotal: 20, tax: 0, shipping: 5, discount_amount: 4, total_amount: 21,
  shipping_address: { full_name: "<b>Asha</b>", address: "1 Main St", city: "Austin", state: "TX", postal_code: "78701", country: "United States" },
  order_items: [{ product_name: "Tea", variation_details: "250g", quantity: 2, total: 20 }],
};

describe("orderEmail", () => {
  it("has a subject per event, US dollar totals and escaped customer text", () => {
    expect(orderEmail("confirmed", order).subject).toBe("Order confirmed - DV1001");
    expect(orderEmail("delivered", order).subject).toBe("Order delivered - DV1001");
    const { html, text } = orderEmail("confirmed", order);
    expect(html).toContain("$21.00 USD");
    expect(html).toContain("&lt;b&gt;Asha");
    expect(html).not.toContain("<b>Asha");
    expect(text).toContain("Discount: -$4.00 USD");
    expect(text).not.toContain("Tax");
  });
  it("tells the store who ordered, without the customer greeting", () => {
    const { subject, html, text } = orderEmail("admin_confirmed", { ...order, payment_status: "cod" }, "<i>@x.com");
    expect(subject).toBe("New order - DV1001");
    expect(text).toContain("cash on delivery");
    expect(text).toContain("/admin/orders");
    expect(text).not.toContain("Hi ");
    expect(html).toContain("&lt;i&gt;@x.com");
    expect(html).toContain("1 Main St");
    expect(orderEmail("admin_cancelled", order).html).not.toContain("1 Main St");
  });
  it("mentions a refund only when a paid order is cancelled", () => {
    expect(orderEmail("cancelled", order).text).toContain("refund");
    expect(orderEmail("cancelled", { ...order, payment_status: "cod" }).text).not.toContain("refund");
  });
});
