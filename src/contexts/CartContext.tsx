import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

interface CartItem {
  id: string;
  product_id: string;
  variation_id: string | null;
  quantity: number;
  product?: {
    id: string;
    name: string;
    guest_price: number;
    retail_price: number;
    shop_price: number;
    shop_moq: number;
    retail_moq: number;
    images: string[];
    gst_percentage?: number | null;
      gst_enabled?: boolean | null;
      gst_pricing_mode?: string | null;
  };
  variation?: {
    id: string;
    size: string | null;
    color: string | null;
    guest_price: number;
    retail_price: number;
    shop_price: number;
    shop_moq: number | null;
    retail_moq: number | null;
  };
}

interface CartContextType {
  items: CartItem[];
  isLoading: boolean;
  buyerType: string;
  addToCart: (productId: string, quantity: number, variationId?: string | null) => Promise<boolean>;
  updateQuantity: (itemId: string, quantity: number) => Promise<boolean>;
  removeFromCart: (itemId: string) => Promise<boolean>;
  clearCart: () => Promise<void>;
  getItemPrice: (item: CartItem) => number;
  getItemMoq: (item: CartItem) => number;
  validateMoq: (item: CartItem) => boolean;
  subtotal: number;
  tax: number;
  itemCount: number;
  allMoqValid: boolean;
  refresh: () => Promise<void>;
  getQuantityInCart: (productId: string, variationId?: string | null) => number;
}

const CART_SELECT = `
  id, product_id, variation_id, quantity,
  product:products(id, name, guest_price, retail_price, shop_price, shop_moq, retail_moq, images, gst_percentage, gst_enabled, gst_pricing_mode),
  variation:product_variations(id, size, color, guest_price, retail_price, shop_price, shop_moq, retail_moq)
`;

const PRODUCT_COLS = "id, name, guest_price, retail_price, shop_price, shop_moq, retail_moq, images, gst_percentage, gst_enabled, gst_pricing_mode";
const VARIATION_COLS = "id, size, color, guest_price, retail_price, shop_price, shop_moq, retail_moq";

// Signed-out shoppers keep their cart in this browser; it moves into their account when they log in (at checkout)
const GUEST_KEY = "desivae-guest-cart";
type GuestLine = { product_id: string; variation_id: string | null; quantity: number };
const guestId = (l: Pick<GuestLine, "product_id" | "variation_id">) => `guest:${l.product_id}:${l.variation_id ?? ""}`;

function readGuest(): GuestLine[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(GUEST_KEY) || "[]");
    return Array.isArray(v)
      ? v.filter((l): l is GuestLine => !!l && typeof l.product_id === "string" && Number(l.quantity) > 0)
      : [];
  } catch {
    return [];
  }
}

function writeGuest(lines: GuestLine[]) {
  if (lines.length) localStorage.setItem(GUEST_KEY, JSON.stringify(lines));
  else localStorage.removeItem(GUEST_KEY);
}

/** Guest lines with their live product/variation prices, in the same shape as account cart rows. */
async function loadGuestItems(lines: GuestLine[]): Promise<CartItem[]> {
  if (!lines.length) return [];
  const productIds = [...new Set(lines.map((l) => l.product_id))];
  const variationIds = [...new Set(lines.map((l) => l.variation_id).filter((id): id is string => !!id))];
  const { data: products } = await supabase.from("products").select(PRODUCT_COLS).in("id", productIds);
  const { data: variations } = variationIds.length
    ? await supabase.from("product_variations").select(VARIATION_COLS).in("id", variationIds)
    : { data: [] };
  const productMap = new Map(((products ?? []) as unknown as NonNullable<CartItem["product"]>[]).map((p) => [p.id, p]));
  const variationMap = new Map(((variations ?? []) as unknown as NonNullable<CartItem["variation"]>[]).map((v) => [v.id, v]));
  return lines
    .filter((l) => productMap.has(l.product_id))
    .map((l) => {
      const variation = l.variation_id ? variationMap.get(l.variation_id) : undefined;
      return {
        id: guestId(l),
        product_id: l.product_id,
        variation_id: l.variation_id,
        quantity: l.quantity,
        product: productMap.get(l.product_id)!,
        ...(variation ? { variation } : {}),
      };
    });
}

