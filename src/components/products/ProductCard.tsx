import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Star, Loader2 } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { usePrice } from "@/contexts/DeliveryLocationContext";
import { SignedImage } from "@/components/common/SignedImage";
import { supabase } from "@/integrations/supabase/client";
import { WishlistButton } from "@/components/products/WishlistButton";


// Solid black ▼ on the variant dropdown (same look as distacart.com product cards)
const SELECT_ARROW = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%2710%27 viewBox=%270 0 10 10%27%3E%3Cpolygon points=%270,0 10,0 5,5%27 fill=%27%23131313%27/%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat",
  backgroundSize: "10px 10px",
  backgroundPosition: "calc(100% - 10px) 50%",
} as const;

// Shopify CDN photos are full size; ask for a card-sized copy
const cardImage = (src: string) =>
  src.startsWith("https://cdn.shopify.com/") ? `${src}${src.includes("?") ? "&" : "?"}width=600` : src;

interface ProductCardProps {
  product: {
    id: string;
    name: string;
    slug: string;
    images?: string[] | null;
    guest_price: number;
    retail_price: number;
    shop_price: number;
    regular_price: number;
    has_variations?: boolean | null;
  };
  index?: number;
  className?: string;
  /** Corner label on the image, e.g. "Best Seller" */
  badge?: string | undefined;
}

