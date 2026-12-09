import { Suspense, useEffect, type ReactNode } from "react";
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

function Tabs({ mode }: { mode: "login" | "signup" }) {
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
      <div className="phone-auth-shell fixed inset-0 flex flex-col overflow-hidden">
        {/* Brand banner: logo (links home) and a short welcome line, no photo */}
        <div className="signup-phone-banner">
          <Link to="/" aria-label="Go to desivae home" className="signup-phone-banner-logo">
            <img
              src="/cdn/desivae-logo-transparent.png"
              alt="desivae"
              width={56}
              height={56}
              loading="eager"
              decoding="sync"
              className="h-14 w-14 object-contain"
            />
          </Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-white/80">
            {mode === "login" ? "Sign in to track orders and check out faster" : "Save addresses, track orders and check out faster"}
          </p>
        </div>

        {/* White sheet with form */}
        <div
          className={`flex-1 bg-white rounded-t-[28px] px-5 pt-6 pb-24 shadow-[0_-12px_40px_rgba(0,0,0,0.18)] min-h-0 overflow-y-auto overscroll-contain [&::-webkit-scrollbar]:hidden`}
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          <Tabs mode={mode} />
          <div className="bg-white rounded-2xl p-4">{children}</div>

        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-white overflow-hidden">
      <Header />
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 min-h-0">
        {/* Left — tabbed form */}
        <div className="flex items-start justify-center px-5 sm:px-5 md:px-5 lg:px-5 py-6 md:py-8 bg-white overflow-y-auto min-h-0 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          <div className="w-full max-w-2xl mt-5">
            <Tabs mode={mode} />
            <div className="bg-white rounded-2xl px-4 pb-4">{children}</div>

          </div>
        </div>

        {/* Right: brand panel */}
        <div className="phone-auth-shell hidden md:flex flex-col justify-center px-10 lg:px-16 text-white">
          <h2 className="text-3xl lg:text-4xl font-bold tracking-tight">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-2 max-w-md text-white/80">Authentic Indian products, delivered to your door.</p>
          <ul className="mt-8 space-y-5">
            {PERKS.map(([Icon, title, sub]) => (
              <li key={title} className="flex items-center gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-white/75">{sub}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
