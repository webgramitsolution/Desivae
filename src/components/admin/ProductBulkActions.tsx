import { useEffect, useState } from "react";
import { Eye, EyeOff, FolderInput, Loader2, Percent, Tag, Tags, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;
type Category = Tables<"categories">;
type Brand = Pick<Tables<"brands">, "id" | "name">;
type Action = "category" | "brand" | "add-tag" | "remove-tag" | "price" | null;

/** Toolbar shown when products are ticked: status, category, brand, tags, price change and delete for all of them at once. */
export function ProductBulkActions({
  selected,
  categories,
  onClear,
  onDone,
}: {
  selected: Product[];
  categories: Category[];
  onClear: () => void;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [action, setAction] = useState<Action>(null);
  const [value, setValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const ids = selected.map((p) => p.id);
  const count = selected.length;

  useEffect(() => {
    supabase
      .from("brands")
      .select("id, name")
      .order("name")
      .then(({ data }) => setBrands((data as Brand[] | null) || []));
  }, []);

  const run = async (label: string, work: () => Promise<{ error: unknown } | { error: unknown }[]>) => {
    setBusy(true);
    const result = await work();
    const failed = (Array.isArray(result) ? result : [result]).filter((r) => r.error);
    setBusy(false);
    if (failed.length) {
      toast({ title: "Some changes failed", description: `${failed.length} update(s) did not save. Please try again.`, variant: "destructive" });
    } else {
      toast({ title: label, description: `${count} product${count === 1 ? "" : "s"} updated.` });
    }
    setAction(null);
    setValue("");
    onDone();
  };

  const setStatus = (active: boolean) =>
    run(active ? "Products activated" : "Products set as draft", async () => supabase.from("products").update({ is_active: active }).in("id", ids));

  const applyDialog = () => {
    const v = value.trim();
    if (action === "category") {
      return run("Category changed", async () => supabase.from("products").update({ category_id: v === "none" ? null : v }).in("id", ids));
    }
    if (action === "brand") {
      return run("Brand changed", async () => supabase.from("products").update({ brand_id: v === "none" ? null : v }).in("id", ids));
    }
    if (action === "add-tag" || action === "remove-tag") {
      // Tags differ per product, so each row is written with its own merged list
      return run(action === "add-tag" ? "Tag added" : "Tag removed", () =>
        Promise.all(
          selected.map((p) => {
            const current = p.tags || [];
            const tags =
              action === "add-tag"
                ? current.some((t) => t.toLowerCase() === v.toLowerCase())
                  ? current
                  : [...current, v]
                : current.filter((t) => t.toLowerCase() !== v.toLowerCase());
            return supabase.from("products").update({ tags }).eq("id", p.id);
          }),
        ),
      );
    }
    if (action === "price") {
      const pct = Number(v);
      // Each product keeps its own price; all three buyer prices move by the same percentage
      return run("Prices updated", () =>
        Promise.all(
          selected.map((p) => {
            const scale = (n: number) => Math.max(0, Math.round(n * (1 + pct / 100) * 100) / 100);
            return supabase
              .from("products")
              .update({ guest_price: scale(p.guest_price), retail_price: scale(p.retail_price), shop_price: scale(p.shop_price) })
              .eq("id", p.id);
          }),
        ),
      );
    }
    return undefined;
  };

  const deleteAll = () =>
    run("Products deleted", async () => {
      const variations = await supabase.from("product_variations").delete().in("product_id", ids);
      if (variations.error) return variations;
      return supabase.from("products").delete().in("id", ids);
    });

  const priceInvalid = action === "price" && (!value.trim() || !Number.isFinite(Number(value)) || Number(value) <= -100 || Number(value) === 0);
  const dialogInvalid = !value.trim() || priceInvalid;

  const TITLES: Record<Exclude<Action, null>, [string, string]> = {
    category: ["Move to category", "The selected products will be moved to this category."],
    brand: ["Set brand", "The selected products will get this brand."],
    "add-tag": ["Add tag", "Adds the tag to every selected product, e.g. bestseller, featured, offers & deals."],
    "remove-tag": ["Remove tag", "Removes the tag from every selected product that has it."],
    price: ["Change prices", "Raise or lower guest, retail and shop prices by a percentage. Use a minus sign to lower, e.g. -10. Regular (strike-through) price is not changed."],
  };

  return (
    <>
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-[#4f0341]/30 bg-[#f3f1ff] p-3 shadow-sm">
        <span className="mr-1 text-sm font-semibold">{count} selected</span>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus(true)}>
          <Eye className="mr-1.5 h-4 w-4" /> Activate
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus(false)}>
          <EyeOff className="mr-1.5 h-4 w-4" /> Set as draft
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setAction("category")}>
          <FolderInput className="mr-1.5 h-4 w-4" /> Category
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setAction("brand")}>
          <Tags className="mr-1.5 h-4 w-4" /> Brand
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setAction("add-tag")}>
          <Tag className="mr-1.5 h-4 w-4" /> Add tag
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setAction("remove-tag")}>
          <Tag className="mr-1.5 h-4 w-4" /> Remove tag
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setAction("price")}>
          <Percent className="mr-1.5 h-4 w-4" /> Price
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirmDelete(true)} className="text-destructive hover:text-destructive">
          <Trash2 className="mr-1.5 h-4 w-4" /> Delete
        </Button>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={onClear}>
          <X className="mr-1 h-4 w-4" /> Clear
        </Button>
      </div>

      <Dialog open={action !== null} onOpenChange={(open) => !open && !busy && (setAction(null), setValue(""))}>
        <DialogContent className="sm:max-w-md">
          {action && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {TITLES[action][0]} ({count})
                </DialogTitle>
                <DialogDescription>{TITLES[action][1]}</DialogDescription>
              </DialogHeader>

              {action === "category" || action === "brand" ? (
                <Select value={value} onValueChange={setValue}>
                  <SelectTrigger>
                    <SelectValue placeholder={action === "category" ? "Choose a category" : "Choose a brand"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{action === "category" ? "Uncategorized" : "No brand"}</SelectItem>
                    {action === "category"
                      ? categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.parent_id ? `— ${c.name}` : c.name}
                          </SelectItem>
                        ))
                      : brands.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name}
                          </SelectItem>
                        ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  autoFocus
                  type={action === "price" ? "number" : "text"}
                  step={action === "price" ? "0.1" : undefined}
                  placeholder={action === "price" ? "e.g. 10 or -10 (%)" : "e.g. bestseller"}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}

              <DialogFooter>
                <Button variant="outline" disabled={busy} onClick={() => (setAction(null), setValue(""))}>
                  Cancel
                </Button>
                <Button disabled={busy || dialogInvalid} onClick={applyDialog}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Apply to {count}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {count} product{count === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the selected products and their variations. It cannot be undone. To hide products without
              losing them, use "Set as draft" instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={deleteAll}>
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