export function ProductCard({ product, index = 0, className = "", badge }: ProductCardProps) {
  const { addToCart, getQuantityInCart } = useCart();
  const formatPrice = usePrice();
  const inCart = getQuantityInCart(product.id);

  const [isAdding, setIsAdding] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);
  const [hovered, setHovered] = useState(false); // the other photos load on first hover
  const [reviewStats, setReviewStats] = useState<{ avg: number; count: number } | null>(null);
  const [sizes, setSizes] = useState<{ id: string; size: string; guest_price: number; retail_price: number; regular_price: number }[]>([]);
  const [selectedSizeId, setSelectedSizeId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const images = (product.images && product.images.length > 0 ? product.images : ["/placeholder.svg"]) as string[];

  const selectedSize = sizes.find((s) => s.id === selectedSizeId);

  const price = selectedSize
    ? (selectedSize.guest_price > 0 ? selectedSize.guest_price : selectedSize.retail_price)
    : (product.guest_price > 0 ? product.guest_price : product.retail_price);

  const mrp = selectedSize
    ? (selectedSize.regular_price > 0 ? selectedSize.regular_price : price)
    : (product.regular_price > 0 ? product.regular_price : price);

  const discount = price > 0 && mrp > 0 && price < mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;

  useEffect(() => {
    let cancelled = false;
    // Use the explicit public RPC wrapper we created
    supabase
      .rpc("get_product_review_stats", { _product_id: product.id })
      .then(({ data }) => {
        if (cancelled) return;
        const row: any = Array.isArray(data) ? data[0] : data;
        const count = Number(row?.review_count ?? 0);
        if (count === 0) {
          setReviewStats({ avg: 0, count: 0 });
        } else {
          setReviewStats({ avg: Number(row.avg_rating), count });
        }
      });
    return () => { cancelled = true; };
  }, [product.id]);

  useEffect(() => {
    if (!product.has_variations) return;
    let cancelled = false;
    supabase
      .from("product_variations")
      .select("id, size, guest_price, retail_price, regular_price")
      .eq("product_id", product.id)
      .eq("is_active", true)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const rows = (data as any[])
          .filter((v) => v.size && v.size.trim())
          .map((v) => ({
            id: v.id,
            size: v.size as string,
            guest_price: Number(v.guest_price || 0),
            retail_price: Number(v.retail_price || 0),
            regular_price: Number(v.regular_price || 0)
          }))
          .sort((a, b) => {
            const toBaseUnit = (raw: string) => {
              const match = raw.toLowerCase().trim().match(/([\d.]+)\s*(kg|g|gm|gram|l|ltr|litre|ml|pcs|piece|pc)?/);
              if (!match) return Number.MAX_SAFE_INTEGER;
              const value = Number.parseFloat(match[1] ?? "");
              const unit = match[2] ?? "";
              return value * (["kg", "l", "ltr", "litre"].includes(unit) ? 1000 : 1);
            };
            // compare option by option ("Jar / 200gm / Pack of 1"), so each option keeps its own order
            const pa = a.size.split(" / "), pb = b.size.split(" / ");
            for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
              const x = pa[i] ?? "", y = pb[i] ?? "";
              const difference = toBaseUnit(x) - toBaseUnit(y) || x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
              if (difference) return difference;
            }
            return 0;
          });
        // only priced variations can be bought; if none is priced yet, list them all
        const priced = rows.filter((v) => (v.guest_price || v.retail_price) > 0);
        const list = priced.length > 0 ? priced : rows;
        setSizes(list);
        if (list.length > 0) setSelectedSizeId(list[0]?.id || null);
      });
    return () => { cancelled = true; };
  }, [product.id, product.has_variations]);

  const startSlide = () => {
    setHovered(true);
    if (images.length <= 1 || timerRef.current) return;
    timerRef.current = window.setInterval(() => {
      setImgIdx((i) => (i + 1) % images.length);
    }, 900);
  };
  const stopSlide = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setImgIdx(0);
  };
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const handleAddToCart = async () => {
    if (isAdding) return;
    setIsAdding(true);
    try { await addToCart(product.id, 1, selectedSizeId); } finally { setIsAdding(false); }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.3, delay: index * 0.03 }}
      className={`h-full min-w-0 rounded-lg border border-border bg-white p-2 transition-shadow hover:shadow-md sm:p-3 ${className}`}
    >
      <div className="flex h-full min-w-0 flex-col bg-white">
        <div className="relative">
        <WishlistButton productId={product.id} name={product.name} className="absolute right-1.5 top-1.5 z-[2]" />
        <Link
          to={`/product/${product.slug}`}
          className="relative block aspect-square overflow-hidden rounded-lg bg-white"
          onMouseEnter={startSlide}
          onMouseLeave={stopSlide}
        >
          {(hovered ? images : images.slice(0, 1)).map((src, i) => (
            <SignedImage
              key={i}
              loading="lazy"
              src={cardImage(src)}
              alt={product.name}
              className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-500 ${i === imgIdx ? "opacity-100" : "opacity-0"}`}
            />
          ))}
          {badge && (
            <span className="absolute left-0 top-0 z-[1] rounded-[3px] bg-[#ad614b] px-1.5 py-0.5 text-[11px] font-medium text-white sm:text-[13px]">
              {badge}
            </span>
          )}
        </Link>
        </div>

        <div className="flex min-w-0 flex-grow flex-col pt-2">
          {reviewStats && reviewStats.count > 0 && (
            <div className="mb-1 flex items-center gap-0.5" aria-label={`Rated ${reviewStats.avg.toFixed(1)} out of 5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`h-3.5 w-3.5 text-black sm:h-4 sm:w-4 ${n <= Math.round(reviewStats.avg) ? "fill-black" : ""}`}
                />
              ))}
              <span className="ml-0.5 text-xs text-foreground sm:text-[13px]">({reviewStats.count})</span>
            </div>
          )}

          <Link to={`/product/${product.slug}`}>
            <h3 className="mb-1 line-clamp-2 min-h-[2.6em] break-words text-[13px] font-normal leading-snug text-foreground sm:text-[14px]">
              {product.name}
            </h3>
          </Link>

          <div className="min-h-[2.8em] text-[13px] sm:text-base">
            {discount > 0 && (
              <span className="block text-xs text-[#585858] line-through sm:text-sm">
                {formatPrice(mrp)}
              </span>
            )}
            <span className="flex items-baseline gap-1.5">
              {discount > 0 && <span className="text-[#ad614b]">-{discount}%</span>}
              <span className="font-semibold text-foreground">{formatPrice(price)}</span>
            </span>
          </div>

          <div className="mt-auto space-y-3 pt-2">
            {sizes.length > 0 && (
              // plain browser dropdown, like distacart.com; it lists only active variations (admin Status switch)
              <select
                value={selectedSizeId ?? ""}
                onChange={(e) => setSelectedSizeId(e.target.value)}
                aria-label={`Size for ${product.name}`}
                style={SELECT_ARROW}
                className="h-[30px] w-full appearance-none rounded-lg border border-[#ccc] bg-white py-0 pl-[5px] pr-7 text-[13px] text-[#020202] focus:border-foreground focus:outline-none sm:text-sm"
              >
                {sizes.map((v) => (
                  <option key={v.id} value={v.id}>{v.size}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isAdding}
              className="inline-flex h-[33px] w-full items-center justify-center gap-1.5 rounded-[7px] border border-primary bg-white text-[11px] font-semibold uppercase text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs"
            >
              {isAdding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {inCart > 0 ? `Add to cart (${inCart})` : "Add to cart"}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
