import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { inCategory } from "@/lib/categoryTree";
import { ProductCard } from "@/components/products/ProductCard";
import { SignedImage } from "@/components/common/SignedImage";
import { ProductRail, RAIL_CARD } from "@/components/common/ProductRail";
import { SectionHeading, ViewAllLink } from "./SectionHeading";

type ProductRow = Parameters<typeof ProductCard>[0]["product"] & { brand_id: string | null };

interface Category {
  id: string;
  name: string;
  slug: string;
  image_url: string | null;
  parent_id: string | null;
}

interface Brand {
  id: string;
  name: string;
  logo_url: string | null;
}

const categoryHref = (slug: string) => `/products?category=${encodeURIComponent(slug)}`;
const EMPTY: Category[] = [];

function CategoryTile({ category }: { category: Category }) {
  return (
    <Link to={categoryHref(category.slug)} className="group rounded-lg bg-accent/10 p-1.5 text-center transition-shadow hover:shadow-md sm:p-2">
      <div className="aspect-square overflow-hidden rounded-md bg-white">
        {category.image_url && (
          <SignedImage
            src={category.image_url}
            alt={category.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
      </div>
      <p className="mt-1.5 truncate text-[11px] font-semibold text-foreground sm:mt-2 sm:text-sm">{category.name}</p>
      <p className="hidden text-xs text-muted-foreground sm:block">Explore Now</p>
    </Link>
  );
}

function CategorySection({ category, subs, brands }: { category: Category; subs: Category[]; brands: Map<string, Brand> }) {
  const [products, setProducts] = useState<ProductRow[]>([]);

  useEffect(() => {
    let mounted = true;
    supabase
      .from("products")
      .select("id, name, slug, images, guest_price, retail_price, shop_price, regular_price, has_variations, brand_id, category:categories!inner(id)")
      .eq("is_active", true)
      .or(inCategory(subs, category.id), { referencedTable: "category" })
      .order("created_at", { ascending: false })
      .limit(60) // the rail shows 12; the rest are read so every brand of the section can be listed
      .then(({ data }) => {
        if (mounted) setProducts((data as unknown as ProductRow[]) || []);
      });
    return () => {
      mounted = false;
    };
  }, [category.id, subs]);

  // A category with no products has nothing to sell on the home page
  if (products.length === 0) return null;

  const tiles = subs.filter((s) => s.image_url).slice(0, 4);
  const topBrands = Array.from(new Set(products.map((p) => p.brand_id)))
    .map((id) => (id ? brands.get(id) : undefined))
    .filter((b): b is Brand => !!b)
    .slice(0, tiles.length ? 10 : 12);
  const hasTop = topBrands.length > 0 || tiles.length > 0;

  return (
    <section className="py-4 sm:py-6">
      <div className="container mx-auto px-3 sm:px-4">
        <SectionHeading title={category.name} action={<ViewAllLink to={categoryHref(category.slug)} />} />

        {hasTop && (
          <div className="flex flex-col gap-3 rounded-t-lg bg-muted p-2 pb-0 sm:gap-5 sm:p-4 sm:pb-0 lg:flex-row">
            {topBrands.length > 0 && (
              <div className="flex min-w-0 flex-1 flex-col rounded-lg bg-white p-3 sm:p-4">
                <h3 className="mb-3 text-sm font-semibold text-foreground">Top Brands</h3>
                <div className="scrollbar-hide my-auto flex gap-3 overflow-x-auto sm:gap-4 lg:justify-around">
                  {topBrands.map((b) => (
                    <Link key={b.id} to={`/products?brand=${b.id}`} className="group w-16 shrink-0 text-center sm:w-20 lg:w-auto lg:min-w-0 lg:max-w-32 lg:flex-1">
                      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-full border border-border bg-white">
                        {b.logo_url ? (
                          <SignedImage src={b.logo_url} alt={b.name} loading="lazy" className="h-full w-full object-contain" />
                        ) : (
                          <span className="text-lg font-semibold text-muted-foreground">{b.name.charAt(0)}</span>
                        )}
                      </div>
                      <p className="mt-1.5 truncate text-xs text-foreground group-hover:underline">{b.name}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {tiles.length > 0 && (
              <div className="grid grid-cols-4 gap-2 sm:gap-4 lg:flex lg:shrink-0 lg:[&>*]:w-36">
                {tiles.map((s) => (
                  <CategoryTile key={s.id} category={s} />
                ))}
              </div>
            )}
          </div>
        )}

        <ProductRail className={hasTop ? "rounded-t-none" : ""}>
          {products.slice(0, 12).map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} className={RAIL_CARD} />
          ))}
        </ProductRail>
      </div>
    </section>
  );
}

/** One section per active top-level category: top brands, sub-category tiles and a product rail. */
export function CategorySections() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Map<string, Brand>>(new Map());

  useEffect(() => {
    let mounted = true;
    Promise.all([
      supabase
        .from("categories")
        .select("id, name, slug, image_url, parent_id")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at"),
      supabase.from("brands").select("id, name, logo_url").eq("is_active", true),
    ]).then(([cats, brs]) => {
      if (!mounted) return;
      setCategories((cats.data as Category[] | null) || []);
      setBrands(new Map(((brs.data as Brand[] | null) || []).map((b) => [b.id, b])));
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Memoised so each section's product fetch does not re-run on unrelated renders
  const subsByParent = useMemo(() => {
    const map = new Map<string, Category[]>();
    for (const c of categories) {
      if (c.parent_id) map.set(c.parent_id, [...(map.get(c.parent_id) || []), c]);
    }
    return map;
  }, [categories]);

  return (
    <>
      {categories
        .filter((c) => !c.parent_id)
        .map((c) => (
          <CategorySection key={c.id} category={c} subs={subsByParent.get(c.id) || EMPTY} brands={brands} />
        ))}
    </>
  );
}

/** Tile grid of sub-categories (top-level ones when there are none): 8 × 2 on computers, 12 tiles on smaller screens. */
export function PopularCategories() {
  const [tiles, setTiles] = useState<Category[]>([]);

  useEffect(() => {
    let mounted = true;
    supabase
      .from("categories")
      .select("id, name, slug, image_url, parent_id")
      .eq("is_active", true)
      .not("image_url", "is", null)
      .order("sort_order", { ascending: true })
      .then(({ data }) => {
        if (!mounted) return;
        const rows = (data as Category[] | null) || [];
        const subs = rows.filter((c) => c.parent_id);
        setTiles((subs.length ? subs : rows).slice(0, 16));
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (tiles.length === 0) return null;

  return (
    <section className="pb-4 pt-[11px] sm:py-6">
      <div className="container mx-auto px-3 sm:px-4">
        <SectionHeading title="Popular Categories" action={<ViewAllLink />} />
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-4 lg:grid-cols-8 [&>*:nth-child(n+13)]:hidden lg:[&>*:nth-child(n+13)]:block">
          {tiles.map((c) => (
            <CategoryTile key={c.id} category={c} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** "Shop by Brands": active brands as name tiles (logo when one is set in Admin → Brands). */
export function TopBrands() {
  const [brands, setBrands] = useState<Brand[]>([]);

  useEffect(() => {
    let mounted = true;
    supabase
      .from("brands")
      .select("id, name, logo_url")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name")
      .limit(18)
      .then(({ data }) => {
        if (mounted) setBrands((data as Brand[] | null) || []);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (brands.length === 0) return null;

  return (
    <section className="py-4 sm:py-6">
      <div className="container mx-auto px-3 sm:px-4">
        <SectionHeading title="Shop by Brands" />
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted p-2 sm:grid-cols-6 sm:gap-3 sm:p-4 lg:grid-cols-9">
          {brands.map((b) => (
            <Link
              key={b.id}
              to={`/products?brand=${b.id}`}
              className="overflow-hidden rounded-lg bg-white pb-2 text-center transition-shadow hover:shadow-md"
            >
              {b.logo_url && (
                <SignedImage src={b.logo_url} alt="" loading="lazy" className="mx-auto h-20 w-full object-contain" />
              )}
              <p className="mt-1 truncate px-2 text-xs text-foreground">{b.name}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
