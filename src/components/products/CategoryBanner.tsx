import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Baby, BookOpen, Cookie, Flame, Lamp, Leaf, PawPrint, Shirt, ShoppingBag, Sofa, Sparkles, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SignedImage } from "@/components/common/SignedImage";
import { usePrice } from "@/contexts/DeliveryLocationContext";

export interface BannerSlide {
  key: string;
  title: string;
  subtitle: string;
  href: string;
  /** inCategory() filter: the newest products of the category are pictured on the slide */
  categoryFilter: string;
  /** Top-level category slug that picks the colour */
  artSlug: string;
  /** Wide banner uploaded in Admin → Categories; shown as-is instead of the composed slide */
  image?: string | null;
  /** Category picture, shown while the category has no products to picture */
  photo?: string | null;
}

interface Pic {
  name: string;
  image: string;
  price: number;
  regular: number;
}

interface Coupon {
  code: string;
  discount_type: string;
  discount_value: number;
}

// Fallback icon per top-level category
const ART: Record<string, LucideIcon> = {
  "food-and-snacks": Cookie,
  clothing: Shirt,
  "skincare-and-beauty": Sparkles,
  "home-decor-and-kitchen": Lamp,
  spirituality: Flame,
  "baby-and-kids": Baby,
  "home-furnishing": Sofa,
  books: BookOpen,
  "pet-care": PawPrint,
  wellness: Leaf,
  welness: Leaf,
};
// Scene photo per top-level category, only used until the category has products to picture
const SCENE: Record<string, string> = {
  "pet-care": "/cdn/banners/pet-care.webp",
  books: "/cdn/banners/books.webp",
};
const DEFAULT_ART: LucideIcon = ShoppingBag;

// Product tiles sized by the banner height. Index 0 is the main tile (front, centre); 1 sits behind on
// the left (desktop only), 2 behind on the right (tablet and up). Phones show the main tile alone.
const TILE = "relative aspect-square shrink-0 overflow-hidden rounded-xl bg-white p-1.5 shadow-[0_18px_40px_-18px_rgba(38,56,47,0.55)] sm:rounded-2xl sm:p-2.5";
const TILE_STYLE = ["z-[2] h-[80%]", "z-[1] -mr-6 hidden h-[58%] -rotate-6 lg:block", "z-[1] -ml-6 hidden h-[58%] rotate-6 sm:block"];
const TILE_ORDER = [1, 0, 2];

// Shopify serves any width; ask for a sharp but light copy
const sized = (url: string) => (/cdn\.shopify\.com/.test(url) ? `${url}${url.includes("?") ? "&" : "?"}width=700` : url);

