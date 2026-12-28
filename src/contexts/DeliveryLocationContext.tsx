import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const DELIVERY_LOCATION_STORAGE_KEY = "desivae_delivery_location";
const COUNTRY_STORAGE_KEY = "desivae_country";

export type CountryCode = "US" | "GB" | "CA" | "AU";
type Currency = "USD" | "GBP" | "CAD" | "AUD";

export const COUNTRIES: Record<CountryCode, { name: string; short: string; currency: Currency; symbol: string }> = {
  US: { name: "United States", short: "US", currency: "USD", symbol: "$" },
  GB: { name: "United Kingdom", short: "UK", currency: "GBP", symbol: "£" },
  CA: { name: "Canada", short: "CA", currency: "CAD", symbol: "C$" },
  AU: { name: "Australia", short: "AU", currency: "AUD", symbol: "A$" },
};

const isCountryCode = (v: unknown): v is CountryCode => typeof v === "string" && Object.prototype.hasOwnProperty.call(COUNTRIES, v);

/** Store prices are in US dollars. Units of each currency per 1 USD; admin overrides them in Settings → Shipping (store row). */
// ponytail: static fallback rates, used only until the admin saves real ones.
export const DEFAULT_RATES: Record<Currency, number> = { USD: 1, GBP: 0.79, CAD: 1.38, AUD: 1.53 };

/**
 * Price label like distacart.com: symbol + amount + currency code, e.g. "$8.98 USD", "£7.10 GBP",
 * "$12.30 CAD", "$13.60 AUD" (the code tells CAD/AUD dollars apart, so the symbol stays a plain "$").
 */
export function formatMoney(usd: number, currency: Currency, perUsd: number): string {
  const amount = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((usd || 0) * perUsd);
  return `${amount} ${currency}`;
}

const CANADA_TIMEZONES = new Set([
  "America/Toronto", "America/Montreal", "America/Vancouver", "America/Edmonton", "America/Winnipeg",
  "America/Halifax", "America/St_Johns", "America/Regina", "America/Moncton", "America/Glace_Bay",
  "America/Goose_Bay", "America/Whitehorse", "America/Yellowknife", "America/Iqaluit", "America/Rankin_Inlet",
  "America/Resolute", "America/Cambridge_Bay", "America/Dawson", "America/Dawson_Creek", "America/Fort_Nelson",
  "America/Creston", "America/Swift_Current", "America/Atikokan", "America/Rainy_River", "America/Thunder_Bay",
  "America/Nipigon", "America/Pangnirtung", "America/Inuvik", "America/Blanc-Sablon",
]);

/**
 * Guess the visitor's country from the device timezone, then browser language.
 * No GPS prompt and no network call; the visitor can always change it in the header.
 */
export function detectCountry(timeZone?: string, language?: string): CountryCode {
  const tz = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  if (tz === "Europe/London" || tz === "Europe/Belfast" || tz === "GB") return "GB";
  if (CANADA_TIMEZONES.has(tz) || tz.startsWith("Canada/")) return "CA";
  if (tz.startsWith("Australia/")) return "AU";
  if (tz.startsWith("US/") || tz === "Pacific/Honolulu" || tz.startsWith("America/")) return "US";
  const lang = language ?? (typeof navigator !== "undefined" ? navigator.language : "");
  if (/-GB$/i.test(lang)) return "GB";
  if (/-CA$/i.test(lang)) return "CA";
  if (/-AU$/i.test(lang)) return "AU";
  return "US";
}

export interface DeliveryLocation {
  countryCode: CountryCode;
  countryName: string;
  pincode: string;
  locality: string;
  city: string;
  state: string;
  displayLabel: string;
}

interface DeliveryLocationContextValue {
  location: DeliveryLocation | null;
  isHydrated: boolean;
  saveLocation: (location: DeliveryLocation) => void;
  clearLocation: () => void;
  /** Shopping country: drives currency on every storefront price. */
  country: CountryCode;
  /** True once the visitor has picked a country; until then `country` is only a guess from the device. */
  countryChosen: boolean;
  setCountry: (country: CountryCode) => void;
  /** Format a store price (US dollars) in the shopping country's currency. */
  formatPrice: (usd: number) => string;
}

