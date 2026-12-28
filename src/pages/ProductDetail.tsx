import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Minus, Plus, ChevronRight, ShoppingCart, X, ChevronLeft, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Store promises under the buy box, each a 24px line icon. */
const TRUST_BADGES = [
  [<><circle cx="12" cy="12" r="10" /><path d="m7 9 3.5 3.5 2-2L17 15" /><path d="M13.5 15H17v-3.5" /></>, "Lowest Price Or we match it + 5% discount"],
  [<><circle cx="12" cy="12" r="10" /><path d="M12 7v5H8" /></>, "On-Time Delivery Or we credit $5 extra"],
  [<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M10.5 11H8.75a1.25 1.25 0 0 0 0 2.5h1a1.25 1.25 0 0 1 0 2.5H7.5M9.25 10v1M9.25 16v1" /><path d="M13.5 13.5h3M13.5 17h3" /></>, "No Extra Customs Duties Or we credit $5 extra"],
  [<><rect x="8" y="2" width="8" height="8" rx="1.5" /><path d="M11 4.5h2" /><path d="M2 15h3l3.5-1.5H13a1.5 1.5 0 0 1 0 3H9.5" /><path d="M13 16.5h2.5l4.3-3a1.5 1.5 0 0 1 1.9 2.3L16 20.5H5H2" /></>, "Guaranteed premium quality & authenticity"],
  [<><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><circle cx="12" cy="12" r="3.5" /><path d="m10.6 12 1 1 1.8-1.8" /></>, "SSL-secured transactions"],
] as const;
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { COUNTRIES, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { WishlistButton } from "@/components/products/WishlistButton";
import { RelatedProducts } from "@/components/products/RelatedProducts";
import { ReviewsSummary } from "@/components/products/ReviewsSummary";
import { ProductCoupons } from "@/components/products/ProductCoupons";
import { PostcodeForm } from "@/components/location/PostcodeForm";
import { CustomerReviews, type ReviewStats } from "@/components/products/CustomerReviews";
import { SEOHead, SchemaGenerators } from "@/components/SEOHead";
import { SignedImage } from "@/components/common/SignedImage";
import { FormattedProductText } from "@/components/products/FormattedProductText";
import { FrequentlyBoughtTogether } from "@/components/products/FrequentlyBoughtTogether";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";


interface Attribute {
  name: string;
  values: string[];
  usedForVariations: boolean;
  visibleOnProduct: boolean;
  existingAttributeId?: string;
}

// Natural, unit-aware order for option values: 200gm < 375gm < 1kg, "Pack of 2" < "Pack of 10".
const unitRank = (raw: string) => {
  const m = (raw || "").toLowerCase().trim().match(/([\d.]+)\s*(kg|g|gm|gram|l|ltr|litre|ml|pcs|piece|pc)?/);
  const n = m ? parseFloat(m[1] ?? "") : NaN;
  if (!m || isNaN(n)) return Number.MAX_SAFE_INTEGER;
  return n * (["kg", "l", "ltr", "litre"].includes(m[2] || "") ? 1000 : 1);
};
const naturalCompare = (a: string, b: string) =>
  unitRank(a) - unitRank(b) || a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
// A variation's option values in order, e.g. "Jar / 200gm / Pack of 1" + colour -> ["Jar", "200gm", "Pack of 1", "Red"]
const optionPath = (v: { size: string | null; color: string | null; sku: string | null }) => {
  const parts = [...(v.size ? v.size.split(" / ") : []), ...(v.color ? [v.color] : [])];
  return parts.length > 0 ? parts : [v.sku || "Variant"];
};

interface ProductVariation {
  id: string;
  product_id: string;
  sku: string | null;
  size: string | null;
  color: string | null;
  color_image: string | null;
  gallery_images: string[] | null;
  shop_price: number;
  shop_regular_price: number | null;
  retail_price: number;
  retail_regular_price: number | null;
  guest_price: number;
  regular_price: number | null;
  shop_moq: number | null;
  retail_moq: number | null;
  stock_quantity: number | null;
  weight: number | null;
}

interface ProductAttribute {
  name: string;
  value: string;
}

interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  short_description: string | null;
  images: string[] | null;
  guest_price: number;
  shop_price: number;
  retail_price: number;
  regular_price: number;
  shop_moq: number;
  retail_moq: number;
  gst_percentage: number | null;
  gst_enabled?: boolean | null;
  gst_pricing_mode?: string | null;
  stock_quantity: number | null;
  features: string[] | null;
  has_variations: boolean | null;
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  category_id: string | null;
  category: { name: string; slug: string | null } | null;
  tags?: string[] | null;
  brand: { name: string } | null;
  sku: string | null;
  banner_image?: string | null;
  shipping_class?: string | null;
}

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [variations, setVariations] = useState<ProductVariation[]>([]);
  const [productAttributes, setProductAttributes] = useState<ProductAttribute[]>([]);
  const [variationAttributes, setVariationAttributes] = useState<Attribute[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string>("");
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedVariationId, setSelectedVariationId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const { user, role } = useAuth();
  const { addToCart, getQuantityInCart } = useCart();
  const { country, formatPrice } = useDeliveryLocation();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [reviewStats, setReviewStats] = useState<ReviewStats | null>(null);
  const handleReviewStats = useCallback((s: ReviewStats) => setReviewStats(s), []);
  const [selectedOtherValues, setSelectedOtherValues] = useState<Record<string, string>>({});
  const [zoomIndex, setZoomIndex] = useState(0);
  const galleryRef = useRef<string[]>([]);
  const [galleryPaused, setGalleryPaused] = useState(false);

  // Auto-slide the main feature image
  useEffect(() => {
    if (galleryPaused) return;
    const timer = window.setInterval(() => {
      const imgs = galleryRef.current || [];
      if (!imgs || imgs.length <= 1) return;
      setSelectedImage((prev) => {
        const i = imgs.indexOf(prev || (imgs[0] as string));
        return imgs[(i + 1) % imgs.length] as string;
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [galleryPaused]);

  const getRolePrice = (p: Product | null, v: ProductVariation | null | undefined) => {
    const guestPrice = v?.guest_price ?? p?.guest_price ?? 0;
    return guestPrice > 0 ? guestPrice : (v?.retail_price ?? p?.retail_price ?? 0);
  };

  const getRoleMoq = (p: Product | null, v: ProductVariation | null | undefined) => {
    const moq = v?.retail_moq ?? p?.retail_moq ?? 1;
    return moq && moq > 1 ? moq : 1;
  };

  const getMrp = (p: Product | null, v: ProductVariation | null | undefined) => {
    // For variations, prioritize the regular_price field, then fall back to others
    const varRegular = v?.regular_price ?? v?.shop_regular_price ?? v?.retail_regular_price ?? 0;
    if (varRegular > 0) return varRegular;
    const productRegular = p?.regular_price ?? 0;
    if (productRegular > 0) return productRegular;
    // Fallback to highest available price field to avoid 0 MRP
    return Math.max(v?.guest_price ?? 0, v?.retail_price ?? 0, p?.guest_price ?? 0, p?.retail_price ?? 0, 0);
  };

  const getPriceLabel = () => null;

  const fetchProductAttributes = async (productId: string) => {
    const { data } = await supabase
      .from("product_attribute_assignments")
      .select("*, attribute:product_attributes(name), attribute_value:product_attribute_values(value)")
      .eq("product_id", productId)
      .eq("visible_on_product", true);
    if (data) {
      setProductAttributes(data.map((a: any) => ({
        name: a.attribute?.name || "",
        value: a.attribute_value?.value || "",
      })));
    }
  };

  // Reset selection state when product changes
  useEffect(() => {
    setSelectedSize(null);
    setSelectedColor(null);
    setSelectedVariationId(null);
    setSelectedImage("");
    setQuantity(1);
    setVariations([]);
    setProductAttributes([]);
  }, [id]);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!id) return;
      
      setLoading(true);
      // Sequential lookup: slug -> ID -> UUID filter
      let { data: productData, error: productError } = await supabase
        .from("products")
        .select(`*, category:categories(name, slug), brand:brands(name)`)
        .eq("slug", id)
        .maybeSingle();

      if (!productData && !productError && id) {
        const { data: idData } = await supabase
          .from("products")
          .select(`*, category:categories(name, slug), brand:brands(name)`)
          .eq("id", id)
          .maybeSingle();
        
        if (idData) {
          productData = idData;
        } else {
          const isUuid = id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
          const { data: orData, error: orError } = await supabase
            .from("products")
            .select(`*, category:categories(name, slug), brand:brands(name)`)
            .or(isUuid ? `id.eq."${id}"` : `id.filter.(eq."${id}")`)
            .maybeSingle();
          productData = orData;
          productError = orError;
        }
      }

      if (productError || !productData) {
        setLoading(false);
        return;
      }
      
      setProduct(productData as unknown as Product);
      if (productData.images?.[0]) setSelectedImage(productData.images[0]);
      setQuantity(1);
      
      if (productData.has_variations) {
        const { data: vars } = await supabase
          .from("product_variations")
          .select("*")
          .eq("product_id", productData.id)
          .eq("is_active", true)
          .order("sort_order", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: true });
        setVariations(vars || []);

        const { data: assignments } = await supabase
          .from("product_attribute_assignments")
          .select("*, attribute:product_attributes(id, name), attribute_value:product_attribute_values(value)")
          .eq("product_id", productData.id)
          .eq("used_for_variations", true);
        
        if (assignments) {
          const grouped: Record<string, Attribute> = {};
          assignments.forEach((a: any) => {
            const name = a.attribute?.name || "";
            if (!grouped[name]) {
              grouped[name] = { name, values: [], usedForVariations: true, visibleOnProduct: true };
            }
            if (a.attribute_value?.value && !grouped[name].values.includes(a.attribute_value.value)) {
              grouped[name].values.push(a.attribute_value.value);
            }
          });
          setVariationAttributes(Object.values(grouped));
        }
      }
      await fetchProductAttributes(productData.id);
      setLoading(false);
    };

    fetchProduct();
  }, [id]);

  const { uniqueSizes, uniqueColors, colorImageMap, otherAttributes } = useMemo(() => {
    // Natural, unit-aware ordering: 500g < 1kg < 2kg < 5kg
    const sizeRank = (raw: string) => {
      const s = (raw || "").toLowerCase().trim();
      const m = s.match(/([\d.]+)\s*(kg|g|gm|gram|l|ltr|litre|ml|pcs|piece|pc)?/);
      if (!m) return Number.MAX_SAFE_INTEGER;
      const n = parseFloat(m[1] ?? "");
      if (isNaN(n)) return Number.MAX_SAFE_INTEGER;
      const unit = m[2] || "";
      const mult = unit === "kg" || unit === "l" || unit === "ltr" || unit === "litre" ? 1000 : 1;
      return n * mult;
    };
    const naturalSort = (a: string, b: string) => {
      const ra = sizeRank(a);
      const rb = sizeRank(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
    };

    // Customer-facing variation order is always natural, even when an admin
    // accidentally saves an incorrect sort_order value.
    const orderValues = (vals: string[]) => [...vals].sort(naturalSort);

    // 1. Get all attributes used for variations from variationAttributes (fetched from assignments)
    // We strictly filter for standard naming conventions
    const others = variationAttributes
      .filter(a => {
        const n = a.name.toLowerCase().trim();
        return n !== "size" && n !== "color" && n !== "colour";
      })
      .map(a => ({ ...a, values: orderValues(a.values) }));

    // 2. Identify if ANY variations actually use standard size/color fields
    // This handles how the database structure maps variation values
    const sizes = orderValues([...new Set(variations.map(v => v.size).filter(Boolean))] as string[]);
    const colors = [...new Set(variations.map(v => v.color).filter(Boolean))] as string[];
    const imageMap: Record<string, string> = {};
    
    variations.forEach(v => {
      if (v.color && v.color_image) {
        imageMap[v.color] = v.color_image;
      }
    });
    
    return { uniqueSizes: sizes, uniqueColors: colors, colorImageMap: imageMap, otherAttributes: others };
  }, [variations, variationAttributes]);

  // Customer-facing variations: natural order compared option by option, and only priced ones
  // (an unpriced combination can't be bought; if nothing is priced yet, show everything).
  const sortedVariations = useMemo(() => {
    const sorted = [...variations].sort((a, b) => {
      const pa = optionPath(a), pb = optionPath(b);
      for (let k = 0; k < Math.max(pa.length, pb.length); k++) {
        const d = naturalCompare(pa[k] ?? "", pb[k] ?? "");
        if (d) return d;
      }
      return 0;
    });
    const priced = sorted.filter((v) => Number(v.guest_price || v.retail_price || 0) > 0);
    return priced.length > 0 ? priced : sorted;
  }, [variations]);

  // One row of buttons per option (Type, Size, Pack …) like a typical store, instead of one button per combination.
  const optionLevels = useMemo(() => {
    const paths = sortedVariations.map(optionPath);
    const depth = Math.max(0, ...paths.map((p) => p.length));
    const hasColor = sortedVariations.some((v) => v.color);
    return Array.from({ length: depth }, (_, k) => {
      const values = [...new Set(paths.map((p) => p[k]).filter((x): x is string => Boolean(x)))].sort(naturalCompare);
      const attribute = variationAttributes.find((a) => values.every((x) => a.values.includes(x)));
      const name = attribute?.name ?? (hasColor && k === depth - 1 ? "Colour" : depth === 1 ? "Option" : `Option ${k + 1}`);
      return { name, values };
    });
  }, [sortedVariations, variationAttributes]);


  const selectedVariation = useMemo(() => {
    if (!product?.has_variations || variations.length === 0) return null;
    if (selectedVariationId) {
      return variations.find(v => v.id === selectedVariationId);
    }
    // Only filter by size/color if they actually exist in variations
    const hasSizeVariants = variations.some(v => v.size);
    const hasColorVariants = variations.some(v => v.color);
    return variations.find(v => 
      (!hasSizeVariants || !selectedSize || v.size?.toLowerCase().trim() === selectedSize.toLowerCase().trim()) && 
      (!hasColorVariants || !selectedColor || v.color?.toLowerCase().trim() === selectedColor.toLowerCase().trim())
    );
  }, [variations, selectedSize, selectedColor, selectedVariationId, product]);

  const currentMoq = getRoleMoq(product, selectedVariation);
  const hasExplicitMoq = Boolean(
    (selectedVariation?.shop_moq && selectedVariation.shop_moq > 1) ||
    (selectedVariation?.retail_moq && selectedVariation.retail_moq > 1) ||
    (product?.shop_moq && product.shop_moq > 1) ||
    (product?.retail_moq && product.retail_moq > 1)
  );
  const selectedVariationLabel = useMemo(() => {
    if (!selectedVariation) return "Select";
    return [selectedVariation.size, selectedVariation.color].filter(Boolean).join(" ") || selectedVariation.sku || "Select";
  }, [selectedVariation]);

  const specificationRows = useMemo(() => {
    const grouped: Record<string, string[]> = {};
    productAttributes.forEach((attribute) => {
      if (!attribute.name || !attribute.value) return;
      if (!grouped[attribute.name]) grouped[attribute.name] = [];
      if (!grouped[attribute.name]?.includes(attribute.value)) grouped[attribute.name]?.push(attribute.value);
    });
    const rows = Object.entries(grouped).map(([label, values]) => {
      const normalized = label.toLowerCase();
      const displayValues = normalized === "size" && selectedSize
        ? [selectedSize]
        : (normalized === "color" || normalized === "colour") && selectedColor
          ? [selectedColor]
          : values;
      return { label, value: displayValues.join(", ") };
    });
    if (product?.category) rows.push({ label: "Category", value: product.category.name });
    if (hasExplicitMoq) rows.push({ label: "MOQ", value: `${currentMoq} units` });
    return rows;
  }, [productAttributes, selectedSize, selectedColor, product?.category, hasExplicitMoq, currentMoq]);
  const currentPrice = getRolePrice(product, selectedVariation);
  const currentMrp = getMrp(product, selectedVariation);
  const gstPercent = Number(product?.gst_percentage ?? 0);
  const gstEnabled = product?.gst_enabled !== false && gstPercent > 0;
  const gstInclusive = gstEnabled && product?.gst_pricing_mode === "inclusive";
  const displayInclPrice = gstInclusive ? currentPrice : Math.round(currentPrice * (1 + gstPercent / 100));
  const currentStock = selectedVariation?.stock_quantity ?? product?.stock_quantity ?? 0;
  const moqValid = quantity >= currentMoq;

  const [isBuyingNow, setIsBuyingNow] = useState(false);

  const cartQtyForSelection = product ? getQuantityInCart(product.id, selectedVariation?.id ?? null) : 0;

  const handleAddToCartClick = async () => {
    if (!product || !moqValid) return;
    setIsAddingToCart(true);
    try {
      const success = await addToCart(product.id, quantity, selectedVariation?.id);
      return success;
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!product || !moqValid || isBuyingNow) return;
    setIsBuyingNow(true);
    try {
      const success = await handleAddToCartClick();
      if (success) navigate("/checkout");
    } finally {
      setIsBuyingNow(false);
    }
  };

  useEffect(() => {
    if (selectedColor && colorImageMap[selectedColor]) {
      setSelectedImage(colorImageMap[selectedColor]);
    }
  }, [selectedColor, colorImageMap]);

  useEffect(() => {
    if (uniqueSizes.length > 0 && !selectedSize) {
      setSelectedSize(uniqueSizes[0] || null);
    }
    if (uniqueColors.length > 0 && !selectedColor) {
      setSelectedColor(uniqueColors[0] || null);
    }
    otherAttributes.forEach(attr => {
      if (!selectedOtherValues[attr.name] && attr.values.length > 0) {
        setSelectedOtherValues(prev => ({ ...prev, [attr.name]: attr.values[0] || "" }));
      }
    });
  }, [uniqueSizes, uniqueColors, selectedSize, selectedColor, otherAttributes, selectedOtherValues]);

  // Default to the first variation in natural order
  useEffect(() => {
    if (sortedVariations.length > 0 && !selectedVariationId) {
      setSelectedVariationId(sortedVariations[0]?.id ?? null);
    }
  }, [sortedVariations, selectedVariationId]);



  // Update quantity when buyerType or MOQ changes (e.g., after auth loads)
  useEffect(() => {
    if (product && currentMoq > 0) {
      setQuantity(prev => Math.max(prev, currentMoq));
    }
  }, [currentMoq, product]);

  const handleQuantityChange = (delta: number) => {
    const newQty = quantity + delta;
    if (newQty >= currentMoq && newQty <= Math.max(currentStock, 9999)) {
      setQuantity(newQty);
    }
  };

  const selectedPath = selectedVariation ? optionPath(selectedVariation) : [];
  // A value is "available" if some variation has it together with the options already chosen above it.
  const isOptionAvailable = (level: number, value: string) =>
    sortedVariations.some((v) => {
      const p = optionPath(v);
      return p[level] === value && p.slice(0, level).every((x, k) => x === selectedPath[k]);
    });
  // Pick the variation with this value that keeps as many of the current choices as possible (earlier options weigh more).
  const handleOptionSelect = (level: number, value: string) => {
    let best: ProductVariation | undefined;
    let bestScore = -1;
    for (const v of sortedVariations) {
      const p = optionPath(v);
      if (p[level] !== value) continue;
      const score = p.reduce((s, x, k) => s + (k !== level && x === selectedPath[k] ? 2 ** (p.length - k) : 0), 0);
      if (score > bestScore) { best = v; bestScore = score; }
    }
    if (best) handleVariantSelect(best.id);
  };

  const handleVariantSelect = (variantId: string) => {
    setSelectedVariationId(variantId);
    const variant = variations.find(v => v.id === variantId);
    if (variant) {
      if (variant.size) setSelectedSize(variant.size);
      if (variant.color) setSelectedColor(variant.color);
      // Show variation's feature image, or first gallery image, or keep current
      if (variant.color_image) {
        setSelectedImage(variant.color_image);
      } else if (variant.gallery_images?.length) {
        setSelectedImage(variant.gallery_images[0] as string);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="pt-4 pb-20">
          <div className="container mx-auto px-4">
            <div className="grid md:grid-cols-12 gap-6">
              <div className="md:col-span-5">
                <Skeleton className="aspect-square rounded-lg" />
              </div>
              <div className="md:col-span-7 space-y-4">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="pt-20 pb-20">
          <div className="container mx-auto px-4 text-center">
            <h1 className="text-2xl font-bold text-foreground mb-4">Product not found</h1>
            <Link to="/products">
              <Button>Back to Products</Button>
            </Link>
          </div>
        </main>
      <Footer />
    </div>
    );
  }

  // Merge product images with selected variation's gallery images
  const baseImages = product.images?.length ? product.images : ["/placeholder.svg"];
  const variationGallery = selectedVariation?.gallery_images?.length ? selectedVariation.gallery_images : [];
  const variationFeatureImage = selectedVariation?.color_image ? [selectedVariation.color_image] : [];
  const productImages = [
    ...variationFeatureImage,
    ...variationGallery.filter(img => !variationFeatureImage.includes(img)),
    ...baseImages.filter(img => !variationFeatureImage.includes(img) && !variationGallery.includes(img)),
  ];
  galleryRef.current = productImages;
  const imgIndex = Math.max(0, productImages.indexOf((selectedImage || productImages[0]) as string));
  const stepImage = (delta: number) =>
    setSelectedImage(productImages[(imgIndex + delta + productImages.length) % productImages.length] as string);
  const discountPct = currentPrice > 0 && currentMrp > currentPrice ? Math.round(((currentMrp - currentPrice) / currentMrp) * 100) : 0;
  const isBestSeller = (product.tags || []).some((t) => /best[\s_-]*seller/i.test(t));
  const buyDisabled = isAddingToCart || isBuyingNow || !moqValid;
  const aboutText = product.short_description || product.description;

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title={`${product.name}${product.category?.name ? ` — ${product.category.name}` : ""} | desivae`}
        description={product.short_description?.slice(0, 160) || product.description?.replace(/<[^>]*>/g, "").substring(0, 160) || `Buy ${product.name} at desivae. Premium quality, $${currentPrice} only. Fast shipping to the USA, UK, Canada and Australia.`}
        keywords={`${product.name}, buy ${product.name} online, ${product.category?.name || "desivae"}, ${product.brand?.name || ""}, India`}
        ogType="product"
        ogImage={productImages[0] !== "/placeholder.svg" ? (productImages[0] as string) : ""}
        jsonLd={[
          {
            ...SchemaGenerators.product({
              name: product.name,
              description: product.short_description || (product.description ? product.description.substring(0, 300) : ""),
              image: productImages[0] !== "/placeholder.svg" ? (productImages[0] as string) : "",
              price: currentPrice,
              sku: product.sku || "",
              brand: product.brand?.name || "",
              category: product.category?.name || "",
              url: `https://desivae.com/product/${product.slug}`,
              inStock: (currentStock ?? 0) > 0,
            }),
            "@id": `https://desivae.com/product/${product.slug}#product`,
            ...(reviewStats && reviewStats.total > 0
              ? {
                  aggregateRating: {
                    "@type": "AggregateRating",
                    ratingValue: Number(reviewStats.avg.toFixed(2)),
                    reviewCount: reviewStats.total,
                    bestRating: 5,
                    worstRating: 1,
                  },
                  review: reviewStats.items.map((r) => ({
                    "@type": "Review",
                    author: { "@type": "Person", name: r.author },
                    datePublished: r.date,
                    ...(r.title ? { name: r.title } : {}),
                    ...(r.body ? { reviewBody: r.body } : {}),
                    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
                  })),
                }
              : {}),
          },
          SchemaGenerators.breadcrumb([
            { name: "Home", url: "https://desivae.com/" },
            { name: "Products", url: "https://desivae.com/products" },
            ...(product.category ? [{ name: product.category.name, url: `https://desivae.com/products?category=${product.category.name.toLowerCase()}` }] : []),
            { name: product.name, url: `https://desivae.com/product/${product.slug}` },
          ]),
        ]}
      />
      <Header />

      <main className="bg-white pb-24">
        <div className="container mx-auto px-3 sm:px-4 py-3 max-w-full">
          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 lg:gap-10 min-w-0">
            {/* Gallery: vertical thumbnails + main image */}
            <div className="flex min-w-0 gap-3 md:sticky md:top-44">
              <div className="hidden w-20 shrink-0 flex-col gap-2 overflow-y-auto sm:flex max-h-[520px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {productImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`View image ${idx + 1}`}
                    aria-current={idx === imgIndex}
                    onClick={() => setSelectedImage(img)}
                    className={cn(
                      "h-20 w-20 shrink-0 overflow-hidden rounded-md border bg-white transition-colors",
                      idx === imgIndex ? "border-[#26382f] ring-1 ring-[#26382f]" : "border-border hover:border-[#26382f]/60"
                    )}
                  >
                    <SignedImage src={img} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>

              <div className="relative min-w-0 flex-1">
                <div
                  className="relative aspect-square cursor-zoom-in overflow-hidden rounded-lg bg-white"
                  onMouseEnter={() => setGalleryPaused(true)}
                  onMouseLeave={() => setGalleryPaused(false)}
                  onClick={() => {
                    setZoomIndex(imgIndex);
                    setZoomOpen(true);
                  }}
                >
                  <SignedImage
                    src={productImages[imgIndex] as string}
                    alt={product.name}
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                  {isBestSeller && (
                    <span className="absolute left-0 top-0 rounded-[3px] bg-[#ad614b] px-2 py-0.5 text-sm font-medium text-white">
                      Best Seller
                    </span>
                  )}
                </div>
                {productImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() => stepImage(-1)}
                      className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md bg-black/10 text-foreground transition-colors hover:bg-black/20"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() => stepImage(1)}
                      className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md bg-black/10 text-foreground transition-colors hover:bg-black/20"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <div className="mt-2 flex justify-center gap-1.5 sm:hidden" aria-hidden="true">
                      {productImages.map((_, idx) => (
                        <span key={idx} className={cn("h-1.5 w-1.5 rounded-full", idx === imgIndex ? "bg-[#26382f]" : "bg-border")} />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Product info + buy box */}
            <div className="min-w-0 space-y-4">
              <div className="space-y-1.5">
                {product.brand && (
                  <Link
                    to={`/products?search=${encodeURIComponent(product.brand.name)}`}
                    className="block text-sm text-[#26382f] hover:underline"
                  >
                    Visit the {product.brand.name} Products
                  </Link>
                )}
                <div className="flex items-start justify-between gap-3">
                  <h1 className="text-lg font-semibold leading-snug text-foreground sm:text-xl">{product.name}</h1>
                  <WishlistButton productId={product.id} name={product.name} className="h-10 w-10 shrink-0 border" />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    {discountPct > 0 && <span className="text-2xl text-[#ad614b]">-{discountPct}%</span>}
                    <span className="text-2xl font-bold text-foreground sm:text-[28px]">{formatPrice(currentPrice)}</span>
                    {discountPct > 0 && (
                      <span className="text-base text-muted-foreground line-through">{formatPrice(currentMrp)}</span>
                    )}
                  </div>
                  <div className="shrink-0">
                    <ReviewsSummary productId={product.id} />
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {gstEnabled && !gstInclusive
                    ? `${formatPrice(displayInclPrice)} incl. ${gstPercent}% GST`
                    : "(Incl. of all taxes)"}
                </p>
              </div>

              {sortedVariations.length > 0 && (
                <div className="space-y-3">
                  {optionLevels.map((level, k) => (
                    <div key={`${level.name}-${k}`} className="flex flex-wrap items-center gap-2" role="group" aria-label={level.name}>
                      <span className="mr-1 min-w-[3.5rem] text-sm font-semibold text-foreground">{level.name}:</span>
                      {level.values.map((value) => {
                        const isSelected = selectedPath[k] === value;
                        const available = isOptionAvailable(k, value);
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleOptionSelect(k, value)}
                            className={cn(
                              "min-w-[56px] rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                              isSelected
                                ? "border-[#26382f] bg-[#26382f] text-white"
                                : available
                                  ? "border-border bg-white text-foreground hover:border-[#26382f]"
                                  : "border-dashed border-border bg-white text-muted-foreground/70 hover:border-[#26382f]"
                            )}
                          >
                            {value}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {hasExplicitMoq && (
                <p className={cn("text-xs", moqValid ? "text-muted-foreground" : "font-medium text-destructive")}>
                  Minimum order quantity: {currentMoq} units
                </p>
              )}

              <div className="space-y-2.5">
                {/* Quantity stepper and Add to cart share one row */}
                <div className="flex items-center gap-2">
                <div role="group" aria-label="Quantity" className="flex h-12 shrink-0 items-center rounded-lg border border-border">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => handleQuantityChange(-1)}
                    disabled={quantity <= currentMoq}
                    className="h-full px-3 disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center text-sm font-semibold" aria-live="polite">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => handleQuantityChange(1)}
                    className="h-full px-3"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAddToCartClick}
                  disabled={buyDisabled}
                  className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-[#26382f] text-[15px] font-medium text-white sm:font-semibold transition-colors hover:bg-[#1a2820] disabled:opacity-60"
                >
                  {isAddingToCart ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
                  {isAddingToCart ? "Adding..." : cartQtyForSelection > 0 ? `Add to cart (${cartQtyForSelection} in cart)` : "Add to cart"}
                </button>
                </div>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={buyDisabled}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-[#26382f] bg-white text-[15px] font-medium text-[#26382f] sm:font-semibold transition-colors hover:bg-[#e4e8df] disabled:opacity-60"
                >
                  {isBuyingNow && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isBuyingNow ? "Processing..." : "Buy it now"}
                </button>
              </div>

              <PostcodeForm />

              <ProductCoupons categoryId={product.category_id} />

              {aboutText && (
                <div>
                  <p className="mb-1 font-semibold text-foreground">About this item:</p>
                  <div
                    className={cn(
                      "text-sm leading-relaxed text-muted-foreground [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_strong]:font-semibold [&_strong]:text-foreground",
                      !aboutOpen && "line-clamp-3"
                    )}
                  >
                    <FormattedProductText text={aboutText} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAboutOpen((open) => !open)}
                    className="mt-1 text-sm font-medium text-[#26382f] hover:underline"
                  >
                    {aboutOpen ? "Read Less" : "Read More..."}
                  </button>
                </div>
              )}

              <Accordion type="multiple" className="border-t border-border">
                <AccordionItem value="shipping">
                  <AccordionTrigger className="text-base font-semibold hover:no-underline">Shipping</AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    Ships to {COUNTRIES[country].name} from India through trusted courier partners. Delivery time and
                    shipping charges are shown at checkout.
                  </AccordionContent>
                </AccordionItem>
                {specificationRows.length > 0 && (
                  <AccordionItem value="specs">
                    <AccordionTrigger className="text-base font-semibold hover:no-underline">Specifications</AccordionTrigger>
                    <AccordionContent>
                      <div className="overflow-hidden rounded-lg border border-border text-sm">
                        {specificationRows.map((row, idx) => (
                          <div key={`${row.label}-${idx}`} className={cn("grid grid-cols-2", idx % 2 !== 0 && "bg-[#f8f9fa]")}>
                            <div className="p-2.5 text-muted-foreground">{row.label}</div>
                            <div className="p-2.5 text-foreground">{row.value}</div>
                          </div>
                        ))}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                )}
                <AccordionItem value="returns">
                  <AccordionTrigger className="text-base font-semibold hover:no-underline">Returns</AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    Returns are accepted as per the product and brand policy. Contact support within 7 days if your order
                    arrives damaged or incorrect.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>

              {/* Trust badges: plain green line icons over two-line captions; swipe on phones, five columns from tablet */}
              <ul
                aria-label="Why shop with Desivae"
                className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-5 sm:overflow-visible"
              >
                {TRUST_BADGES.map(([icon, text]) => (
                  <li key={text} className="flex w-[29%] shrink-0 snap-start flex-col items-center text-center sm:w-auto">
                    <svg viewBox="0 0 24 24" className="h-9 w-9 text-[#26382f]" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {icon}
                    </svg>
                    <p className="mt-2 text-xs leading-snug text-[#26382f] sm:text-[13px]">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <FrequentlyBoughtTogether
            currentProduct={{ ...product, regular_price: currentMrp }}
            currentPrice={currentPrice}
            categoryId={product.category_id}
            onAddCurrent={handleAddToCartClick}
            onAdd={(productId) => addToCart(productId, 1, null)}
          />


          {/* Promotional banner (admin-uploadable per product) */}
          {product.banner_image && (
            <div className="overflow-hidden rounded-xl border border-border md:mt-6">
              <SignedImage
                src={product.banner_image}
                alt={`${product.name} promotional banner`}
                className="w-full h-auto object-cover"
              />
            </div>
          )}

          {/* Related products, description blocks, reviews */}
          <RelatedProducts
            currentProductId={product.id}
            categoryId={product.category_id}
            compactTopOnMobile={Boolean(product.banner_image)}
          />

          {Array.isArray((product as any).description_blocks) &&
            (product as any).description_blocks.length > 0 && (
              <section className="mt-10 space-y-8" aria-label="Product details">
                {(
                  (product as any).description_blocks as Array<{
                    image?: string;
                    image2?: string;
                    text?: string;
                    layout?: "default" | "full" | "grid2";
                  }>
                ).map((block, idx) => {
                  const layout = block.layout || "default";

                  // Full-width banner: single image spanning the full width
                  if (layout === "full") {
                    return block.image ? (
                      <div key={idx} className="rounded-xl overflow-hidden border border-border bg-white">
                        <SignedImage
                          src={block.image}
                          alt={`${product.name} detail ${idx + 1}`}
                          className="w-full h-auto object-cover"
                        />
                      </div>
                    ) : null;
                  }

                  // 2-column image grid: two images side by side
                  if (layout === "grid2") {
                    return (
                      <div key={idx} className="grid grid-cols-2 gap-4 sm:gap-8">
                        {block.image && (
                          <div className="rounded-xl overflow-hidden border border-border bg-white">
                            <SignedImage
                              src={block.image}
                              alt={`${product.name} detail ${idx + 1}a`}
                              className="w-full h-auto object-contain"
                            />
                          </div>
                        )}
                        {block.image2 && (
                          <div className="rounded-xl overflow-hidden border border-border bg-white">
                            <SignedImage
                              src={block.image2}
                              alt={`${product.name} detail ${idx + 1}b`}
                              className="w-full h-auto object-contain"
                            />
                          </div>
                        )}
                      </div>
                    );
                  }

                  // Default: legacy image + text side-by-side (text kept for backward compatibility)
                  return (
                    <div
                      key={idx}
                      className={`grid gap-4 sm:gap-8 items-center md:grid-cols-2 ${idx % 2 === 1 ? "md:[&>*:first-child]:order-2" : ""}`}
                    >
                      {block.image && (
                        <div className="rounded-xl overflow-hidden border border-border bg-white">
                          <SignedImage
                            src={block.image}
                            alt={`${product.name} detail ${idx + 1}`}
                            className="w-full h-auto object-contain"
                          />
                        </div>
                      )}
                      {block.text && (
                        <div className="text-sm text-muted-foreground leading-relaxed">
                          <FormattedProductText text={block.text} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

          <CustomerReviews
            productId={product.id}
            productName={product.name}
            onStats={handleReviewStats}
          />
          
        </div>
      </main>

      <Footer />

      {/* Sticky add-to-cart bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgba(0,0,0,0.06)]">
        <div className="container mx-auto flex items-center gap-3 px-3 py-2 sm:px-4">
          <SignedImage
            src={productImages[0] as string}
            alt=""
            className="hidden h-14 w-14 shrink-0 rounded-md border border-border object-contain sm:block"
          />
          <p className="hidden min-w-0 flex-1 truncate text-sm text-foreground md:block">{product.name}</p>
          <div className="flex min-w-0 flex-1 items-baseline gap-2 md:flex-none">
            {discountPct > 0 && <span className="text-sm text-[#ad614b]">-{discountPct}%</span>}
            <span className="font-semibold text-foreground">{formatPrice(currentPrice)}</span>
            {discountPct > 0 && (
              <span className="hidden text-sm text-muted-foreground line-through sm:inline">{formatPrice(currentMrp)}</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddToCartClick}
            disabled={buyDisabled}
            className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#26382f] px-5 text-[15px] font-medium text-white sm:font-semibold transition-colors hover:bg-[#1a2820] disabled:opacity-60 sm:px-8"
          >
            {isAddingToCart ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
            Add to cart
          </button>
        </div>
      </div>

      {/* Image Zoom Modal */}
      {zoomOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setZoomOpen(false)}>
          <div
            className="relative bg-background rounded-xl shadow-2xl w-[95vw] h-[90vh] md:w-auto md:max-w-[95vw] md:h-[85vh] flex flex-col md:flex-row overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              onClick={() => setZoomOpen(false)}
              className="absolute top-3 right-3 z-20 bg-background/80 border border-border rounded-full w-8 h-8 flex items-center justify-center shadow-sm hover:bg-secondary transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Main Image Area with hover zoom */}
            <div className="flex-1 flex items-center justify-center relative min-h-0 overflow-hidden md:flex-none md:aspect-square md:h-full">
              {/* Mobile swipe area */}
              <div
                className="w-full h-full flex items-center justify-center p-4 md:p-0 cursor-zoom-in group"
                onTouchStart={(e) => {
                  const touch = e.touches[0];
                  if (touch) (e.currentTarget as any)._touchStartX = touch.clientX;
                }}
                onTouchEnd={(e) => {
                  const startX = (e.currentTarget as any)._touchStartX;
                  if (startX === undefined) return;
                  const endX = e.changedTouches[0]?.clientX;
                  if (endX === undefined) return;
                  const diff = startX - endX;
                  if (Math.abs(diff) > 50) {
                    if (diff > 0 && zoomIndex < productImages.length - 1) {
                      setZoomIndex(zoomIndex + 1);
                    } else if (diff < 0 && zoomIndex > 0) {
                      setZoomIndex(zoomIndex - 1);
                    }
                  }
                }}
                onMouseMove={(e) => {
                  const img = e.currentTarget.querySelector('img');
                  if (!img) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - rect.left) / rect.width) * 100;
                  const y = ((e.clientY - rect.top) / rect.height) * 100;
                  img.style.transformOrigin = `${x}% ${y}%`;
                  img.style.transform = 'scale(2)';
                }}
                onMouseLeave={(e) => {
                  const img = e.currentTarget.querySelector('img');
                  if (img) {
                    img.style.transform = 'scale(1)';
                    img.style.transformOrigin = 'center center';
                  }
                }}
              >
                <SignedImage
                  src={productImages[zoomIndex] as string}
                  alt={product.name}
                  className="max-w-full max-h-full object-contain select-none transition-transform duration-150 ease-out"
                  draggable={false}
                />
              </div>

              {/* Desktop navigation arrows */}
              {zoomIndex > 0 && (
                <button
                  onClick={() => setZoomIndex(zoomIndex - 1)}
                  className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 bg-background/90 border border-border rounded-full w-9 h-9 items-center justify-center shadow-sm hover:bg-secondary transition-colors z-10"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {zoomIndex < productImages.length - 1 && (
                <button
                  onClick={() => setZoomIndex(zoomIndex + 1)}
                  className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 bg-background/90 border border-border rounded-full w-9 h-9 items-center justify-center shadow-sm hover:bg-secondary transition-colors z-10"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Right side panel - product info + thumbnails (desktop) / bottom strip (mobile) */}
            <div className="flex flex-row md:flex-col gap-2 p-3 md:p-4 overflow-x-auto md:overflow-y-auto md:w-[280px] md:shrink-0 border-t md:border-t-0 md:border-l border-border bg-secondary/10 scrollbar-hide">
              {/* Product info - desktop only */}
              <div className="hidden md:block mb-2">
                <h3 className="pr-8 text-sm font-semibold text-foreground leading-tight line-clamp-3 mb-1.5">{product.name}</h3>
                {selectedSize && (
                  <p className="text-xs text-muted-foreground">Size: <span className="font-medium text-foreground">{selectedSize}</span></p>
                )}
                {selectedColor && (
                  <p className="text-xs text-muted-foreground">Colour: <span className="font-medium text-foreground">{selectedColor}</span></p>
                )}
              </div>

              {/* Thumbnail grid - wrapping on desktop, horizontal on mobile */}
              <div className="flex md:flex-wrap gap-2">
                {productImages.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setZoomIndex(idx)}
                    className={cn(
                      "flex-shrink-0 w-14 h-14 md:w-[60px] md:h-[60px] rounded-lg overflow-hidden border-2 transition-all",
                      zoomIndex === idx
                        ? "border-accent shadow-sm"
                        : "border-border hover:border-accent/50"
                    )}
                  >
                    <SignedImage src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile image counter */}
            <div className="absolute bottom-16 left-1/2 -translate-x-1/2 md:hidden bg-black/60 text-white text-xs px-3 py-1 rounded-full">
              {zoomIndex + 1} / {productImages.length}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
