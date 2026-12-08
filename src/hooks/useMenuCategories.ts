import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
}

// One fetch shared by the header bar, the mobile menu and the footer, so they always match.
let cache: Promise<MenuCategory[]> | null = null;

// Same filter as the homepage "Shop By Category" circles (PromoBanners), so every menu lists the same categories.
async function load(): Promise<MenuCategory[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug")
    .eq("is_active", true)
    .eq("show_on_home", true)
    .is("parent_id", null)
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  return data ?? [];
}

/** Drop the shared list so the next mount reloads it (called after admin category changes). */
export function refreshMenuCategories() {
  cache = null;
}

/** Top-level store categories managed in Admin → Categories. */
export function useMenuCategories() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  useEffect(() => {
    let alive = true;
    cache ??= load().catch((err) => {
      cache = null; // let the next mount retry
      console.error("Menu categories fetch failed:", err);
      return [];
    });
    cache.then((list) => alive && setCategories(list));
    return () => {
      alive = false;
    };
  }, []);
  return categories;
}
