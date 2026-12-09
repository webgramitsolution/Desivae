import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/products/ProductCard";

type ProductRow = Parameters<typeof ProductCard>[0]["product"];

// tag: null = newest active products
const TABS: { label: string; tag: string[] | null; badge?: string }[] = [
  { label: "Trending", tag: null },
  { label: "Best Sellers", tag: ["bestseller", "Bestseller", "BESTSELLER", "best-seller"], badge: "Best Seller" },
  { label: "Mega Saver Packs", tag: ["mega saver packs", "Mega Saver Packs", "mega-saver-packs"] },
];

export function HomeProductTabs() {
  const [active, setActive] = useState(0);
  const [products, setProducts] = useState<ProductRow[] | null>(null);

  useEffect(() => {
    let mounted = true;
    setProducts(null);
    let query = supabase
      .from("products")
      .select("id, name, slug, images, guest_price, retail_price, shop_price, regular_price, has_variations")
      .eq("is_active", true);
    const tag = TABS[active]!.tag;
    if (tag) query = query.overlaps("tags", tag);
    query
      .order("created_at", { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (mounted) setProducts((data as unknown as ProductRow[]) || []);
      });
    return () => {
      mounted = false;
    };
  }, [active]);

  return (
    <section className="py-6 sm:py-8">
      <div className="container mx-auto px-3 sm:px-4">
        <div role="tablist" className="mb-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t, i) => (
            <button
              key={t.label}
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors ${
                i === active ? "border-black bg-black font-medium text-white" : "border-border bg-white text-foreground hover:border-black"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {products === null
            ? [...Array(5)].map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="aspect-square rounded-lg" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))
            : products.map((p, i) => <ProductCard key={p.id} product={p} index={i} badge={TABS[active]!.badge} />)}
        </div>
        {products?.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No products in this collection yet.</p>}
      </div>
    </section>
  );
}
