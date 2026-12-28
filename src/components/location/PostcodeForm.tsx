import { useState } from "react";
import { Loader2, MapPin, Truck } from "lucide-react";
import { COUNTRIES, type CountryCode, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { CountryFlag } from "@/components/layout/CountryFlag";

export const HINTS: Record<CountryCode, { label: string; placeholder: string }> = {
  US: { label: "ZIP code", placeholder: "e.g. 10001" },
  GB: { label: "Postcode", placeholder: "e.g. SW1A 1AA" },
  CA: { label: "Postal code", placeholder: "e.g. M5V 3L9" },
  AU: { label: "Postcode", placeholder: "e.g. 2000" },
};

/**
 * Returns the part of a postal code the public lookup understands, or null if the format is wrong.
 * UK and Canada only resolve on the first half (outward code / FSA).
 */
export function lookupKey(country: CountryCode, raw: string): string | null {
  const v = raw.toUpperCase().replace(/\s+/g, " ").trim();
  if (country === "US") return /^\d{5}(-\d{4})?$/.test(v) ? v.slice(0, 5) : null;
  if (country === "AU") return /^\d{4}$/.test(v) ? v : null;
  if (country === "CA") return /^[A-Z]\d[A-Z]( ?\d[A-Z]\d)?$/.test(v) ? v.slice(0, 3) : null;
  const m = v.match(/^([A-Z]{1,2}\d[A-Z\d]?)( ?\d[A-Z]{2})?$/);
  return m ? m[1]! : null;
}

/** Looks a postal code up with zippopotam.us (free, no key). Only the postal code is sent. */
export async function lookupPlace(country: CountryCode, key: string) {
  const res = await fetch(`https://api.zippopotam.us/${country.toLowerCase()}/${encodeURIComponent(key)}`);
  if (!res.ok) return null;
  const place = (await res.json())?.places?.[0];
  if (!place) return null;
  return {
    city: String(place["place name"] ?? "").split(" (")[0]!.trim(),
    state: String(place["state abbreviation"] || place.state || ""),
  };
}

export function PostcodeForm({ onSaved, variant = "popover" }: { onSaved?: () => void; variant?: "popover" | "sheet" }) {
  const { country, location, saveLocation } = useDeliveryLocation();
  const saved = location?.countryCode === country ? location : null;
  // The phone sheet shows the saved place above, so its field starts empty
  const [value, setValue] = useState(variant === "sheet" ? "" : saved?.pincode ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hint = HINTS[country];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = value.toUpperCase().replace(/\s+/g, " ").trim();
    const key = lookupKey(country, code);
    if (!key) {
      setError(`Enter a valid ${COUNTRIES[country].name} ${hint.label.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    setError("");
    const place = await lookupPlace(country, key).catch(() => null);
    setBusy(false);
    if (!place) {
      setError(`We couldn't find ${code}. Please check the ${hint.label.toLowerCase()}.`);
      return;
    }
    saveLocation({
      countryCode: country,
      countryName: COUNTRIES[country].name,
      pincode: code,
      locality: place.city,
      city: place.city,
      state: place.state,
      displayLabel: `${place.city} ${code}`,
    });
    onSaved?.();
  };

  // Phone bottom sheet: current location box, then the postcode field with the button inside it
  if (variant === "sheet") {
    return (
      <form onSubmit={submit}>
        <p className="text-sm font-medium text-foreground">Your Location:</p>
        <div className="mt-2 truncate rounded-xl bg-[#f7f5ef] px-3.5 py-2.5 text-sm text-muted-foreground">
          {saved
            ? `${saved.city}${saved.state ? `, ${saved.state}` : ""} ${saved.pincode}, ${saved.countryName}`
            : `${COUNTRIES[country].name} · No ${hint.label.toLowerCase()} added`}
        </div>

        <label htmlFor="postcode-sheet" className="mt-5 block text-sm font-medium text-foreground">
          Enter {hint.label.toLowerCase()} to check delivery information
        </label>
        <div className="mt-2 flex h-12 items-center gap-2 rounded-xl border border-[#d3d9cd] bg-white pl-3 pr-1 focus-within:border-[#26382f]">
          <MapPin className="h-4 w-4 shrink-0 text-[#26382f]" />
          <input
            id="postcode-sheet"
            value={value}
            onChange={(e) => { setValue(e.target.value.slice(0, 10)); setError(""); }}
            placeholder={hint.placeholder}
            autoComplete="postal-code"
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] uppercase outline-none placeholder:normal-case placeholder:text-muted-foreground/70"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex h-10 min-w-[5.5rem] shrink-0 items-center justify-center rounded-lg bg-[#26382f]/10 px-3 text-sm font-semibold uppercase tracking-wide text-[#26382f] transition-colors hover:bg-[#26382f]/15 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update"}
          </button>
        </div>
        {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="postcode" className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <MapPin className="h-4 w-4" /> Delivery location
      </label>
      <div className="flex gap-2">
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-white px-3 focus-within:border-[#26382f]">
          <CountryFlag code={country} />
          <input
            id="postcode"
            value={value}
            onChange={(e) => { setValue(e.target.value.slice(0, 10)); setError(""); }}
            placeholder={`${hint.label}, ${hint.placeholder}`}
            autoComplete="postal-code"
            className="h-full min-w-0 flex-1 bg-transparent text-sm uppercase outline-none placeholder:normal-case"
          />
        </div>
        <button type="submit" disabled={busy} className="h-11 shrink-0 rounded-md bg-[#26382f] px-5 text-sm font-medium text-white hover:bg-[#1a2820] disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check"}
        </button>
      </div>
      {error ? (
        <p className="text-xs text-destructive" role="alert">{error}</p>
      ) : saved ? (
        <p className="text-sm text-[#26382f]" role="status">
          <span className="mr-1 inline-block w-9 overflow-hidden align-[-3px]" aria-hidden="true"><Truck className="h-4 w-4 motion-safe:animate-[delivery-van_1.6s_ease-in-out_infinite]" /></span>
          Delivers to <span className="font-semibold">{saved.city}{saved.state ? `, ${saved.state}` : ""} {saved.pincode}</span>, shipped from India.
        </p>
      ) : null}
    </form>
  );
}
