import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Card width for items inside a ProductRail: 2 on phones, 3 on tablets, 6 on desktop. */
export const RAIL_CARD =
  "shrink-0 snap-start w-[calc((100%-8px)/2)] sm:w-[calc((100%-24px)/3)] lg:w-[calc((100%-60px)/6)] rounded-lg bg-white p-2 sm:p-3";

const ARROW =
  "absolute top-1/2 z-[3] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md bg-white text-foreground shadow-md hover:bg-muted sm:flex";

/** Grey panel holding a horizontally scrolling row of cards, with arrow buttons on larger screens. */
export function ProductRail({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  // Arrows only make sense when there is more to scroll to
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setOverflows(el.scrollWidth > el.clientWidth + 2);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [children]);

  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };

  return (
    <div className={`relative rounded-lg bg-muted p-2 sm:p-4 ${className}`}>
      <div
        ref={ref}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto sm:gap-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {overflows && (
        <>
          <button type="button" aria-label="Scroll back" onClick={() => scroll(-1)} className={`${ARROW} -left-3`}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" aria-label="Scroll forward" onClick={() => scroll(1)} className={`${ARROW} -right-3`}>
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}
