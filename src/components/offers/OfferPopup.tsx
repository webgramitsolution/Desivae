import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown, Globe, MapPin, Package, Tag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CountryFlag } from "@/components/layout/CountryFlag";
import { CountryMenuContent } from "@/components/layout/CountryMenuContent";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { COUNTRIES, formatMoney, useDeliveryLocation, type CountryCode } from "@/contexts/DeliveryLocationContext";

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

/**
 * Welcome popup. A first-time visitor must pick the delivery country before using the store (it sets the currency).
 * The best live public coupon (Admin > Coupons) is shown with it as a voucher, once per browser; no coupon, no voucher.
 */
export function OfferPopup() {
  const { pathname } = useLocation();
  const { country, countryChosen, setCountry } = useDeliveryLocation();
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [picked, setPicked] = useState<CountryCode | "">(countryChosen ? country : "");
  const [mustPick, setMustPick] = useState(!countryChosen);
  const [closed, setClosed] = useState(false);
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
    }, mustPick ? 0 : 6000);
    return () => { active = false; clearTimeout(timer); };
  }, [allowed, mustPick]);

  if (!allowed || closed || (!mustPick && !coupon)) return null;

  const enter = () => {
    if (!picked) return;
    setCountry(picked);
    setMustPick(false);
    setClosed(true);
  };
  const copy = async () => {
    if (!coupon) return;
    try { await navigator.clipboard.writeText(coupon.code); setCopied(true); } catch { /* the code is on screen to type */ }
  };
  // Coupon amounts are in US dollars, like every store price
  const amount = coupon && (coupon.discount_type === "percentage" ? `${Number(coupon.discount_value)}%` : formatMoney(Number(coupon.discount_value), "USD", 1));

  return (
    <Dialog open onOpenChange={(open) => !open && !mustPick && setClosed(true)}>
      <DialogContent
        // Slides up from the bottom of the screen
        className={`z-[120] ![--tw-enter-scale:1] ![--tw-enter-translate-y:100vh] duration-500 ease-out motion-reduce:animate-none grid max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl gap-0 overflow-y-auto rounded-2xl border-0 bg-white p-0 md:grid-cols-2 ${mustPick ? "[&>button:last-child]:hidden" : ""}`}
      >
        <div className="relative hidden min-h-[460px] flex-col gap-3 overflow-hidden bg-primary p-6 md:flex">
          {PERKS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="relative z-10 flex items-center gap-3 rounded-xl bg-white p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-white"><Icon className="h-5 w-5" aria-hidden /></span>
              <p className="text-sm text-muted-foreground"><strong className="block text-base font-semibold text-foreground">{title}</strong>{text}</p>
            </div>
          ))}
          <img src="/cdn/hero/india-to-doorstep.webp" alt="" className="absolute inset-x-0 bottom-0 h-[42%] w-full origin-bottom-right scale-[1.45] object-cover object-right" />
        </div>
        <div className="flex flex-col items-center justify-center px-5 py-7 text-center sm:px-6">
          <img src="/cdn/desivae-logo-clear.webp" alt="desivae" className="h-11 w-auto" />
          <DialogTitle className="mt-4 text-xl font-bold leading-tight text-foreground">Where should we deliver?</DialogTitle>
          <DialogDescription className="mt-1 text-sm">Choose your country to see prices in your currency.</DialogDescription>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={picked ? `Delivery country: ${COUNTRIES[picked].name}` : "Select your country"}
                className="group mt-4 flex h-12 w-full items-center gap-3 rounded-lg border border-primary/40 bg-secondary px-3 text-left font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {picked ? <CountryFlag code={picked} className="h-7 w-7" /> : <MapPin className="mx-1 h-5 w-5 shrink-0 text-[#ad614b]" aria-hidden />}
                <span className="flex-1 truncate">{picked ? `${COUNTRIES[picked].name} (${COUNTRIES[picked].symbol})` : "Select your country"}</span>
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <CountryMenuContent selected={picked} onSelect={setPicked} className="z-[130] w-[var(--radix-dropdown-menu-trigger-width)]" />
          </DropdownMenu>

          {coupon && (
            // Voucher: amount stub, perforation with punched notches, code to copy
            <div className="relative mt-5 flex w-full items-stretch overflow-hidden rounded-xl bg-[#ad614b] text-left text-white">
              <div className="flex w-[38%] flex-col items-center justify-center px-2 py-4 text-center">
                <span className="text-[10px] font-medium uppercase tracking-[2px]">Flat</span>
                <span className="text-3xl font-extrabold leading-none">{amount}</span>
                <span className="mt-0.5 text-sm font-bold tracking-wide">OFF</span>
              </div>
              <div className="relative flex-1 border-l-2 border-dashed border-white/70 px-4 py-4">
                <span aria-hidden className="absolute -left-[11px] -top-2.5 h-5 w-5 rounded-full bg-white" />
                <span aria-hidden className="absolute -bottom-2.5 -left-[11px] h-5 w-5 rounded-full bg-white" />
                <p className="text-[11px] font-medium uppercase tracking-[1.5px]">Welcome voucher</p>
                <button type="button" onClick={copy} className="mt-1.5 flex h-10 w-full items-center justify-between gap-2 rounded-md bg-white px-3 text-foreground">
                  <span className="truncate text-base font-bold tracking-[1.5px]">{coupon.code}</span>
                  <span className="text-xs font-semibold text-[#ad614b]" aria-live="polite">{copied ? "Copied" : "Copy"}</span>
                </button>
                <p className="mt-1.5 text-[11px]">Use this code at checkout</p>
              </div>
            </div>
          )}

          <button type="button" onClick={enter} disabled={!picked} className="mt-5 h-12 w-full rounded-lg bg-primary font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
            Start shopping
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
