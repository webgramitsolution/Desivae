import { useState, useEffect } from "react";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function ReviewsSummary({ productId }: { productId: string }) {
  const [avg, setAvg] = useState(0);
  const [count, setCount] = useState(0);

  useEffect(() => {
    supabase.rpc("get_product_review_stats", { _product_id: productId }).then(({ data }) => {
      const row: any = Array.isArray(data) ? data[0] : data;
      const n = Number(row?.review_count) || 0;
      setCount(n);
      setAvg(n > 0 ? Math.round(Number(row.avg_rating) * 10) / 10 : 0);
    });
  }, [productId]);

  if (count === 0) return null;

  return (
    <div
      className="inline-flex items-center gap-2.5 rounded-lg border border-[#e2e8e1] bg-[#f3f9f2] px-2.5 py-1.5"
      aria-label={`Rated ${avg} out of 5 from ${count} reviews`}
    >
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = Math.min(1, Math.max(0, avg - i)) * 100;
          return (
            <span key={i} className="relative h-4 w-4 sm:h-5 sm:w-5">
              <Star className="absolute inset-0 h-full w-full fill-[#e5e7eb] text-[#e5e7eb]" />
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill}%` }}>
                <Star className="h-4 w-4 fill-[#ffa41c] text-[#ffa41c] sm:h-5 sm:w-5" />
              </span>
            </span>
          );
        })}
      </div>
      <span className="text-base font-bold leading-none text-foreground sm:text-lg">{avg}/5</span>
      <span className="h-5 w-px bg-[#d1d7d0]" aria-hidden="true" />
      <span className="whitespace-nowrap text-sm font-medium leading-none text-foreground sm:text-base">
        {count} {count === 1 ? "review" : "reviews"}
      </span>
    </div>
  );
}
