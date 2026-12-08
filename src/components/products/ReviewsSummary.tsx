import { useState, useEffect } from "react";
import { Star, StarHalf } from "lucide-react";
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

  // Same rounding as the reference: .3–.7 shows a half star, above .7 a full one.
  const full = Math.floor(avg) + (avg % 1 > 0.7 ? 1 : 0);
  const half = avg % 1 >= 0.3 && avg % 1 <= 0.7;

  return (
    <div
      className="flex h-7 items-center overflow-hidden rounded border border-[#e2e8e1] bg-[#f3f9f2] px-2 py-0.5 font-[Inter,system-ui,sans-serif]"
      aria-label={`Rated ${avg} out of 5 from ${count} reviews`}
    >
      <div className="flex h-full items-center gap-0.5 border-r border-[#d1d7d0] pr-1">
        <div className="mr-1 flex items-center gap-0.5" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((star) =>
            star <= full ? (
              <Star key={star} className="h-4 w-4 fill-[#ffa41c] text-[#ffa41c]" />
            ) : star === full + 1 && half ? (
              <StarHalf key={star} className="h-4 w-4 fill-[#ffa41c] text-[#ffa41c]" />
            ) : (
              <Star key={star} className="h-4 w-4 text-muted-foreground" />
            ),
          )}
        </div>
        <span className="text-base font-bold leading-none text-foreground">{avg}/5</span>
      </div>
      <div className="hidden sm:block">
        <span className="whitespace-nowrap pl-2 text-sm font-medium leading-none text-foreground">
          {count} {count === 1 ? "review" : "reviews"}
        </span>
      </div>
    </div>
  );
}