/** Home-slider style banner for category pages: headline and offer on the left, real product photos on the right. */
export function CategoryBanner({ slides, couponCategoryId }: { slides: BannerSlide[]; couponCategoryId: string | null }) {
  const formatPrice = usePrice();
  const [pics, setPics] = useState<Record<string, Pic[]> | null>(null);
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [active, setActive] = useState(0);
  const slideKey = slides.map((s) => s.key).join("|");

  useEffect(() => {
    let mounted = true;
    setPics(null);
    setActive(0);
    Promise.all(
      slides.map((s) =>
        supabase
          .from("products")
          .select("name, images, guest_price, regular_price, category:categories!inner(id)")
          .eq("is_active", true)
          .or(s.categoryFilter, { referencedTable: "category" })
          .not("images", "is", null)
          .order("created_at", { ascending: false })
          .limit(3)
          .then(({ data }) => [
            s.key,
            ((data as unknown as { name: string; images: string[] | null; guest_price: number; regular_price: number }[] | null) || [])
              .filter((p) => p.images?.[0])
              .map((p) => ({ name: p.name, image: sized(p.images![0]!), price: Number(p.guest_price), regular: Number(p.regular_price) })),
          ] as const),
      ),
    ).then((rows) => {
      if (mounted) setPics(Object.fromEntries(rows));
    });
    return () => {
      mounted = false;
    };
    // slideKey stands in for slides: a new array with the same slides must not refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slideKey]);

  useEffect(() => {
    let mounted = true;
    supabase.rpc("list_public_coupons" as never, { _category_id: couponCategoryId } as never).then(({ data }) => {
      if (mounted) setCoupon(((Array.isArray(data) ? data : []) as Coupon[])[0] ?? null);
    });
    return () => {
      mounted = false;
    };
  }, [couponCategoryId]);

  // Slides with nothing to picture are skipped; if none have pictures, the first one shows its category picture (or icon)
  const visible = pics ? slides.filter((s) => s.image || pics[s.key]?.length) : [];
  const shown = pics && visible.length === 0 ? slides.slice(0, 1) : visible;

  useEffect(() => {
    if (shown.length < 2) return;
    const t = window.setInterval(() => setActive((i) => (i + 1) % shown.length), 4000);
    return () => window.clearInterval(t);
  }, [shown.length]);

  const BOX = "relative h-[160px] overflow-hidden rounded-2xl sm:h-[200px] md:h-[220px] lg:h-[260px]";
  if (!pics) return <div className={`${BOX} animate-pulse bg-muted`} aria-hidden="true" />;
  if (shown.length === 0) return null;

  const slide = shown[Math.min(active, shown.length - 1)]!;
  const Icon = ART[slide.artSlug] || DEFAULT_ART;
  const items = pics[slide.key] || [];
  const scene = items.length === 0 ? SCENE[slide.artSlug] : undefined;
  const bestDeal = Math.max(0, ...items.map((p) => (p.regular > p.price ? Math.round((1 - p.price / p.regular) * 100) : 0)));
  const couponOff = coupon
    ? coupon.discount_type === "percentage"
      ? `${coupon.discount_value}% OFF`
      : `${formatPrice(Number(coupon.discount_value))} OFF`
    : null;

  return (
    <div className={BOX} style={{ background: "linear-gradient(110deg, #f7f5ef 0%, #e4e8df 100%)" }}>
      <AnimatePresence initial={false}>
        <motion.div
          key={slide.key}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="absolute inset-0"
        >
          <Link to={slide.href} aria-label={slide.title} className="block h-full">
            {slide.image ? (
              <SignedImage src={slide.image} alt={slide.title} className="h-full w-full object-cover" />
            ) : (
              <div className="relative grid h-full grid-cols-[1.15fr_1fr]">
                {scene && (
                  <SignedImage
                    src={scene}
                    alt=""
                    className="absolute inset-y-0 right-0 h-full w-[58%] object-cover object-[50%_65%] [mask-image:linear-gradient(to_right,transparent,#000_35%)] [-webkit-mask-image:linear-gradient(to_right,transparent,#000_35%)]"
                  />
                )}
                <div className="relative z-10 flex min-w-0 flex-col justify-center pl-4 pr-1 sm:pl-10 lg:pl-14">
                  <p className="line-clamp-2 text-sm font-extrabold leading-tight tracking-tight text-[#26382f] sm:text-2xl lg:text-4xl">
                    {slide.title}
                  </p>
                  {(couponOff || bestDeal >= 5) && (
                    <>
                      <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-[#26382f] sm:mt-2.5 sm:text-xs">
                        {couponOff ? "Flat" : "Up to"}
                      </p>
                      <p className="text-xl font-extrabold leading-none text-[#ad614b] sm:text-4xl lg:text-5xl">
                        {couponOff || `${bestDeal}% OFF`}
                      </p>
                    </>
                  )}
                  <p className="mt-2 line-clamp-2 hidden max-w-md text-sm text-[#56645c] [text-wrap:balance] md:block lg:text-base">{slide.subtitle}</p>
                  {coupon && (
                    <span className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-md border border-dashed border-[#26382f]/50 bg-white/60 px-2 py-1 text-[10px] font-semibold text-[#26382f] sm:mt-3 sm:px-3 sm:text-sm">
                      Use Code:
                      <span className="rounded bg-[#26382f] px-1.5 py-0.5 font-bold tracking-wide text-white sm:px-2">{coupon.code}</span>
                    </span>
                  )}
                </div>

                <div className={scene ? "hidden" : "relative"} aria-hidden="true">
                  <span className="absolute left-1/2 top-1/2 aspect-square h-[115%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/45" />
                  {items.length > 0 ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                      {TILE_ORDER.filter((i) => items[i]).map((i) => (
                        <span key={items[i]!.image} className={`${TILE} ${TILE_STYLE[i]}`}>
                          <SignedImage src={items[i]!.image} alt="" loading={active === 0 ? "eager" : "lazy"} className="h-full w-full object-contain" />
                        </span>
                      ))}
                    </div>
                  ) : slide.photo ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className={`${TILE} ${TILE_STYLE[0]}`}>
                        <SignedImage src={slide.photo} alt="" className="h-full w-full rounded-lg object-cover" />
                      </span>
                    </div>
                  ) : (
                    <span className="absolute left-1/2 top-1/2 flex aspect-square h-[70%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/70">
                      <Icon className="h-12 w-12 sm:h-16 sm:w-16" style={{ color: "#26382f" }} strokeWidth={1.25} />
                    </span>
                  )}
                </div>
              </div>
            )}
          </Link>
        </motion.div>
      </AnimatePresence>

      {shown.length > 1 && (
        <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
          {shown.map((s, i) => (
            <button
              key={s.key}
              type="button"
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === active}
              onClick={() => setActive(i)}
              className={`h-2 w-2 rounded-full border border-white transition-colors duration-300 ${i === active ? "bg-[#26382f]" : "bg-white/70 hover:bg-white"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
