import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildCategoryTree, type CategoryNode } from "@/lib/categoryTree";

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
}

export type MenuNode = CategoryNode<MenuCategory>;

// One fetch shared by the header bar, the mega menu, the mobile menu and the footer, so they always match.
let cache: Promise<MenuNode[]> | null = null;

async function load(): Promise<MenuNode[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, parent_id")
    .eq("is_active", true)
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  return buildCategoryTree(data ?? []);
}

/** Drop the shared list so the next mount reloads it (called after admin category changes). */
export function refreshMenuCategories() {
  cache = null;
}

/** Active store categories from Admin → Categories, nested: main category → sub-category → group. */
export function useMenuCategories() {
  const [tree, setTree] = useState<MenuNode[]>([]);
  useEffect(() => {
    let alive = true;
    cache ??= load().catch((err) => {
      cache = null; // let the next mount retry
      console.error("Menu categories fetch failed:", err);
      return [];
    });
    cache.then((list) => alive && setTree(list));
    return () => {
      alive = false;
    };
  }, []);
  return tree;
}
