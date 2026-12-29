import { useEffect, useRef, useState, type ReactNode } from "react";

/** Mounts its children (and so starts their requests) only when the visitor scrolls near them. */
export function NearViewport({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px 0px" });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [near]);
  return near ? <>{children}</> : <div ref={ref} className="min-h-screen" aria-hidden="true" />;
}
