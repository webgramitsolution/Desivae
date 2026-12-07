import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
}

interface BottomMenuItem {
  type: "page" | "category";
  id: string;
  enabled: boolean;
}

// One fetch shared by the header bar, the mobile menu and the footer, so they always match.
let cache: Promise<MenuCategory[]> | null = null;

async function load(): Promise<MenuCategory[]> {
  const [cats, menu] = await Promise.all([
    supabase.from("categories").select("id, name, slug").eq("is_active", true).is("parent_id", null).order("sort_order").order("created_at"),
    supabase.from("site_settings").select("value").eq("key", "bottom_menu").maybeSingle(),
  ]);
  if (cats.error) throw cats.error;
  const all = cats.data ?? [];
  // Admin "bottom menu" can pick and order categories; otherwise show every active top-level one.
  const items = (menu.data?.value as { items?: BottomMenuItem[] } | null)?.items;
  if (!Array.isArray(items)) return all;
  const picked = items
    .filter((item) => item.enabled && item.type === "category" && item.id.startsWith("cat-"))
    .map((item) => all.find((cat) => cat.id === item.id.slice(4)))
    .filter((cat): cat is MenuCategory => Boolean(cat));
  return picked.length > 0 ? picked : all;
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
