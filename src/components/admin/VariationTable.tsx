import { Fragment, useMemo, useState } from "react";
import { ChevronDown, Layers, Loader2, RefreshCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { cn } from "@/lib/utils";

export interface VariationRow {
  id?: string;
  size: string | null; // non-colour option values joined with " / " (stored format, unchanged)
  color: string | null;
  regular_price: number;
  guest_price: number;
  stock_quantity: number;
  color_image: string;
  is_active: boolean;
}

export type VariationField = "mrp" | "sale" | "stock" | "image" | "active";

interface VariationTableProps {
  variations: VariationRow[];
  /** Variation attributes in hierarchy order (first = group header). A colour attribute, if any, is last. */
  columns: { name: string; values: string[] }[];
  hasColor: boolean;
  onChange: (index: number, field: VariationField, value: number | string | boolean) => void;
  onRemove: (index: number) => void;
  onRegenerate: () => void;
  onSave: () => void;
  saving: boolean;
}

/**
 * One spreadsheet-style table for every variation of a product, whatever its attributes:
 * the first attribute becomes collapsible group headers, middle attributes are merged cells,
 * the last attribute is on each row. Nothing about specific attribute names is assumed.
 */
export function VariationTable({ variations, columns, hasColor, onChange, onRemove, onRegenerate, onSave, saving }: VariationTableProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const cols = columns.length > 0 ? columns : [{ name: "Variation", values: [] }];
  const levels = cols.length;

  // Each variation's value per column, rows sorted by attribute value order so groups are contiguous.
  const rows = useMemo(() => {
    const optionCount = columns.length - (hasColor ? 1 : 0);
    const pathOf = (v: VariationRow): string[] => {
      if (columns.length === 0) return [v.size || v.color || "—"];
      const parts = optionCount > 0 ? (v.size || "").split(" / ") : [];
      const options = parts.length === optionCount ? parts : [v.size || "—", ...Array(Math.max(0, optionCount - 1)).fill("")];
      return hasColor ? [...options, v.color || "—"] : options;
    };
    const rank = (k: number, value: string) => {
      const i = cols[k]?.values.indexOf(value) ?? -1;
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    };
    return variations
      .map((v, index) => ({ v, index, path: pathOf(v) }))
      .sort((a, b) => {
        for (let k = 0; k < levels; k++) {
          const pa = a.path[k] ?? "", pb = b.path[k] ?? "";
          const d = rank(k, pa) - rank(k, pb) || pa.localeCompare(pb);
          if (d) return d;
        }
        return a.index - b.index;
      });
  }, [variations, columns, hasColor, cols, levels]);

  // Group rows by the first attribute (only when there is more than one attribute).
  const groups = useMemo(() => {
    if (levels < 2) return [{ key: "", rows }];
    const out: { key: string; rows: typeof rows }[] = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      if (last && last.key === r.path[0]) last.rows.push(r);
      else out.push({ key: r.path[0] ?? "", rows: [r] });
    }
    return out;
  }, [rows, levels]);

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const totalCols = levels + 6; // attributes + MRP, Sale, Stock, Image, Status, delete

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Product Variations</h3>
            <p className="text-xs text-muted-foreground">Enter prices and stock for all variations</p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onRegenerate} className="text-muted-foreground">
          <RefreshCw className="mr-1 h-3.5 w-3.5" /> Regenerate
        </Button>
      </div>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.name} className="sticky top-0 z-10 whitespace-nowrap border-b border-border bg-muted px-2 py-2.5 text-left text-xs font-semibold text-foreground">
                  {c.name}
                </th>
              ))}
              {["MRP ($)", "Sale Price ($)", "Stock", "Image", "Status", ""].map((h, i) => (
                <th key={i} className="sticky top-0 z-10 whitespace-nowrap border-b border-border bg-muted px-2 py-2.5 text-left text-xs font-semibold text-foreground">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => {
              const isOpen = !collapsed.has(group.key);
              return (
                <Fragment key={group.key || "all"}>
                  {levels >= 2 && (
                    <tr>
                      <td colSpan={totalCols} className="border-b border-border bg-primary/5 p-0">
                        <button
                          type="button"
                          onClick={() => toggle(group.key)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between px-3 py-2 text-left"
                        >
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">{group.key}</span>
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">{group.rows.length}</span>
                          </span>
                          <ChevronDown className={cn("h-4 w-4 text-primary transition-transform", isOpen && "rotate-180")} />
                        </button>
                      </td>
                    </tr>
                  )}
                  {isOpen &&
                    group.rows.map((r, i) => {
                      const v = r.v;
                      // Middle attributes merge vertically: render a cell only where its value path starts.
                      const middle = [];
                      for (let k = 1; k < levels - 1; k++) {
                        const prev = group.rows[i - 1];
                        const startsHere = !prev || prev.path.slice(0, k + 1).join("\u0000") !== r.path.slice(0, k + 1).join("\u0000");
                        if (!startsHere) continue;
                        let span = 1;
                        while (i + span < group.rows.length && group.rows[i + span]?.path.slice(0, k + 1).join("\u0000") === r.path.slice(0, k + 1).join("\u0000")) span++;
                        middle.push(
                          <td key={k} rowSpan={span} className="border-b border-border px-3 py-2 align-middle text-sm font-semibold text-foreground whitespace-nowrap">
                            {r.path[k]}
                          </td>,
                        );
                      }
                      return (
                        <tr key={v.id || r.index} className={cn("transition-colors hover:bg-muted/30", !v.is_active && "opacity-50")}>
                          {levels >= 2 && i === 0 && <td rowSpan={group.rows.length} className="w-10 border-b border-border" aria-hidden="true" />}
                          {middle}
                          <td className="border-b border-border px-2 py-2 whitespace-nowrap text-foreground">{r.path[levels - 1]}</td>
                          <td className="border-b border-border px-2 py-1.5">
                            <Input
                              type="number"
                              min={0}
                              value={v.regular_price || ""}
                              onChange={(e) => onChange(r.index, "mrp", parseFloat(e.target.value) || 0)}
                              placeholder="0"
                              aria-label={`MRP for ${r.path.join(" ")}`}
                              className="h-8 w-20 rounded-md"
                            />
                          </td>
                          <td className="border-b border-border px-2 py-1.5">
                            <Input
                              type="number"
                              min={0}
                              value={v.guest_price || ""}
                              onChange={(e) => onChange(r.index, "sale", parseFloat(e.target.value) || 0)}
                              placeholder="0"
                              aria-label={`Sale price for ${r.path.join(" ")}`}
                              className={cn("h-8 w-20 rounded-md", v.regular_price > 0 && v.guest_price > v.regular_price && "border-destructive")}
                            />
                          </td>
                          <td className="border-b border-border px-2 py-1.5">
                            <Input
                              type="number"
                              min={0}
                              value={v.stock_quantity || ""}
                              onChange={(e) => onChange(r.index, "stock", parseInt(e.target.value) || 0)}
                              placeholder="0"
                              aria-label={`Stock for ${r.path.join(" ")}`}
                              className="h-8 w-16 rounded-md"
                            />
                          </td>
                          <td className="border-b border-border px-2 py-1.5">
                            <div className="w-[104px] [&_button]:h-8 [&_button]:px-2 [&_img]:h-8 [&_img]:w-8">
                              <ImageUpload value={v.color_image} onChange={(url) => onChange(r.index, "image", url)} bucket="product-images" compact />
                            </div>
                          </td>
                          <td className="border-b border-border px-2 py-1.5">
                            <Switch
                              checked={v.is_active}
                              onCheckedChange={(checked) => onChange(r.index, "active", checked)}
                              aria-label={`${r.path.join(" ")} active`}
                            />
                          </td>
                          <td className="border-b border-border px-2 py-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onRemove(r.index)}
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                              aria-label={`Remove ${r.path.join(" ")}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm font-medium text-foreground">
          Total Variations
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{variations.length}</span>
        </span>
        <Button type="button" onClick={onSave} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Variations
        </Button>
      </div>
    </div>
  );
}
