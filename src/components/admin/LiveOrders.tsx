import { useEffect, useRef, useState } from "react";
import { Loader2, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface LiveOrder {
  id: string;
  order_number: string | null;
  total: number | null;
  total_amount: number | null;
  discount_amount: number | null;
  status: string | null;
  payment_status: string | null;
  created_at: string;
  shipping_address: any;
  billing_address: any;
}

const statusClass = (status?: string | null) =>
  cn(
    "text-[10px] px-2 py-0.5 rounded-full capitalize",
    status === "delivered" && "bg-success/10 text-success",
    status === "processing" && "bg-warning/10 text-warning",
    status === "pending" && "bg-muted text-muted-foreground",
    status === "confirmed" && "bg-primary/10 text-primary",
    status === "shipped" && "bg-accent/10 text-accent"
  );

const customerName = (o: LiveOrder) =>
  o.billing_address?.full_name ||
  o.billing_address?.name ||
  o.shipping_address?.full_name ||
  o.shipping_address?.name ||
  "Guest";

export function LiveOrders() {
  const [orders, setOrders] = useState<LiveOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const flashRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;

    const load = async () => {
      const { data } = await supabase
        .from("orders")
        .select(
          "id, order_number, total, total_amount, discount_amount, status, payment_status, created_at, shipping_address, billing_address"
        )
        .order("created_at", { ascending: false })
        .limit(10);
      if (active) {
        setOrders((data as LiveOrder[]) || []);
        setLoading(false);
      }
    };
    load();
    // Realtime isn't running on the VPS yet, so also refresh every 30s.
    const poll = setInterval(load, 30_000);

    const channel = supabase
      .channel("admin-live-orders")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const row = payload.new as LiveOrder;
          flashRef.current.add(row.id);
          setOrders((prev) => [row, ...prev.filter((o) => o.id !== row.id)].slice(0, 10));
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders" },
        (payload) => {
          const row = payload.new as LiveOrder;
          setOrders((prev) => prev.map((o) => (o.id === row.id ? { ...o, ...row } : o)));
        }
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));

    return () => {
      active = false;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <section className="h-full rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Latest orders</h2>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-success animate-pulse" : "bg-muted-foreground/50")} />
            {live ? "Live" : "Refreshes every 30s"}
          </p>
        </div>
        <Link to="/admin/orders" className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
          View all →
        </Link>
      </div>
      <div className="px-5 py-2">
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <ShoppingBag className="h-8 w-8 text-muted-foreground/40" strokeWidth={1.5} />
            <p className="mt-3 text-sm font-medium text-foreground">No orders yet</p>
            <p className="text-xs text-muted-foreground">New orders will show up here.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {orders.map((o) => (
              <Link
                key={o.id}
                to="/admin/orders"
                className={cn(
                  "flex items-center justify-between py-2.5 gap-3 hover:bg-primary/5 rounded-md px-1 transition-colors",
                  flashRef.current.has(o.id) && "bg-success/5"
                )}
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm text-foreground truncate">{customerName(o)}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {o.order_number} · {new Date(o.created_at).toLocaleString("en-US")}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold text-sm text-foreground">
                    ${Number(o.total ?? o.total_amount ?? 0).toLocaleString("en-US")}
                  </p>
                  <div className="flex items-center gap-1 justify-end mt-0.5">
                    {Number(o.discount_amount) > 0 && (
                      <span className="text-[10px] text-success">
                        -${Number(o.discount_amount).toLocaleString("en-US")}
                      </span>
                    )}
                    <span className={statusClass(o.status)}>{o.status}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
