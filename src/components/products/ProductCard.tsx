import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Star, Loader2 } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { usePrice } from "@/contexts/DeliveryLocationContext";
import { SignedImage } from "@/components/common/SignedImage";
import { supabase } from "@/integrations/supabase/client";
import { WishlistButton } from "@/components/products/WishlistButton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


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

  const discount = mrp > 0 && price < mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;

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
        setSizes(rows);
        if (rows.length > 0) setSelectedSizeId(rows[0]?.id || null);
      });
    return () => { cancelled = true; };
  }, [product.id, product.has_variations]);

  const startSlide = () => {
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
      className={`min-w-0 ${className}`}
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
          {images.map((src, i) => (
            <SignedImage
              key={i}
              src={src}
              alt={product.name}
              className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-500 ${i === imgIdx ? "opacity-100" : "opacity-0"}`}
            />
          ))}
          {badge && (
            <span className="absolute left-0 top-0 z-[1] rounded-[3px] bg-[#f5b70d] px-1.5 py-0.5 text-[11px] font-medium text-black sm:text-[13px]">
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

          <Link to={`/product/${product.slug}`} className="hover:underline">
            <h3 className="mb-1 line-clamp-2 min-h-[2.6em] break-words text-[13px] font-normal leading-snug text-foreground sm:text-[14px]">
              {product.name}
            </h3>
          </Link>

          <div className="min-h-[2.8em] text-[13px] sm:text-[15px]">
            {discount > 0 && (
              <span className="block text-xs text-muted-foreground line-through sm:text-[13px]">
                {formatPrice(mrp)}
              </span>
            )}
            <span className="flex items-baseline gap-1.5">
              {discount > 0 && <span className="text-[#b00b32]">-{discount}%</span>}
              <span className="font-semibold text-foreground">{formatPrice(price)}</span>
            </span>
          </div>

          <div className="mt-auto space-y-2 pt-2">
            {sizes.length > 0 && (
              // compact list (about 8 rows, then scrolls) instead of the browser's full-height native list
              <Select value={selectedSizeId ?? undefined} onValueChange={setSelectedSizeId}>
                <SelectTrigger
                  aria-label={`Size for ${product.name}`}
                  className="h-9 w-full rounded-[7px] border-border bg-white px-2 text-left text-xs text-foreground focus:ring-0 focus:ring-offset-0 data-[state=open]:border-foreground sm:text-[13px] [&>span]:truncate"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {sizes.map((v) => (
                    <SelectItem key={v.id} value={v.id} className="py-1.5 text-xs sm:text-[13px]">
                      {v.size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isAdding}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[7px] border border-black bg-white text-[11px] font-semibold uppercase text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs"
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
