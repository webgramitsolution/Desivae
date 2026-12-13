import { supabase } from "@/integrations/supabase/client";

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  banner_image: string | null;
  image_url: string | null;
  description: string | null;
  parent_id: string | null;
}

export interface CatalogProduct {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  images: string[] | null;
  guest_price: number;
  retail_price: number;
  shop_price: number;
  regular_price: number;
  shop_moq: number;
  retail_moq: number;
  has_variations: boolean | null;
  category_id: string | null;
  brand_id: string | null;
  category: { name: string; id: string } | null;
}

// Loaded once and kept by react-query, so moving between categories needs no new request.
export const categoriesQuery = {
  queryKey: ["catalog", "categories"],
  queryFn: async (): Promise<CatalogCategory[]> => {
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, slug, banner_image, image_url, description, parent_id")
      .eq("is_active", true)
      .order("sort_order");
    if (error) throw error;
    return (data ?? []) as CatalogCategory[];
  },
};

// ponytail: the whole active catalogue in one request, filtered in the browser (about 100 products today).
// Past a few thousand products, filter and page on the server instead.
export const productsQuery = {
  queryKey: ["catalog", "products"],
  queryFn: async (): Promise<CatalogProduct[]> => {
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, name, slug, short_description, images, guest_price, retail_price, shop_price, regular_price, shop_moq, retail_moq, has_variations, category_id, brand_id, category:categories(id, name)",
      )
      .eq("is_active", true);
    if (error) throw error;
    return (data ?? []) as unknown as CatalogProduct[];
  },
};
