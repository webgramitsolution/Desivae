import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildCategoryTree, type CategoryNode } from "@/lib/categoryTree";

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  image_url: string | null;
  banner_image: string | null;
  description: string | null;
  ribbon_label: string | null;
}

export type MenuNode = CategoryNode<MenuCategory>;

// One download shared by the whole storefront: header, menus, footer, home page and category pages.
let rows: Promise<MenuCategory[]> | null = null;
let tree: Promise<MenuNode[]> | null = null;

/** Every active category in admin order. index.html starts this same request early: keep the two in step. */
export function loadCategories(): Promise<MenuCategory[]> {
  rows ??= Promise.resolve(
    supabase
      .from("categories")
      .select("id,name,slug,parent_id,image_url,banner_image,description,ribbon_label")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ).then(({ data, error }) => {
    if (error) throw error;
    return (data ?? []) as unknown as MenuCategory[];
  }).catch((err) => {
    refreshMenuCategories(); // let the next mount retry
    console.error("Categories fetch failed:", err);
    return [];
  });
  return rows;
}

/** Drop the shared list so the next mount reloads it (called after admin category changes). */
export function refreshMenuCategories() {
  rows = null;
  tree = null;
}

/** Active store categories from Admin → Categories, nested: main category → sub-category → group. */
export function useMenuCategories() {
  const [list, setList] = useState<MenuNode[]>([]);
  useEffect(() => {
    let alive = true;
    tree ??= loadCategories().then(buildCategoryTree);
    tree.then((t) => alive && setList(t));
    return () => {
      alive = false;
    };
  }, []);
  return list;
}
