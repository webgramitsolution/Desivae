import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Heart, ShieldCheck, Truck } from "lucide-react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { useIsMobile } from "@/hooks/use-mobile";


// Shown beside the form on desktop
const PERKS = [
  [Truck, "Tracked delivery", "From India to the USA, UK, Canada and Australia"],
  [ShieldCheck, "Secure checkout", "Your details stay protected"],
  [Heart, "Faster next time", "Saved addresses and order history in one place"],
] as const;

const BRAND = "hsl(var(--accent))";

function Tabs({ mode, phone = false }: { mode: "login" | "signup"; phone?: boolean }) {
  if (phone) {
    const tab = (active: boolean) =>
      `relative z-10 flex-1 rounded-full py-3 text-center text-base font-medium transition-colors duration-300 ${active ? "text-white" : "text-[#2a2550]"}`;
    return (
      <div className="relative flex w-full rounded-full bg-[#f3f1fb] p-1.5">
        <Link to="/login" className={tab(mode === "login")}>Login</Link>
        <Link to="/signup" className={tab(mode === "signup")}>Signup</Link>
        <div
          aria-hidden="true"
          className="absolute bottom-1.5 top-1.5 w-[calc(50%-6px)] rounded-full shadow-[0_8px_20px_-8px_hsl(var(--accent))] transition-all duration-300 ease-out"
          style={{ left: mode === "login" ? "6px" : "50%", backgroundColor: BRAND }}
        />
      </div>
    );
  }
  return (
    <div className="flex bg-[#F5F5F5] p-1 rounded-full mb-8 relative w-full border border-gray-100">
      <Link
        to="/login"
        className={`flex-1 py-2.5 text-sm font-semibold text-center rounded-full transition-all duration-300 relative z-10 ${
          mode === "login" ? "text-white shadow-md" : "text-gray-500 hover:text-gray-700"
        }`}
      >
        Login
      </Link>
      <Link
        to="/signup"
        className={`flex-1 py-2.5 text-sm font-semibold text-center rounded-full transition-all duration-300 relative z-10 ${
          mode === "signup" ? "text-white shadow-md" : "text-gray-500 hover:text-gray-700"
        }`}
      >
        Signup
      </Link>
      <div
        className="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full transition-all duration-300 ease-out shadow-lg"
        style={{
          left: mode === "login" ? "4px" : "calc(50%)",
          backgroundColor: BRAND,
        }}
      />
    </div>
  );
}

/**
 * Layout route for /login and /signup. It stays mounted while switching between the two, so the
 * tab pill slides and only the form changes (no full-screen reload flash).
 */
export function AuthShell({ mode: fixedMode, children: content }: { mode?: "login" | "signup"; children?: ReactNode }) {
  const path = useLocation().pathname;
  const mode = fixedMode ?? (path.startsWith("/signup") ? "signup" : "login");
  // Pages that wrap themselves (onboarding) pass children; the /login and /signup routes render through the outlet
  const children = content ?? (
    <Suspense fallback={<div className="h-64" />}>
      <Outlet />
    </Suspense>
  );

  // Fetch both forms up front so the first tab switch is instant
  useEffect(() => {
    void import("@/pages/Login");
    void import("@/pages/Signup");
  }, []);

  const isMobile = useIsMobile();

  // Phone sheet follows its content height so the banner above grows/shrinks smoothly
  const sheetInner = useRef<HTMLDivElement>(null);
  const [sheetHeight, setSheetHeight] = useState<number>();
  useLayoutEffect(() => {
    const el = sheetInner.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSheetHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile]);

  // Both auth pages stay app-like: the banner stays fixed, only the form sheet scrolls.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  if (isMobile) {
    return (
      // Fixed to the screen: nothing scrolls or bounces (the sheet only scrolls on very short screens)
      <div className="phone-auth-shell fixed inset-0 flex touch-manipulation flex-col overflow-hidden overscroll-none">
        {/* Brand banner: soft circles and the logo tile (links home) */}
        <div className="relative flex min-h-[140px] flex-1 touch-none items-center justify-center overflow-hidden pb-8">
          <span aria-hidden="true" className="absolute -left-24 -top-28 h-72 w-72 rounded-full bg-white/[0.07]" />
          <span aria-hidden="true" className="absolute -right-24 top-4 h-64 w-64 rounded-full bg-white/[0.07]" />
          <span aria-hidden="true" className="absolute -bottom-20 right-6 h-48 w-48 rounded-full bg-white/[0.05]" />
          <Link
            to="/"
            aria-label="Go to desivae home"
            className="relative grid h-[100px] w-[100px] place-items-center rounded-[28px] bg-white shadow-[0_16px_32px_-12px_rgba(20,10,80,0.5)]"
          >
            <img src="/cdn/desivae-logo-transparent.png" alt="desivae" width={80} height={80} loading="eager" decoding="sync" className="h-20 w-20 object-contain" />
          </Link>
          <h1 className="sr-only">{mode === "login" ? "Login" : "Create your account"}</h1>
        </div>

        {/* White sheet: as tall as its form (no empty space under the button), height glides when the tab changes */}
        <div
          className="-mt-8 max-h-[calc(100dvh-140px)] shrink-0 overflow-y-auto overflow-x-hidden overscroll-none rounded-t-[36px] bg-white [&::-webkit-scrollbar]:hidden"
          style={{ height: sheetHeight, scrollbarWidth: "none", transition: "height 300ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        >
          <div ref={sheetInner} className="px-5 pb-[calc(4.75rem+env(safe-area-inset-bottom))] pt-6">
            <Tabs mode={mode} phone />
            <div className="phone-auth-form mt-6">{children}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-white overflow-hidden">
      <Header />
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 min-h-0">
        {/* Left — tabbed form, centred in the column (scrolls only if the window is very short) */}
        <div className="flex min-h-0 flex-col overflow-y-auto bg-white px-4 py-8 lg:px-6 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
          <div className="m-auto w-full max-w-lg">
            <Tabs mode={mode} />
            <div className="bg-white pb-4">{children}</div>
          </div>
        </div>

        {/* Right: light, minimal brand panel */}
        <div className="relative hidden min-h-0 overflow-hidden border-l border-[#ecebf7] bg-[#f7f6ff] md:flex md:flex-col md:justify-center md:px-10 lg:px-16">
          <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#5a4fcf]/[0.07]" />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full border-[40px] border-[#5a4fcf]/[0.05]" />
          <div className="relative max-w-md">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#5a4fcf]">desivae</span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#1b1740] lg:text-4xl">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p className="mt-2 text-[#5f5a7a]">Authentic Indian products, delivered to your door.</p>
            <ul className="mt-10 divide-y divide-[#e7e5f5]">
              {PERKS.map(([Icon, title, sub]) => (
                <li key={title} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#5a4fcf] shadow-[0_4px_12px_-6px_rgba(90,79,207,0.35)] ring-1 ring-[#ecebf7]">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-[#1b1740]">{title}</span>
                    <span className="block text-sm text-[#6b6788]">{sub}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
