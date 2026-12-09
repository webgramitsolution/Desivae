import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/products/ProductCard";
import { ProductRail, RAIL_CARD } from "@/components/common/ProductRail";
import { SectionHeading, ViewAllLink } from "./SectionHeading";

type Product = Parameters<typeof ProductCard>[0]["product"];

interface TaggedProductSectionProps {
  title: string;
  /** Product tag to show; leave out for the newest active products */
  tag?: string;
  /** Several tags, any of which qualifies a product; pass a stable array */
  tags?: string[];
  limit?: number;
  badge?: string;
}

// Tags are typed by hand in the admin, so match the common spellings of one tag
const tagVariants = (tag: string) => {
  const base = tag.trim();
  const lower = base.toLowerCase();
  const title = lower.replace(/\b\w/g, (c) => c.toUpperCase());
  return Array.from(new Set([base, lower, base.toUpperCase(), title, lower.replace(/\s+/g, "-"), lower.replace(/\s+/g, "_")]));
};

export function TaggedProductSection({ title, tag, tags, limit = 12, badge }: TaggedProductSectionProps) {
  const [products, setProducts] = useState<Product[] | null>(null);

  useEffect(() => {
    let mounted = true;
    let query = supabase
      .from("products")
      .select("id, name, slug, images, guest_price, retail_price, shop_price, regular_price, has_variations")
      .eq("is_active", true);
    const wanted = [...(tags || []), ...(tag ? [tag] : [])];
    if (wanted.length) query = query.overlaps("tags", wanted.flatMap(tagVariants));
    query
      .order("created_at", { ascending: false })
      .limit(limit)
      .then(({ data }) => {
        if (mounted) setProducts((data as unknown as Product[]) || []);
      });
    return () => {
      mounted = false;
    };
  }, [tag, tags, limit]);

  if (products?.length === 0) return null;

  return (
    <section className="py-4 sm:py-6">
      <div className="container mx-auto px-3 sm:px-4">
        <SectionHeading title={title} action={<ViewAllLink />} />
        <ProductRail>
          {products === null
            ? [...Array(6)].map((_, i) => (
                <div key={i} className={`${RAIL_CARD} space-y-2`}>
                  <Skeleton className="aspect-square rounded" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              ))
            : products.map((product, idx) => (
                <ProductCard key={product.id} product={product} index={idx} badge={badge} className={RAIL_CARD} />
              ))}
        </ProductRail>
      </div>
    </section>
  );
}
