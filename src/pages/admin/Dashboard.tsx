import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  IndianRupee, ShoppingCart, Users, Package, Ticket, Clock, Loader2,
  Plus, ExternalLink, CheckCircle2, Circle, ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { LiveOrders } from "@/components/admin/LiveOrders";

interface DashboardData {
  revenue: number;
  orders: number;
  customers: number;
  products: number;
  coupons: number;
  pending: number;
  statusCounts: Record<string, number>;
  setup: { categories: boolean; products: boolean; banners: boolean; store: boolean };
}

const STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"] as const;
const STATUS_BAR: Record<string, string> = {
  pending: "bg-muted-foreground/40",
  confirmed: "bg-primary",
  processing: "bg-warning",
  shipped: "bg-accent",
  delivered: "bg-success",
  cancelled: "bg-destructive",
};

async function loadDashboard(): Promise<DashboardData> {
  const [ordersRes, productsRes, usersRes, couponsRes, categoriesRes, bannersRes, storeRes] = await Promise.all([
    supabase.from("orders").select("total, total_amount, status, payment_status"),
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.rpc("list_all_coupons"),
    supabase.from("categories").select("id", { count: "exact", head: true }),
    supabase.from("hero_slides").select("id", { count: "exact", head: true }),
    supabase.from("site_settings").select("value").eq("key", "store").maybeSingle(),
  ]);

  const orders = ordersRes.data || [];
  const revenue = orders
    .filter((o) => o.payment_status === "paid" || o.status === "delivered")
    .reduce((sum, o) => sum + Number(o.total ?? o.total_amount ?? 0), 0);
  const statusCounts: Record<string, number> = {};
  for (const o of orders) {
    const s = o.status || "pending";
    statusCounts[s] = (statusCounts[s] || 0) + 1;
  }

  const now = Date.now();
  const coupons = ((couponsRes.data as any[]) || []).filter((c) =>
    c.is_active &&
    (!c.expires_at || new Date(c.expires_at).getTime() >= now) &&
    (!c.starts_at || new Date(c.starts_at).getTime() <= now) &&
    (!c.usage_limit || Number(c.usage_count ?? c.used_count ?? 0) < Number(c.usage_limit))
  ).length;

  const store = storeRes.data?.value as { storeName?: string; storePhone?: string } | null;

  return {
    revenue,
    orders: orders.length,
    customers: usersRes.count || 0,
    products: productsRes.count || 0,
    coupons,
    pending: orders.filter((o) => !o.status || ["pending", "processing", "confirmed"].includes(o.status)).length,
    statusCounts,
    setup: {
      categories: (categoriesRes.count || 0) > 0,
      products: (productsRes.count || 0) > 0,
      banners: (bannersRes.count || 0) > 0,
      store: Boolean(store?.storeName || store?.storePhone),
    },
  };
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    loadDashboard().then(setData);
  }, []);

  if (!data) {
    return (
      <div className="flex justify-center items-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const stats = [
    { label: "Revenue", value: `₹${data.revenue.toLocaleString("en-IN")}`, icon: IndianRupee, to: "/admin/orders" },
    { label: "Orders", value: data.orders, icon: ShoppingCart, to: "/admin/orders" },
    { label: "Pending", value: data.pending, icon: Clock, to: "/admin/orders" },
    { label: "Customers", value: data.customers, icon: Users, to: "/admin/users" },
    { label: "Products", value: data.products, icon: Package, to: "/admin/products" },
    { label: "Active coupons", value: data.coupons, icon: Ticket, to: "/admin/coupons" },
  ];

  const steps = [
    { done: data.setup.store, label: "Add store details", hint: "Name, phone, email and logo", to: "/admin/settings" },
    { done: data.setup.categories, label: "Create categories", hint: "Shown in the header, menu and footer", to: "/admin/categories" },
    { done: data.setup.products, label: "Add your first product", hint: "Price, images and stock", to: "/admin/products" },
    { done: data.setup.banners, label: "Add a homepage banner", hint: "Hero slider artwork", to: "/admin/hero-slides" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Title */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Overview</h1>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <a href="/" target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> View store
            </a>
          </Button>
          <Button asChild size="sm">
            <Link to="/admin/products">
              <Plus className="h-4 w-4" /> Add product
            </Link>
          </Button>
        </div>
      </div>

      {/* Stats: one strip, hairline dividers */}
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Link
            key={s.label}
            to={s.to}
            className="group -mb-px -mr-px border-b border-r border-border p-5 transition-colors hover:bg-primary/5"
          >
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/10 text-primary">
                <s.icon className="h-3.5 w-3.5" />
              </span>
              {s.label}
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
              {typeof s.value === "number" ? s.value.toLocaleString("en-IN") : s.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Getting started: hidden once everything is set up */}
      {doneCount < steps.length && (
        <section className="rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Set up your store</h2>
              <p className="text-xs text-muted-foreground">{doneCount} of {steps.length} done</p>
            </div>
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
          </div>
          <ul className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
            {steps.map((step) => (
              <li key={step.label} className="sm:[&:nth-child(n+3)]:border-t sm:[&:nth-child(even)]:border-l border-border">
                <Link to={step.to} className="group flex items-center gap-3 px-5 py-4 transition-colors hover:bg-primary/5">
                  {step.done ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-muted-foreground/50" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm font-medium", step.done ? "text-muted-foreground line-through" : "text-foreground")}>
                      {step.label}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{step.hint}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Orders + status */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LiveOrders />
        </div>
        <div className="admin-sticky-aside">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">Order status</h2>
          <p className="text-xs text-muted-foreground">All time</p>
          <ul className="mt-5 space-y-4">
            {STATUSES.map((status) => {
              const count = data.statusCounts[status] || 0;
              const pct = data.orders ? (count / data.orders) * 100 : 0;
              return (
                <li key={status}>
                  <div className="flex justify-between text-xs">
                    <span className="capitalize text-muted-foreground">{status}</span>
                    <span className="font-medium tabular-nums text-foreground">{count}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", STATUS_BAR[status])} style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        </div>
      </div>
    </div>
  );
}
