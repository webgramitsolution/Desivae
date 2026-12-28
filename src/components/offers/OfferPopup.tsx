import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Globe, Package, Tag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { usePrice } from "@/contexts/DeliveryLocationContext";

interface Coupon { code: string; discount_type: "percentage" | "fixed"; discount_value: number }

const SEEN_KEY = "desivae_offer_popup_seen";
const PAGES = /^\/($|products|product\/|wishlist)/;
const PERKS = [
  { icon: Package, title: "Made in India", text: "Food, fashion, beauty and home" },
  { icon: Globe, title: "Shipped to you", text: "USA, UK, Canada and Australia" },
  { icon: Tag, title: "Prices you know", text: "Shown in your own currency" },
];

const seen = () => {
  try { return localStorage.getItem(SEEN_KEY) !== null; } catch { return true; } // storage blocked: never nag
};

/** Welcome offer, once per browser. Shows the best live public coupon (Admin > Coupons); nothing when there is none. */
export function OfferPopup() {
  const { pathname } = useLocation();
  const formatPrice = usePrice();
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [copied, setCopied] = useState(false);
  const allowed = PAGES.test(pathname);

  useEffect(() => {
    if (!allowed || seen()) return;
    let active = true;
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc("list_public_coupons" as never, { _category_id: null } as never);
      const live = (Array.isArray(data) ? (data as Coupon[]) : []).filter((c) => Number(c.discount_value) > 0);
      live.sort((a, b) => Number(b.discount_type === "percentage") - Number(a.discount_type === "percentage") || b.discount_value - a.discount_value);
      if (!active || !live[0]) return;
      try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* storage blocked */ }
      setCoupon(live[0]);
    }, 6000);
    return () => { active = false; clearTimeout(timer); };
  }, [allowed]);

  if (!coupon || !allowed) return null;
  const amount = coupon.discount_type === "percentage" ? `${Number(coupon.discount_value)}%` : formatPrice(Number(coupon.discount_value));

  const copy = async () => {
    try { await navigator.clipboard.writeText(coupon.code); setCopied(true); } catch { /* the code is on screen to type */ }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && setCoupon(null)}>
      <DialogContent className="z-[120] grid max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl gap-0 overflow-y-auto rounded-2xl border-0 bg-white p-0 md:grid-cols-2">
        <div className="relative hidden min-h-[460px] flex-col gap-3 overflow-hidden bg-primary p-6 md:flex">
          {PERKS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="relative z-10 flex items-center gap-3 rounded-xl bg-white p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-white"><Icon className="h-5 w-5" aria-hidden /></span>
              <p className="text-sm text-muted-foreground"><strong className="block text-base font-semibold text-foreground">{title}</strong>{text}</p>
            </div>
          ))}
          <img src="/cdn/hero/india-to-doorstep.webp" alt="" className="absolute inset-x-0 bottom-0 h-[42%] w-full origin-bottom-right scale-[1.45] object-cover object-right" />
        </div>
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <img src="/cdn/desivae-logo-clear.webp" alt="desivae" className="h-12 w-auto" />
          <p className="mt-5 text-xs uppercase tracking-[3px] text-muted-foreground">Welcome!</p>
          <DialogTitle className="mt-2 text-4xl font-bold leading-tight text-foreground">Get {amount} OFF</DialogTitle>
          <DialogDescription className="mt-2 text-base">Use this code at checkout.</DialogDescription>
          <button type="button" onClick={copy} className="mt-6 flex h-12 w-full items-center justify-between rounded-lg border border-dashed border-primary px-4 text-foreground">
            <span className="text-lg font-semibold tracking-[2px]">{coupon.code}</span>
            <span className="text-sm font-medium text-[#ad614b]" aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
          <Link to="/products" onClick={() => setCoupon(null)} className="mt-3 flex h-12 w-full items-center justify-center rounded-lg bg-primary font-semibold text-primary-foreground hover:bg-primary/90">Shop now</Link>
          <button type="button" onClick={() => setCoupon(null)} className="mt-4 text-sm text-muted-foreground underline underline-offset-2">No thanks</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
