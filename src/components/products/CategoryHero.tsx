import { Cookie, Shirt, Sparkles, Tag, Lamp, Flame, Footprints, Gem, Leaf, ShoppingBag, type LucideIcon } from "lucide-react";
import { SignedImage } from "@/components/common/SignedImage";
import { ProductCoupons } from "@/components/products/ProductCoupons";

// Vector artwork per top-level category: an icon and a hue, so the banner is sharp at any size.
const ART: Record<string, [LucideIcon, number]> = {
  "food-and-snacks": [Cookie, 28],
  clothing: [Shirt, 215],
  "skincare-and-beauty": [Sparkles, 335],
  "shop-by-brands": [Tag, 250],
  "home-decor-and-kitchen": [Lamp, 165],
  spirituality: [Flame, 18],
  footwear: [Footprints, 195],
  "bridal-wear": [Gem, 350],
  wellness: [Leaf, 140],
  welness: [Leaf, 140],
};
const DEFAULT_ART: [LucideIcon, number] = [ShoppingBag, 246];

interface CategoryHeroProps {
  title: string;
  description: string;
  /** Slug of the top-level category that decides the artwork */
  artSlug?: string | undefined;
  /** Wide banner uploaded in Admin → Categories; replaces the vector artwork */
  bannerImage?: string | null | undefined;
  /** Shows this category's coupons under the text */
  categoryId?: string | null | undefined;
  /** Page heading on category pages; the all-products page keeps its own hidden h1 */
  as?: "h1" | "p";
}

export function CategoryHero({ title, description, artSlug, bannerImage, categoryId, as: Heading = "h1" }: CategoryHeroProps) {
  const [Icon, hue] = (artSlug && ART[artSlug]) || DEFAULT_ART;

  return (
    <div
      className="mb-6 grid overflow-hidden rounded-2xl md:grid-cols-[1.1fr_1fr]"
      style={{ background: `linear-gradient(120deg, hsl(${hue} 60% 97%), hsl(${hue} 55% 92%))` }}
    >
      <div className="order-2 flex flex-col justify-center p-5 sm:p-8 md:order-1 lg:p-12">
        <Heading className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-5xl">{title}</Heading>
        <p className="mt-3 max-w-md text-sm text-muted-foreground sm:text-base">{description}</p>
        {categoryId && (
          <div className="mt-5 max-w-lg">
            <ProductCoupons categoryId={categoryId} />
          </div>
        )}
      </div>

      {bannerImage ? (
        <div className="order-1 h-[180px] sm:h-[240px] md:order-2 md:h-full md:min-h-[300px]">
          <SignedImage src={bannerImage} alt={title} className="h-full w-full object-cover" />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="relative order-1 flex h-[170px] items-center justify-center overflow-hidden sm:h-[220px] md:order-2 md:h-auto md:min-h-[300px]"
          style={{ background: `linear-gradient(135deg, hsl(${hue} 62% 62%), hsl(${(hue + 30) % 360} 58% 48%))` }}
        >
          {/* Concentric rings and a soft highlight behind the icon */}
          {[520, 380, 250].map((size) => (
            <span
              key={size}
              className="absolute rounded-full border border-white/25"
              style={{ width: size, height: size }}
            />
          ))}
          <span className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/15 blur-2xl" />
          <span className="relative flex h-28 w-28 items-center justify-center rounded-full bg-white/20 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.45)] ring-1 ring-white/40 backdrop-blur-sm sm:h-36 sm:w-36">
            <Icon className="h-14 w-14 text-white sm:h-[72px] sm:w-[72px]" strokeWidth={1.25} />
          </span>
        </div>
      )}
    </div>
  );
}