const CartContext = createContext<CartContextType | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const buyerType = "guest";

  const fetchCart = useCallback(async () => {
    if (!user) {
      try {
        setItems(await loadGuestItems(readGuest()));
      } catch (error) {
        console.error("Error loading guest cart:", error);
      }
      return;
    }
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("cart_items")
        .select(CART_SELECT)
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      setItems((data as unknown as CartItem[]) || []);
    } catch (error) {
      console.error("Error fetching cart:", error);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchCart(); }, [fetchCart]);

  // On login, move the browser (guest) cart into the account cart, adding to any matching rows
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const lines = readGuest();
    if (!lines.length) return;
    writeGuest([]); // cleared first so a second run can't add the same lines twice
    (async () => {
      try {
        const { data: existing, error } = await supabase
          .from("cart_items")
          .select("id, product_id, variation_id, quantity")
          .eq("user_id", userId);
        if (error) throw error;
        for (const line of lines) {
          const row = existing?.find((r) => r.product_id === line.product_id && (r.variation_id ?? null) === line.variation_id);
          const { error: writeError } = row
            ? await supabase.from("cart_items").update({ quantity: row.quantity + line.quantity }).eq("id", row.id)
            : await supabase.from("cart_items").insert({ user_id: userId, ...line });
          if (writeError) console.error("Error moving a guest cart item:", writeError);
        }
      } catch (error) {
        console.error("Error moving guest cart:", error);
        writeGuest(lines); // keep it for the next try
      }
      await fetchCart();
    })();
  }, [userId, fetchCart]);

  // Keep the cart in sync in real time (other tabs/devices, background price changes)
  useEffect(() => {
    if (!user) return;
    let timer: number | undefined;
    const resync = () => { window.clearTimeout(timer); timer = window.setTimeout(() => fetchCart(), 400); };
    const channel = supabase
      .channel(`cart-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "cart_items", filter: `user_id=eq.${user.id}` }, resync)
      .subscribe();
    const onFocus = () => resync();
    window.addEventListener("focus", onFocus);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", onFocus); supabase.removeChannel(channel); };
  }, [user, fetchCart]);

  const getQuantityInCart = useCallback((productId: string, variationId?: string | null) =>
    items
      .filter(i => i.product_id === productId && (variationId === undefined || i.variation_id === (variationId || null)))
      .reduce((s, i) => s + i.quantity, 0), [items]);

  const addToCart = async (productId: string, quantity: number, variationId?: string | null) => {
    if (!user) {
      try {
        const lines = readGuest();
        const line = lines.find((l) => l.product_id === productId && l.variation_id === (variationId || null));
        if (line) line.quantity += quantity;
        else lines.push({ product_id: productId, variation_id: variationId || null, quantity });
        writeGuest(lines);
        toast(line ? { title: "Cart Updated", description: "Item quantity updated." } : { title: "Added to Cart", description: "Item has been added to your cart." });
        setItems(await loadGuestItems(lines));
        return true;
      } catch (error) {
        console.error("Error adding to guest cart:", error);
        toast({ title: "Error", description: "Failed to add item to cart.", variant: "destructive" });
        return false;
      }
    }
    try {
      const existingItem = items.find(item => item.product_id === productId && item.variation_id === (variationId || null));
      if (existingItem) {
        const newQuantity = existingItem.quantity + quantity;
        setItems(prev => prev.map(item => item.id === existingItem.id ? { ...item, quantity: newQuantity } : item));
        const { error } = await supabase.from("cart_items").update({ quantity: newQuantity }).eq("id", existingItem.id);
        if (error) { await fetchCart(); throw error; }
        toast({ title: "Cart Updated", description: "Item quantity updated." });
        return true;
      }

      const tempId = `temp-${Date.now()}`;
      setItems(prev => [...prev, { id: tempId, product_id: productId, variation_id: variationId || null, quantity }]);
      toast({ title: "Added to Cart", description: "Item has been added to your cart." });

      const { data: inserted, error } = await supabase
        .from("cart_items")
        .insert({ user_id: user.id, product_id: productId, variation_id: variationId || null, quantity })
        .select(CART_SELECT)
        .single();
      if (error) { setItems(prev => prev.filter(item => item.id !== tempId)); throw error; }
      // Replace the temp row with the real row (with live product/variation prices) immediately
      setItems(prev => prev.map(item => item.id === tempId ? (inserted as unknown as CartItem) : item));
      return true;
    } catch (error) {
      console.error("Error adding to cart:", error);
      toast({ title: "Error", description: "Failed to add item to cart.", variant: "destructive" });
      return false;
    }
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    setItems(prev => prev.map(item => item.id === itemId ? { ...item, quantity } : item));
    if (itemId.startsWith("guest:")) {
      writeGuest(readGuest().map((l) => (guestId(l) === itemId ? { ...l, quantity } : l)));
      return true;
    }
    try {
      const { error } = await supabase.from("cart_items").update({ quantity }).eq("id", itemId);
      if (error) { await fetchCart(); throw error; }
      return true;
    } catch (error) {
      console.error("Error updating quantity:", error);
      toast({ title: "Error", description: "Failed to update quantity.", variant: "destructive" });
      return false;
    }
  };

  const removeFromCart = async (itemId: string) => {
    const removedItem = items.find(item => item.id === itemId);
    setItems(prev => prev.filter(item => item.id !== itemId));
    toast({ title: "Removed", description: "Item removed from cart." });
    if (itemId.startsWith("guest:")) {
      writeGuest(readGuest().filter((l) => guestId(l) !== itemId));
      return true;
    }
    try {
      const { error } = await supabase.from("cart_items").delete().eq("id", itemId);
      if (error) { if (removedItem) setItems(prev => [...prev, removedItem]); throw error; }
      return true;
    } catch (error) {
      console.error("Error removing from cart:", error);
      toast({ title: "Error", description: "Failed to remove item.", variant: "destructive" });
      return false;
    }
  };

  const clearCart = async () => {
    writeGuest([]);
    setItems([]);
    try {
      // Read the live session: guest checkout signs in during the same submit, so `user` here can be stale.
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { error } = await supabase.from("cart_items").delete().eq("user_id", session.user.id);
      if (error) throw error;
    } catch (error) {
      console.error("Error clearing cart:", error);
    }
  };

  const getItemPrice = (item: CartItem) => {
    const v = item.variation;
    const p = item.product;
    const guestPrice = v?.guest_price ?? p?.guest_price ?? 0;
    return guestPrice > 0 ? guestPrice : (v?.retail_price ?? p?.retail_price ?? 0);
  };

  const getItemMoq = (item: CartItem) => {
    const v = item.variation;
    const p = item.product;
    const moq = v?.retail_moq ?? p?.retail_moq ?? 1;
    return moq > 0 ? moq : 1;
  };

  const validateMoq = (item: CartItem) => item.quantity >= getItemMoq(item);

  const subtotal = items.reduce((sum, item) => sum + getItemPrice(item) * item.quantity, 0);
  const tax = items.reduce((sum, item) => {
    const gst = Number(item.product?.gst_percentage ?? 0);
    const enabled = item.product?.gst_enabled !== false && gst > 0;
    if (!enabled) return sum;
    const line = getItemPrice(item) * item.quantity;
    if (item.product?.gst_pricing_mode === "inclusive") return sum + line * (gst / (100 + gst));
    return sum + line * (gst / 100);
  }, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const allMoqValid = items.every(validateMoq);

  return (
    <CartContext.Provider value={{ items, isLoading, buyerType, addToCart, updateQuantity, removeFromCart, clearCart, getItemPrice, getItemMoq, validateMoq, subtotal, tax, itemCount, allMoqValid, refresh: fetchCart, getQuantityInCart }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider");
  return context;
}
