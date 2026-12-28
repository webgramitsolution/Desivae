export interface CategoryNode<T> {
  category: T;
  children: CategoryNode<T>[];
}

interface Row {
  id: string;
  parent_id: string | null;
}

/** Nests flat category rows (keeps their order). A row whose parent is missing or switched off is left out. */
export function buildCategoryTree<T extends Row>(rows: T[]): CategoryNode<T>[] {
  const byParent = new Map<string | null, T[]>();
  for (const row of rows) byParent.set(row.parent_id, [...(byParent.get(row.parent_id) ?? []), row]);
  const nest = (parent: string | null): CategoryNode<T>[] =>
    (byParent.get(parent) ?? []).map((category) => ({ category, children: nest(category.id) }));
  return nest(null);
}

/** Tree order with depth and the full "Food › Indian Sweets › Laddu" path, for admin pickers. */
export function flattenCategories<T extends Row & { name: string }>(rows: T[]): { category: T; depth: number; path: string }[] {
  const walk = (nodes: CategoryNode<T>[], depth: number, prefix: string): { category: T; depth: number; path: string }[] =>
    nodes.flatMap(({ category, children }) => {
      const path = prefix + category.name;
      return [{ category, depth, path }, ...walk(children, depth + 1, `${path} › `)];
    });
  return walk(buildCategoryTree(rows), 0, "");
}

/** The category itself and everything below it. */
export function descendantIds(rows: Row[], id: string): string[] {
  return [id, ...rows.filter((r) => r.parent_id === id).flatMap((r) => descendantIds(rows, r.id))];
}

/**
 * Filter for a products query that embeds `category:categories!inner(...)`: products in the category or up to
 * two levels below it. Naming only the first two levels keeps the URL short (a main category has 200 below it).
 * Use as `.or(inCategory(rows, id), { referencedTable: "category" })`.
 */
export function inCategory(rows: Row[], id: string): string {
  const ids = [id, ...rows.filter((r) => r.parent_id === id).map((r) => r.id)].join(",");
  return `id.in.(${ids}),parent_id.in.(${ids})`;
}
