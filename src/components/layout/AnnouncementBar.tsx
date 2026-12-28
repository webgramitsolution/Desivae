import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Announcement {
  id: string;
  text: string;
  code?: string | null;
}

export function AnnouncementBar() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: setting } = await supabase
        .from("site_settings")
        .select("value")
        .eq("key", "announcement_bar")
        .maybeSingle();
      const saved = setting?.value as any;
      if (saved?.enabled === false) {
        setEnabled(false);
        return;
      }
      if (Array.isArray(saved?.items) && saved.items.length) {
        setItems(
          saved.items
            .filter((i: any) => i?.text)
            .map((i: any, idx: number) => ({
              id: i.id || `custom-${idx}`,
              text: i.text,
              code: i.code || null,
            })),
        );
        return;
      }

      const { data } = await supabase.rpc("list_public_coupons" as any, { _category_id: null });
      const mapped: Announcement[] = (Array.isArray(data) ? data : []).slice(0, 6).map((c: any) => ({
        id: c.id,
        text:
          c.description ||
          (c.discount_type === "percentage"
            ? `Flat ${c.discount_value}% OFF`
            : `Flat $${c.discount_value} OFF`),
        code: c.code,
      }));
      setItems(mapped);
    })();
  }, []);

  if (!enabled || items.length === 0) return null;

  // Still, centred line: one offer on phones, up to three from tablets up
  return (
    <div className="flex h-8 items-center justify-center gap-10 overflow-hidden bg-primary px-3 text-primary-foreground">
      {items.slice(0, 3).map((s, i) => (
        <span key={s.id} className={`${i ? "hidden lg:inline-flex" : "inline-flex"} min-w-0 items-center gap-2 whitespace-nowrap text-[12px] font-semibold sm:text-[13px]`}>
          <Gift className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{s.text}</span>
          {s.code && <span className="opacity-90">• Use Code: <b className="font-bold tracking-wide">{s.code}</b></span>}
        </span>
      ))}
    </div>
  );
}
