import { useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { COUNTRIES, type CountryCode, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";

// Picture on the left of the popup; swap this path to change it.
const PROMPT_IMAGE = "/cdn/categories/bridal-wear.webp";

// Own flag (not the saved country) so every visitor sees the popup once, even if they picked a country in the header before.
const SEEN_KEY = "desivae_country_prompt_seen";

const hasSeenPrompt = () => {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return true; // storage blocked: never nag
  }
};

/** First-visit popup: confirm or change the shopping country (sets currency site-wide). Shown once per browser. */
export function CountryPrompt() {
  const { country, setCountry } = useDeliveryLocation();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => !hasSeenPrompt());
  const [picked, setPicked] = useState<CountryCode>(country);

  if (pathname.startsWith("/admin")) return null;

  // Confirm or dismiss: remember it was shown so it never returns.
  const finish = (code: CountryCode) => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* storage blocked */
    }
    setCountry(code);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish(country)}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] max-w-[768px] gap-0 overflow-y-auto rounded-none border-0 p-0 sm:grid-cols-2 sm:rounded-none">
        <div className="relative h-40 overflow-hidden bg-[#f9f9f9] sm:h-auto sm:min-h-[485px]">
          <img src={PROMPT_IMAGE} alt="" className="absolute inset-0 h-full w-full scale-150 object-cover sm:scale-125 sm:object-top" />
          <span className="absolute left-4 top-4 font-['Jost',system-ui,sans-serif] text-xl font-normal leading-none tracking-[0.1em] text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)] sm:left-6 sm:top-6 sm:text-[26px]" aria-label="desivae">DЄSIVAЄ.</span>
        </div>

        <div className="flex flex-col justify-center px-6 py-8 sm:px-[60px] sm:py-12">
          <DialogTitle className="font-display text-[22px] font-semibold leading-snug tracking-normal text-black">
            Are you shipping to {COUNTRIES[picked].name}?
          </DialogTitle>
          <DialogDescription className="mt-2 text-xs leading-[18px] text-black">
            Please select the country you would like us to deliver to below.
          </DialogDescription>

          <label htmlFor="country-prompt-select" className="mt-5 text-xs text-black">
            Change country
          </label>
          <div className="relative mt-1 border-b-2 border-black">
            <select
              id="country-prompt-select"
              value={picked}
              onChange={(e) => setPicked(e.target.value as CountryCode)}
              className="w-full cursor-pointer appearance-none bg-transparent py-2.5 pr-8 text-base text-black focus:outline-none"
            >
              {(Object.keys(COUNTRIES) as CountryCode[]).map((code) => (
                <option key={code} value={code}>
                  {COUNTRIES[code].name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-5 w-5 -translate-y-1/2" />
          </div>

          <button
            type="button"
            onClick={() => finish(picked)}
            className="mt-8 h-12 w-full rounded-full bg-[#4f0341] text-sm font-semibold uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#3a0230] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f0341] focus-visible:ring-offset-2"
          >
            Confirm
          </button>

          <p className="mt-5 text-[11px] leading-4 text-muted-foreground">
            Prices are shown in {COUNTRIES[picked].currency} ({COUNTRIES[picked].symbol}). You can change your country any time from the top of the page.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
