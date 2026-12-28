import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ChevronRight, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MenuNode } from "@/hooks/useMenuCategories";

const hrefOf = (node: MenuNode) => `/products?category=${encodeURIComponent(node.category.slug)}`;

function Column({ title, titleHref, nodes, activeId, onActivate, onNavigate }: {
  title: string;
  titleHref: string;
  nodes: MenuNode[];
  activeId?: string | undefined;
  onActivate?: (id: string) => void;
  onNavigate: () => void;
}) {
  return (
    <div className="flex w-64 min-w-0 flex-col border-r border-border last:border-r-0 lg:w-72">
      <Link to={titleHref} onClick={onNavigate} className="px-5 pb-2 pt-4 text-sm font-bold uppercase text-foreground hover:text-[#ad614b]">
        {title}
      </Link>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
        {nodes.map((node) => {
          const active = node.category.id === activeId;
          return (
            <li key={node.category.id}>
              <Link
                to={hrefOf(node)}
                aria-current={active || undefined}
                onPointerEnter={(e) => e.pointerType === "mouse" && onActivate?.(node.category.id)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && onActivate?.(node.category.id)}
                onClick={(e) => {
                  // Touch screens have no hover: the first tap opens the next column, the second one follows the link
                  if (onActivate && !active && node.children.length > 0) {
                    e.preventDefault();
                    onActivate(node.category.id);
                  } else onNavigate();
                }}
                className={cn(
                  "flex items-center justify-between gap-2 border-r-2 border-transparent px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted",
                  active && "border-[#ad614b] bg-muted font-medium",
                )}
              >
                {node.category.name}
                {onActivate && node.children.length > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "All Categories" button with a panel of up to three columns: main category → sub-category → group. */
export function MegaMenu({ tree }: { tree: MenuNode[] }) {
  const [open, setOpen] = useState(false);
  const [mainId, setMainId] = useState<string>();
  const [subId, setSubId] = useState<string>();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number>();
  const location = useLocation();

  const show = (next: boolean) => {
    window.clearTimeout(closeTimer.current);
    if (!next) {
      setMainId(undefined);
      setSubId(undefined);
    }
    setOpen(next);
  };

  useEffect(() => show(false), [location.pathname, location.search]);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && show(false);
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  if (tree.length === 0) return null;
  const main = tree.find((n) => n.category.id === mainId);
  const sub = main?.children.find((n) => n.category.id === subId);

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onPointerEnter={(e) => e.pointerType === "mouse" && show(true)}
      onPointerLeave={(e) => {
        // A short delay so a slightly crooked mouse path does not close the menu
        if (e.pointerType === "mouse") closeTimer.current = window.setTimeout(() => show(false), 200);
      }}
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && show(false)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        show(false);
        buttonRef.current?.focus();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mega-menu"
        // With a mouse the panel is already open from hovering, so a click must not close it again
        onClick={(e) => show((e.nativeEvent as PointerEvent).pointerType === "mouse" ? true : !open)}
        className={cn("flex h-10 items-center gap-2 whitespace-nowrap px-3 text-sm font-semibold transition-colors hover:text-[#ad614b] md:h-12", open && "text-[#ad614b]")}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
        All Categories
      </button>
      {open && (
        <div id="mega-menu" className="absolute left-0 top-full z-50 flex h-[min(30rem,calc(100dvh-11rem))] max-w-[calc(100vw-1rem)] rounded-b-lg border border-t-0 border-border bg-card shadow-xl">
          <Column title="Shop by Category" titleHref="/products" nodes={tree} activeId={mainId} onActivate={(id) => { if (id !== mainId) setSubId(undefined); setMainId(id); }} onNavigate={() => show(false)} />
          {main && main.children.length > 0 && (
            <Column key={main.category.id} title={main.category.name} titleHref={hrefOf(main)} nodes={main.children} activeId={subId} onActivate={setSubId} onNavigate={() => show(false)} />
          )}
          {main && sub && sub.children.length > 0 && (
            <Column key={sub.category.id} title={sub.category.name} titleHref={hrefOf(sub)} nodes={sub.children} onNavigate={() => show(false)} />
          )}
        </div>
      )}
    </div>
  );
}

/** Phone menu: the same tree as rows that open in place. */
export function MobileCategoryList({ nodes, onNavigate, depth = 0 }: { nodes: MenuNode[]; onNavigate: () => void; depth?: number }) {
  const row = "flex items-center justify-between gap-2 px-3 py-3 text-sm text-foreground active:bg-muted";
  return (
    <div className={cn("divide-y divide-border", depth === 0 ? "border-y border-border" : "border-t border-border bg-muted/40 pl-3")}>
      {nodes.map((node) =>
        node.children.length === 0 ? (
          <Link key={node.category.id} to={hrefOf(node)} onClick={onNavigate} className={row}>{node.category.name}</Link>
        ) : (
          <details key={node.category.id} className="[&[open]>summary>svg]:rotate-180">
            <summary className={cn(row, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
              {node.category.name}
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform" aria-hidden="true" />
            </summary>
            <Link to={hrefOf(node)} onClick={onNavigate} className="block border-t border-border bg-muted/40 px-6 py-3 text-sm font-semibold text-[#ad614b]">
              All {node.category.name}
            </Link>
            <MobileCategoryList nodes={node.children} onNavigate={onNavigate} depth={depth + 1} />
          </details>
        ),
      )}
    </div>
  );
}
