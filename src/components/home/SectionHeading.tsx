import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  /** Rendered on the far right, level with the title (e.g. <ViewAllLink />) */
  action?: ReactNode;
  /** Use light colours when placed on a dark panel */
  tone?: "default" | "onDark";
}

/** Marketplace-style heading: bold uppercase title on the left, action on the right. */
export function SectionHeading({ title, subtitle, action, tone = "default" }: SectionHeadingProps) {
  const onDark = tone === "onDark";
  return (
    <div className="mb-3 sm:mb-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className={`truncate text-base sm:text-xl font-bold uppercase tracking-tight ${onDark ? "text-white" : "text-foreground"}`}>
          {title}
        </h2>
        {subtitle && <p className={`mt-0.5 text-xs sm:text-sm ${onDark ? "text-white/80" : "text-muted-foreground"}`}>{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function ViewAllLink({ to = "/products" }: { to?: string }) {
  return (
    <Link
      to={to}
      className="inline-block rounded bg-accent/10 px-3 py-1.5 text-xs sm:text-sm font-bold uppercase text-accent transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      View All
    </Link>
  );
}
