import { supabase } from "@/integrations/supabase/client";

export interface ReviewStats { avg: number; count: number }
export interface VariationRow { id: string; product_id: string; size: string | null; guest_price: number | null; retail_price: number | null; regular_price: number | null }

let stats: Promise<Map<string, ReviewStats>> | null = null;

/** Star rating of one product; all cards share a single request. */
export async function reviewStatsFor(productId: string): Promise<ReviewStats> {
  stats ??= Promise.resolve(supabase.rpc("list_product_review_stats" as never, {} as never, { get: true })).then(({ data, error }) => {
    if (error) { stats = null; return new Map(); } // let the next card retry
    const rows = (data ?? []) as unknown as { product_id: string; avg_rating: number; review_count: number }[];
    return new Map(rows.map((r) => [r.product_id, { avg: Number(r.avg_rating), count: Number(r.review_count) }]));
  });
  return (await stats).get(productId) ?? { avg: 0, count: 0 };
}

let queue: { id: string; done: (rows: VariationRow[]) => void }[] = [];

/** Active variations of one product; cards that appear together are read in one request. */
export function variationsFor(productId: string): Promise<VariationRow[]> {
  return new Promise((done) => {
    if (queue.length === 0) setTimeout(flush, 0);
    queue.push({ id: productId, done });
  });
}

async function flush() {
  const waiting = queue;
  queue = [];
  const ids = [...new Set(waiting.map((w) => w.id))];
  for (let i = 0; i < ids.length; i += 50) { // 50 ids keep the URL short
    const part = ids.slice(i, i + 50);
    void supabase
      .from("product_variations")
      .select("id, product_id, size, guest_price, retail_price, regular_price")
      .in("product_id", part)
      .eq("is_active", true)
      .then(({ data }) => {
        const rows = (data ?? []) as unknown as VariationRow[];
        for (const w of waiting) if (part.includes(w.id)) w.done(rows.filter((r) => r.product_id === w.id));
      });
  }
}
