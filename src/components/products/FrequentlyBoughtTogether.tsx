import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Plus } from "lucide-react";
import { usePrice } from "@/contexts/DeliveryLocationContext";
import { SignedImage } from "@/components/common/SignedImage";
import { supabase } from "@/integrations/supabase/client";

interface FbtProduct {
  id: string;
  name: string;
  slug?: string;
  images: string[] | null;
  guest_price: number;
  retail_price: number;
  regular_price: number;
}

interface FrequentlyBoughtTogetherProps {
  currentProduct: FbtProduct;
  /** Price of the current product with the selected size applied. */
  currentPrice: number;
  categoryId?: string | null;
  /** Adds the current product exactly as chosen on the page (size + qty). */
  onAddCurrent: () => Promise<boolean | undefined>;
  onAdd: (productId: string) => Promise<boolean>;
}

const priceOf = (p: FbtProduct) => (p.guest_price > 0 ? p.guest_price : p.retail_price);

/**
 * Dista/Amazon-style bundle: the current product + up to 2 others from the same category.
 * ponytail: "bought together" = newest products in the same category without sizes; switch to order history when there is enough of it.
 */
export function FrequentlyBoughtTogether({ currentProduct, currentPrice, categoryId, onAddCurrent, onAdd }: FrequentlyBoughtTogetherProps) {
  const formatPrice = usePrice();
  const [others, setOthers] = useState<FbtProduct[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let query = supabase
      .from("products")
      .select("id, name, slug, images, guest_price, retail_price, regular_price")
      .eq("is_active", true)
      .neq("id", currentProduct.id)
      // Products with sizes can't be added without picking one, so leave them out of the bundle.
      .or("has_variations.is.null,has_variations.eq.false")
      .limit(2);
    if (categoryId) query = query.eq("category_id", categoryId);
    query.order("created_at", { ascending: false }).then(({ data }) => {
      if (cancelled) return;
      const rows = (data || []) as FbtProduct[];
      setOthers(rows);
      setChecked(new Set([currentProduct.id, ...rows.map((r) => r.id)]));
      setDone(false);
    });
    return () => { cancelled = true; };
  }, [categoryId, currentProduct.id]);

  if (others.length === 0) return null;

  const items = [{ ...currentProduct, price: currentPrice }, ...others.map((p) => ({ ...p, price: priceOf(p) }))];
  const selected = items.filter((i) => checked.has(i.id));
  const total = selected.reduce((sum, i) => sum + i.price, 0);

  const toggle = (id: string) => {
    setDone(false);
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const addSelected = async () => {
    setAdding(true);
    try {
      for (const item of selected) {
        const ok = item.id === currentProduct.id ? await onAddCurrent() : await onAdd(item.id);
        if (!ok) return;
      }
      setDone(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="mt-8 border-t border-border pt-6" aria-labelledby="fbt-heading">
      <h2 id="fbt-heading" className="text-xl font-semibold text-foreground">Frequently Bought Together</h2>

      <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-center">
        {/* Images joined by "+" */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:gap-2 [&::-webkit-scrollbar]:hidden">
          {items.map((item, i) => (
            <div key={item.id} className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {i > 0 && <Plus className="h-5 w-5 shrink-0 text-muted-foreground" />}
              <div className={`h-20 w-20 overflow-hidden rounded-lg border bg-white sm:h-32 sm:w-32 ${checked.has(item.id) ? "border-border" : "border-border opacity-40"}`}>
                <SignedImage src={item.images?.[0] || "/placeholder.svg"} alt={item.name} className="h-full w-full object-contain" />
              </div>
            </div>
          ))}
        </div>

        {/* Total + button */}
        <div className="shrink-0 lg:ml-4">
          <p className="text-sm text-foreground">
            Total price: <span className="text-lg font-semibold">{formatPrice(total)}</span>
          </p>
          <button
            type="button"
            onClick={addSelected}
            disabled={adding || selected.length === 0}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#3d5c16] px-6 text-[15px] font-medium text-white hover:bg-[#33500f] disabled:opacity-60 sm:w-auto"
          >
            {adding && <Loader2 className="h-4 w-4 animate-spin" />}
            {done ? "Added to cart ✓" : selected.length === items.length ? `Add all ${items.length} to cart` : `Add ${selected.length} selected to cart`}
          </button>
        </div>
      </div>

      {/* Checklist */}
      <ul className="mt-4 space-y-2">
        {items.map((item, i) => (
          <li key={item.id}>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={checked.has(item.id)}
                onChange={() => toggle(item.id)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#5a4fcf]"
              />
              <span className="min-w-0 flex-1">
                {i === 0 ? (
                  <span><span className="font-semibold">This item: </span>{item.name}</span>
                ) : (
                  <Link to={`/product/${item.slug}`} className="text-[#5a4fcf] hover:underline">{item.name}</Link>
                )}
                <span className="ml-2 whitespace-nowrap font-semibold">{formatPrice(item.price)}</span>
                {item.regular_price > item.price && (
                  <span className="ml-1.5 whitespace-nowrap text-xs text-muted-foreground line-through">{formatPrice(item.regular_price)}</span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
