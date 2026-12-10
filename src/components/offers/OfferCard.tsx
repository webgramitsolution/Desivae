import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePrice } from "@/contexts/DeliveryLocationContext";

interface Coupon {
  code: string;
  description: string | null;
  discount_type: "percentage" | "fixed";
  discount_value: number;
}

// "open" = full card, "min" = small tab, "off" = dismissed until the browser tab is closed
type View = "open" | "min" | "off";
const VIEW_KEY = "desivae_offer_card";
const HIDDEN_ON = ["/admin", "/checkout", "/login", "/signup", "/dashboard", "/onboarding", "/chat"];

const savedView = (): View | null => {
  try {
    const v = sessionStorage.getItem(VIEW_KEY);
    return v === "open" || v === "min" || v === "off" ? v : null;
  } catch {
    return null;
  }
};

/**
 * Bottom-left offer card. Shows the best live public coupon (Admin → Coupons); nothing when there is none.
 * Guests are sent to sign up; signed-in shoppers see the code and can copy it.
 */
export function OfferCard() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const formatPrice = usePrice();
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  // Phones start with the small tab so the card never covers the page on arrival
  const [view, setViewState] = useState<View>(() => savedView() ?? (window.matchMedia("(min-width: 640px)").matches ? "open" : "min"));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    supabase.rpc("list_public_coupons" as never, { _category_id: null } as never).then(({ data }) => {
      const live = (Array.isArray(data) ? (data as Coupon[]) : []).filter((c) => Number(c.discount_value) > 0);
      // Biggest percentage first; a fixed-amount coupon only when there is no percentage one
      live.sort((a, b) => Number(b.discount_type === "percentage") - Number(a.discount_type === "percentage") || Number(b.discount_value) - Number(a.discount_value));
      if (mounted) setCoupon(live[0] ?? null);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setView = (next: View) => {
    try {
      sessionStorage.setItem(VIEW_KEY, next);
    } catch {
      /* storage blocked */
    }
    setViewState(next);
  };

  if (!coupon || view === "off" || HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;

  const amount = coupon.discount_type === "percentage" ? `${Number(coupon.discount_value)}%` : formatPrice(Number(coupon.discount_value));
  const title = `Want ${amount} Off?`;
  // Above the phone bottom bar; clear of it on larger screens
  const anchor = "fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 z-40 sm:bottom-5 sm:left-5";

  if (view === "min") {
    return (
      <div className={`${anchor} flex h-12 items-center rounded-lg bg-primary pl-4 pr-1 text-white shadow-[0_0_10px_rgba(0,0,0,0.2)]`}>
        <button type="button" onClick={() => setView("open")} className="pr-3 text-base">
          {title}
        </button>
        <button type="button" aria-label="Hide offer" onClick={() => setView("off")} className="flex h-10 w-10 items-center justify-center transition-opacity hover:opacity-70">
          <X className="h-5 w-5" strokeWidth={1.5} />
        </button>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: the code is on screen to type */
    }
  };

  const PILL = "flex h-11 w-full items-center justify-center rounded-full bg-primary text-[11px] font-semibold uppercase tracking-[1.2px] text-white transition-opacity hover:opacity-90";

  return (
    <section aria-label="Offer" className={`${anchor} right-3 rounded-lg bg-[#f9f9f9] p-6 text-black shadow-[0_0_10px_rgba(0,0,0,0.2)] sm:right-auto sm:w-[390px] sm:p-[30px]`}>
      <button type="button" aria-label="Minimise offer" onClick={() => setView("min")} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center transition-opacity hover:opacity-60">
        <X className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <h2 className="pr-8 font-sans text-[22px] font-normal leading-tight">{title}</h2>

      {user ? (
        <>
          <p className="mt-2 text-sm leading-snug">
            Use this code at checkout for <strong className="font-semibold">{amount} off your order</strong>.
          </p>
          <p className="mt-5 border-b-2 border-black pb-2 text-lg tracking-[2px]">{coupon.code}</p>
          <button type="button" onClick={copy} className={`${PILL} mt-5`}>
            {copied ? "Copied" : "Copy code"}
          </button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-snug">
            Create your desivae account and get <strong className="font-semibold">{amount} off your order</strong>.
          </p>
          <Link to="/signup" className={`${PILL} mt-5`}>
            Count me in
          </Link>
          <p className="mt-3 text-sm">
            Already have an account?{" "}
            <Link to="/login" className="underline underline-offset-2">
              Log in
            </Link>
          </p>
        </>
      )}

      {coupon.description && <p className="mt-4 text-xs leading-snug">*{coupon.description}</p>}
      <p className="mt-2 pr-14 text-[11px] leading-snug text-black/60 sm:pr-0">Enter the code in the coupon box at checkout.</p>
    </section>
  );
}
