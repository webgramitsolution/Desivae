import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SEOHead } from "@/components/SEOHead";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/products/ProductCard";
import { supabase } from "@/integrations/supabase/client";
import { useWishlist } from "@/hooks/useWishlist";

type ProductRow = Parameters<typeof ProductCard>[0]["product"];

export default function Wishlist() {
  const { ids } = useWishlist();
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    if (ids.length === 0) {
      setProducts([]);
      return;
    }
    let mounted = true;
    supabase
      .from("products")
      .select("id, name, slug, images, guest_price, retail_price, shop_price, regular_price, has_variations")
      .in("id", ids)
      .eq("is_active", true)
      .then(({ data }) => {
        if (!mounted) return;
        const rows = (data as unknown as ProductRow[]) || [];
        // Keep the order the visitor saved them in (newest first).
        setProducts(ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is ProductRow => !!r));
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className="min-h-screen bg-background overflow-x-clip">
      <SEOHead title="My Wishlist" noIndex />
      <Header />
      <main className="container mx-auto px-3 py-6 sm:px-4 sm:py-8">
        <h1 className="mb-6 text-2xl font-semibold">My Wishlist {ids.length > 0 && <span className="text-base font-normal text-muted-foreground">({ids.length})</span>}</h1>
        {products === null ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {[...Array(5)].map((_, i) => <Skeleton key={i} className="aspect-square rounded-lg" />)}
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center">
            <Heart className="mx-auto mb-4 h-12 w-12 text-muted-foreground" strokeWidth={1.5} />
            <p className="mb-4 text-muted-foreground">Your wishlist is empty. Tap the heart on any product to save it here.</p>
            <Link to="/products" className="inline-block rounded-[7px] bg-black px-6 py-2.5 text-sm font-medium text-white">Continue shopping</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {products.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