const DeliveryLocationContext = createContext<DeliveryLocationContextValue | null>(null);

function readStoredLocation(): DeliveryLocation | null {
  try {
    const raw = localStorage.getItem(DELIVERY_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DeliveryLocation>;
    if (!parsed.pincode || !isCountryCode(parsed.countryCode)) return null;
    const countryCode = parsed.countryCode;
    const countryName = COUNTRIES[countryCode].name;
    return {
      countryCode,
      countryName,
      pincode: parsed.pincode ?? "",
      // City/state are optional: the picker only asks for country + postal code.
      locality: parsed.locality ?? parsed.city ?? "",
      city: parsed.city ?? "",
      state: parsed.state ?? "",
      displayLabel: parsed.displayLabel || [parsed.locality, parsed.city, parsed.state, parsed.pincode, countryName].filter(Boolean).join(", "),
    };
  } catch {
    return null;
  }
}

function readStoredCountry(): CountryCode | null {
  try {
    const raw = localStorage.getItem(COUNTRY_STORAGE_KEY);
    return isCountryCode(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function DeliveryLocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<DeliveryLocation | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [country, setCountryState] = useState<CountryCode>(() => readStoredCountry() ?? detectCountry());
  const [countryChosen, setCountryChosen] = useState(() => readStoredCountry() !== null);
  const [rates, setRates] = useState(DEFAULT_RATES);

  useEffect(() => {
    setLocation(readStoredLocation());
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase
      .from("site_settings")
      .select("value")
      .eq("key", "store")
      .maybeSingle()
      .then(({ data }) => {
        const v = (data?.value ?? {}) as Record<string, unknown>;
        const pick = (key: string, fallback: number) => {
          const n = Number(v[key]);
          return Number.isFinite(n) && n > 0 ? n : fallback;
        };
        if (mounted) {
          setRates({
            USD: 1,
            GBP: pick("fxGBP", DEFAULT_RATES.GBP),
            CAD: pick("fxCAD", DEFAULT_RATES.CAD),
            AUD: pick("fxAUD", DEFAULT_RATES.AUD),
          });
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setCountry = useCallback((next: CountryCode) => {
    try { localStorage.setItem(COUNTRY_STORAGE_KEY, next); } catch { /* storage blocked: kept for this visit */ }
    setCountryState(next);
    setCountryChosen(true);
  }, []);

  const formatPrice = useCallback(
    (usd: number) => {
      const { currency } = COUNTRIES[country];
      return formatMoney(usd, currency, rates[currency]);
    },
    [country, rates],
  );

  const value = useMemo<DeliveryLocationContextValue>(() => ({
    location,
    isHydrated,
    saveLocation: (nextLocation) => {
      localStorage.setItem(DELIVERY_LOCATION_STORAGE_KEY, JSON.stringify(nextLocation));
      setLocation(nextLocation);
      setCountry(nextLocation.countryCode);
      window.dispatchEvent(new CustomEvent("desivae:delivery-location", { detail: nextLocation }));
    },
    clearLocation: () => {
      localStorage.removeItem(DELIVERY_LOCATION_STORAGE_KEY);
      setLocation(null);
    },
    country,
    countryChosen,
    setCountry,
    formatPrice,
  }), [isHydrated, location, country, countryChosen, setCountry, formatPrice]);

  return <DeliveryLocationContext.Provider value={value}>{children}</DeliveryLocationContext.Provider>;
}

export function useDeliveryLocation() {
  const context = useContext(DeliveryLocationContext);
  if (!context) throw new Error("useDeliveryLocation must be used within DeliveryLocationProvider");
  return context;
}

/** Shorthand for components that only need prices. */
export const usePrice = () => useDeliveryLocation().formatPrice;
