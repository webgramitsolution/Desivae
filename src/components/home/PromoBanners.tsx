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

const DEFAULT_SHOP_ALL_IMAGE = "https://ik.imagekit.io/desivae/shop%20All.png?updatedAt=1791171289075";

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
      <svg viewBox="0 0 100 24" preserveAspectRatio="none">
        <path d="M 6 12 L 0 0 L 100 0 L 94 12 L 100 24 L 0 24 Z" fill="currentColor" />
        <line x1="8" y1="4" x2="92" y2="4" stroke="hsl(var(--accent-foreground))" strokeWidth="0.8" strokeOpacity="0.8" />
        <line x1="8" y1="20" x2="92" y2="20" stroke="hsl(var(--accent-foreground))" strokeWidth="0.8" strokeOpacity="0.8" />
      </svg>
      <span>{title}</span>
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
          className={`flex snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto scroll-smooth px-3 py-2 sm:scroll-px-4 sm:py-4 sm:gap-4 sm:px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:container lg:gap-5 lg:overflow-visible lg:px-4 lg:py-3 ${hasOverflow ? "justify-start" : "justify-center"}`}
        >
          {categories.map((category, i) => (
            <CardLink
              key={category.id}
              to={category.slug ? `/products?category=${encodeURIComponent(category.slug)}` : "/products"}
              ariaLabel={category.name}
              className={`group relative block w-[calc((100%-2rem)/5)] shrink-0 snap-start${i >= 12 ? " lg:hidden" : ""} no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 sm:w-[118px] lg:w-[calc((100%_-_(var(--n)_-_1)_*_1.25rem)_/_var(--n))] lg:max-w-[140px]`}
            >
              <div className="relative aspect-square transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
                <div className="h-full w-full overflow-hidden rounded-full border-2 border-accent/30 bg-muted shadow-sm">
                <SignedImage
                  src={category.image_url}
                  alt={category.name}
                  loading={i < 2 ? "eager" : "lazy"}
                  decoding="async"
                  sizes="(max-width: 639px) 20vw, (max-width: 1023px) 118px, 9vw"
                  className="h-full w-full object-cover object-center"
                />
                </div>
                <CategoryRibbon title={category.ribbon_label?.trim() || category.name} />
              </div>
            </CardLink>
          ))}
        </div>
      </div>
    </section>
  );
};
