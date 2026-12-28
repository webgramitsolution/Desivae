import { describe, expect, it } from "vitest";
import { buildCategoryTree, descendantIds, flattenCategories, inCategory } from "@/lib/categoryTree";

const rows = [
  { id: "food", name: "Food", parent_id: null },
  { id: "sweets", name: "Indian Sweets", parent_id: "food" },
  { id: "laddu", name: "Laddu", parent_id: "sweets" },
  { id: "pets", name: "Pet Care", parent_id: null },
  { id: "orphan", name: "Orphan", parent_id: "switched-off" },
];

describe("category tree", () => {
  it("nests three levels and leaves out rows whose parent is missing", () => {
    const tree = buildCategoryTree(rows);
    expect(tree.map((n) => n.category.id)).toEqual(["food", "pets"]);
    expect(tree[0]!.children[0]!.children[0]!.category.id).toBe("laddu");
    expect(flattenCategories(rows).map((r) => r.path)).toEqual(["Food", "Food › Indian Sweets", "Food › Indian Sweets › Laddu", "Pet Care"]);
  });

  it("covers every level below a category", () => {
    expect(descendantIds(rows, "food")).toEqual(["food", "sweets", "laddu"]);
    expect(inCategory(rows, "food")).toBe("id.in.(food,sweets),parent_id.in.(food,sweets)");
  });
});
