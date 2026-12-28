import { CountryFlag } from "@/components/layout/CountryFlag";
import { DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { COUNTRIES, type CountryCode } from "@/contexts/DeliveryLocationContext";
import { cn } from "@/lib/utils";

/** Country list shared by the header and the welcome popup; goes inside a DropdownMenu. */
export function CountryMenuContent({ selected, onSelect, className }: { selected: CountryCode | ""; onSelect: (code: CountryCode) => void; className?: string }) {
  return (
    <DropdownMenuContent align="start" collisionPadding={8} className={cn("max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] w-48 overflow-y-auto p-0", className)}>
      {(Object.keys(COUNTRIES) as CountryCode[]).map((code) => (
        <DropdownMenuItem
          key={code}
          onClick={() => onSelect(code)}
          className={cn("group gap-3 rounded-none border-b px-3 py-2.5 last:border-b-0 data-[highlighted]:text-white", code === selected && "bg-muted")}
        >
          <CountryFlag code={code} className="h-7 w-7" />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">{COUNTRIES[code].short} {COUNTRIES[code].symbol}</span>
            <span className="block text-xs text-muted-foreground group-data-[highlighted]:text-white/90">{COUNTRIES[code].name}</span>
          </span>
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  );
}
