import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SignedImage } from "@/components/common/SignedImage";

const isExternalHref = (href: string) => /^(https?:)?\/\//i.test(href) || /^(mailto:|tel:|whatsapp:)/i.test(href);

interface HomeCategory {
  id: string;
  name: string;
  slug: string;
  image_url: string | null;
  ribbon_label: string | null;
}

interface ShopAllSettings {
  image_url?: string;
  ribbon_label?: string;
}

const DEFAULT_SHOP_ALL_IMAGE = "/cdn/categories/shop-all.webp";

interface PromoBannersProps {
  onFetchStatus?: (status: string) => void;
}

function CardLink({
  to,
  className,
  children,
  ariaLabel,
}: {
  to?: string | null;
  className?: string;
  children: React.ReactNode;
  ariaLabel?: string;
}) {
  const href = to?.trim() || "/products";
  if (isExternalHref(href)) {
    return (
      <a href={href} className={className} aria-label={ariaLabel} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link to={href} className={className} aria-label={ariaLabel}>
      {children}
    </Link>
  );
}

function CategoryRibbon({ title }: { title: string }) {
  return (
    <div className="promo-category-ribbon" aria-hidden="true">
      <span>{title}</span>
    </div>
  );
}

/** Round category picture with its ribbon label; used on the home page and for sub-categories on category pages. */
export function CategoryCircle({ name, label, imageUrl, eager = false }: { name: string; label?: string | null; imageUrl: string | null; eager?: boolean }) {
  return (
    <div className="relative aspect-square transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
      <div className="h-full w-full overflow-hidden rounded-full border-[1.5px] border-[#a89cf0] bg-white shadow-[0_2px_8px_rgb(90_75_199/0.12)]">
        <SignedImage
          src={imageUrl}
          alt={name}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          sizes="(max-width: 639px) 30vw, (max-width: 1023px) 118px, 9vw"
          className="h-full w-full object-cover object-center"
        />
      </div>
      <CategoryRibbon title={label?.trim() || name} />
    </div>
  );
}

export const PromoBanners = ({ onFetchStatus }: PromoBannersProps) => {
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [hasOverflow, setHasOverflow] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  const isInteractingRef = useRef(false);

  useEffect(() => {
    (async () => {
      onFetchStatus?.("loading");
      const [categoryResult, shopAllResult] = await Promise.all([
        supabase
          .from("categories")
          .select("id, name, slug, image_url, ribbon_label")
          .eq("is_active", true)
          .eq("show_on_home", true)
          .is("parent_id", null)
          .order("sort_order", { ascending: true })
          .order("created_at"),
        supabase
          .from("site_settings")
          .select("value")
          .eq("key", "shop_all_category")
          .maybeSingle(),
      ]);
      if (categoryResult.error) {
        onFetchStatus?.("error");
        return;
      }
      const rows = ((categoryResult.data || []) as HomeCategory[]);
      // Only real categories (Admin → Categories, "Show in Shop By Category"); nothing to show without them.
      if (rows.length === 0) {
        setCategories([]);
        onFetchStatus?.("success");
        return;
      }
      const shopAll = (shopAllResult.data?.value || {}) as ShopAllSettings;
      setCategories([
        {
          id: "shop-all",
          name: "Shop All",
          slug: "",
          image_url: shopAll.image_url?.trim() || DEFAULT_SHOP_ALL_IMAGE,
          ribbon_label: shopAll.ribbon_label?.trim() || "Shop All",
        },
        ...rows,
      ]);
      onFetchStatus?.("success");
    })();
  }, [onFetchStatus]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    const updateOverflow = () => setHasOverflow(rail.scrollWidth > rail.clientWidth + 2);
    updateOverflow();

    const resizeObserver = new ResizeObserver(updateOverflow);
    resizeObserver.observe(rail);
    Array.from(rail.children).forEach((child) => resizeObserver.observe(child));

    return () => resizeObserver.disconnect();
  }, [categories.length]);

  useEffect(() => {
    const rail = railRef.current;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!rail || !hasOverflow || prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      if (isInteractingRef.current) return;
      const firstCard = rail.firstElementChild as HTMLElement | null;
      if (!firstCard) return;

      const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 0;
      const step = firstCard.offsetWidth + gap;
      const maxScroll = rail.scrollWidth - rail.clientWidth;
      const next = rail.scrollLeft + step;
      rail.scrollTo({ left: next >= maxScroll - 2 ? 0 : next, behavior: "smooth" });
    }, 3500);

    return () => window.clearInterval(timer);
  }, [hasOverflow, categories.length]);

  if (categories.length === 0) return null;

  return (
    <section className="w-full overflow-hidden bg-promo-category sm:py-[8px] sm:pb-[10px] lg:py-0">
      <div className="w-full sm:py-2 lg:py-0">
        <div
          ref={railRef}
          aria-label="Shop by category"
          style={{ "--n": Math.min(categories.length, 12) } as React.CSSProperties}
          onPointerDown={() => { isInteractingRef.current = true; }}
          onPointerUp={() => { isInteractingRef.current = false; }}
          onPointerCancel={() => { isInteractingRef.current = false; }}
          onPointerLeave={() => { isInteractingRef.current = false; }}
          onFocusCapture={() => { isInteractingRef.current = true; }}
          onBlurCapture={() => { isInteractingRef.current = false; }}
          className={`flex snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto scroll-smooth px-3 py-2 sm:scroll-px-4 sm:py-4 sm:gap-4 sm:px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:gap-5 lg:overflow-visible lg:px-4 lg:py-4 ${hasOverflow ? "justify-start" : "justify-center"}`}
        >
          {categories.map((category, i) => (
            <CardLink
              key={category.id}
              to={category.slug ? `/products?category=${encodeURIComponent(category.slug)}` : "/products"}
              ariaLabel={category.name}
              className={`group relative block w-[calc((100%-2rem)/5)] shrink-0 snap-start${i >= 12 ? " lg:hidden" : ""} no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 sm:w-[118px] lg:w-[calc((100%_-_(var(--n)_-_1)_*_1.25rem)_/_var(--n))] lg:max-w-[170px]`}
            >
              <CategoryCircle name={category.name} label={category.ribbon_label} imageUrl={category.image_url} eager={i < 2} />
            </CardLink>
          ))}
        </div>
      </div>
    </section>
  );
};
