import { useEffect, useRef, useState } from "react";
import { Star, Quote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "./SectionHeading";

interface Review {
  id: string;
  reviewer_name: string;
  rating: number;
  review_text: string | null;
}

const CARD = "shrink-0 snap-start w-[85%] sm:w-[calc(50%-0.5rem)] lg:w-[calc((100%-2rem)/3)] rounded-lg bg-white p-4 shadow-sm";

export function TestimonialsSection() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const railRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      const { data } = await supabase.rpc("list_public_recent_reviews", { _limit: 12 });
      if (!isMounted) return;
      const rows = (data as Review[] | null)?.filter((r) => r.review_text && r.review_text.trim()) || [];
      setReviews(rows);
      setLoading(false);
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  // Auto slide
  useEffect(() => {
    if (reviews.length <= 1) return;
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % reviews.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [reviews.length]);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const card = el.children[active] as HTMLElement | undefined;
    if (card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft, behavior: "smooth" });
  }, [active]);

  if (!loading && reviews.length === 0) return null;

  return (
    <section className="py-4 sm:py-6">
      <div className="container mx-auto px-3 sm:px-4">
        <SectionHeading title="Customer Reviews" />
        <div className="rounded-lg bg-accent/10 p-2 sm:p-4">
          <div
            ref={railRef}
            className="flex gap-2 sm:gap-4 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {loading
              ? [...Array(3)].map((_, i) => (
                  <div key={i} className={`${CARD} space-y-2`}>
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-5/6" />
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="mt-4 h-4 w-28" />
                  </div>
                ))
              : reviews.map((r) => (
                  <article key={r.id} className={`${CARD} flex flex-col`}>
                    <Quote className="mb-2 h-6 w-6 fill-accent/40 text-accent/40" />
                    <p className="flex-grow text-sm leading-relaxed text-foreground line-clamp-5">{r.review_text}</p>
                    <div className="mt-4 border-t border-border pt-3">
                      <p className="text-sm font-bold text-foreground">{r.reviewer_name}</p>
                      <div className="mt-1 flex items-center gap-0.5" aria-label={`Rated ${r.rating} out of 5`}>
                        {[...Array(5)].map((_, i) => (
                          <Star key={i} className={`h-4 w-4 ${i < r.rating ? "fill-[#f5a623] text-[#f5a623]" : "fill-muted text-muted"}`} />
                        ))}
                      </div>
                    </div>
                  </article>
                ))}
          </div>
        </div>
      </div>
    </section>
  );
}
