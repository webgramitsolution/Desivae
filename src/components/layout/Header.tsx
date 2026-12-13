import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { 
  Menu, MessageSquare, LogOut, 
  LayoutDashboard, ChevronDown, ChevronRight,
  LifeBuoy, UserRound, Heart, X, Search, ArrowRight
} from "lucide-react";
import { useWishlist } from "@/hooks/useWishlist";

import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { CartSheet } from "@/components/cart/CartSheet";
import { Badge } from "@/components/ui/badge";
import { InstantSearch } from "@/components/search/InstantSearch";
import { supabase } from "@/integrations/supabase/client";
import { useMenuCategories } from "@/hooks/useMenuCategories";
import { useQuery } from "@tanstack/react-query";
import { categoriesQuery } from "@/lib/catalog";
import { COUNTRIES, type CountryCode, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { CountryFlag } from "@/components/layout/CountryFlag";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const categories = useMenuCategories();
  // Desktop hover menu: the category under the mouse and its sub-categories (same cached list the shop pages use)
  const [hoverCat, setHoverCat] = useState<string | null>(null);
  const { data: allCategories = [] } = useQuery(categoriesQuery);
  const hoverSubs = hoverCat ? allCategories.filter((c) => c.parent_id === hoverCat) : [];
  const hovered = categories.find((c) => c.id === hoverCat);
  const [logoUrl, setLogoUrl] = useState("");
  const currentPath = useLocation().pathname;
  const navigate = useNavigate();
  const { user, profile, role, signOut, isLoading } = useAuth();
  

  // Store logo (categories come from useMenuCategories, shared with the footer)
  useEffect(() => {
    let isMounted = true;
    supabase.from("site_settings").select("value").eq("key", "store").maybeSingle().then(({ data }) => {
      const v = data?.value as { logoUrl?: string } | null;
      if (isMounted && v?.logoUrl) setLogoUrl(v.logoUrl);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Location detection removed per request

  return (
    <header className="sticky top-0 left-0 right-0 z-50 bg-white shadow-[0_0_10px_rgba(0,0,0,0.2)]">

      {/* Top bar: tagline left, one static line in the centre, shopping country right */}
      <div className="flex h-7 items-center gap-3 bg-primary px-3 text-white sm:px-5">
        <span className="hidden flex-1 text-[10px] font-semibold uppercase tracking-[1.2px] md:block">Shipped from India</span>
        <span className="min-w-0 flex-1 truncate text-xs md:flex-none md:text-center">Authentic Indian products, delivered worldwide</span>
        <span className="flex justify-end md:flex-1"><CountrySelect /></span>
      </div>

      {/* Main Header - White/Card */}
      <div className="bg-white" onMouseLeave={() => setHoverCat(null)}>
        <div className="px-3 sm:px-5">
          <div className="flex items-center gap-1 sm:gap-4 h-14 lg:h-[56px]">
            {/* Mobile Menu */}
            <Sheet 
              open={isOpen} 
              onOpenChange={(open) => {
                setIsOpen(open);
                if (open) {
                  // Explicitly prevent any auto-focus by blurring current focus
                  setTimeout(() => {
                    const active = document.activeElement as HTMLElement;
                    if (active && active.tagName === 'INPUT') {
                      active.blur();
                    }
                  }, 50);
                }
              }}
            >
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="-ml-1.5 flex-shrink-0 h-9 w-9 lg:hidden" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[300px] max-w-[85vw] border-0 bg-white p-0 text-black">
                <div className="flex h-full flex-col">
                  {/* Wordmark; the sheet's own close button sits top right */}
                  <div className="flex h-14 flex-shrink-0 items-center border-b border-black/10 px-5">
                    <Link to="/" onClick={() => setIsOpen(false)} aria-label="desivae home" className="font-['Jost',system-ui,sans-serif] text-[21px] leading-none tracking-[0.06em] text-black">
                      <span aria-hidden="true">DЄSIVAЄ.</span>
                    </Link>
                  </div>

                  {/* Categories, then help */}
                  <nav className="flex-1 overflow-y-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <div className="divide-y divide-black/10 border-b border-black/10">
                      <Link to="/products" onClick={() => setIsOpen(false)} className="flex items-center justify-between py-3.5 text-[12px] font-semibold uppercase tracking-[1.2px] text-black">
                        Shop all
                        <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                      </Link>
                      {categories.map((cat) => (
                        <Link key={cat.id} to={`/products?category=${cat.slug}`} onClick={() => setIsOpen(false)} className="flex items-center justify-between py-3.5 text-[12px] font-semibold uppercase tracking-[1.2px] text-black">
                          {cat.name}
                          <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                        </Link>
                      ))}
                    </div>
                    <div className="space-y-4 py-5 text-sm">
                      <Link to="/wishlist" onClick={() => setIsOpen(false)} className="block">Wishlist</Link>
                      <Link to="/help" onClick={() => setIsOpen(false)} className="block">Help &amp; FAQ</Link>
                      <Link to="/about-us" onClick={() => setIsOpen(false)} className="block">About us</Link>
                    </div>
                  </nav>

                  {/* Account footer: phones only (the header has no account button there); larger screens use the header */}
                  <div className="flex-shrink-0 space-y-2 border-t border-black/10 bg-[#f9f9f9] p-5 sm:hidden">
                    {user ? (
                      <>
                        <Link to={role === "admin" ? "/admin" : "/dashboard"} onClick={() => setIsOpen(false)} className="flex h-11 w-full items-center justify-center rounded-full text-[11px] font-semibold uppercase tracking-[1.2px] transition-colors bg-primary text-white">
                          {role === "admin" ? "Admin panel" : "My account"}
                        </Link>
                        <button type="button" onClick={() => { setIsOpen(false); navigate("/"); signOut(); }} className="flex h-11 w-full items-center justify-center rounded-full text-[11px] font-semibold uppercase tracking-[1.2px] transition-colors border-2 border-black text-black">
                          Log out
                        </button>
                      </>
                    ) : (
                      <>
                        <Link to="/login" onClick={() => setIsOpen(false)} className="flex h-11 w-full items-center justify-center rounded-full text-[11px] font-semibold uppercase tracking-[1.2px] transition-colors bg-primary text-white">
                          Sign in
                        </Link>
                        <Link to="/signup" onClick={() => setIsOpen(false)} className="flex h-11 w-full items-center justify-center rounded-full text-[11px] font-semibold uppercase tracking-[1.2px] transition-colors border-2 border-black text-black">
                          Create account
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            {/* Logo: text wordmark */}
            <Link to="/" aria-label="desivae home" className="flex-shrink-0 font-['Jost',system-ui,sans-serif] text-[21px] font-normal leading-none tracking-[0.06em] text-black lg:text-[31px]">
              {/* Rounded E (Є) gives the wordmark its look; the link label carries the real name */}
              <span aria-hidden="true">DЄSIVAЄ.</span>
            </Link>

            {/* Desktop: categories inline in the header; smaller screens use the ☰ menu */}
            <nav ref={navRef} aria-label="Categories" className="hidden min-w-0 flex-1 items-stretch self-stretch overflow-x-auto pl-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/products?category=${cat.slug}`}
                  onMouseEnter={() => setHoverCat(cat.id)}
                  onFocus={() => setHoverCat(cat.id)}
                  onClick={() => setHoverCat(null)}
                  aria-current={hoverCat === cat.id ? "true" : undefined}
                  className="flex items-center whitespace-nowrap border-b-2 border-transparent aria-[current=true]:border-black px-2 pt-0.5 text-[11px] font-semibold uppercase tracking-[1.2px] text-black transition-colors hover:border-black xl:px-2.5"
                >
                  {cat.name}
                </Link>
              ))}
            </nav>
            <button
              type="button"
              aria-label="More categories"
              onClick={() => {
                const nav = navRef.current;
                if (!nav) return;
                // At the end, go back to the start
                const atEnd = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4;
                nav.scrollTo({ left: atEnd ? 0 : nav.scrollLeft + nav.clientWidth * 0.7, behavior: "smooth" });
              }}
              className="hidden h-10 w-8 flex-shrink-0 items-center justify-center text-black transition-opacity hover:opacity-60 lg:flex"
            >
              <ArrowRight className="h-5 w-5" strokeWidth={1.5} />
            </button>
            <div className="flex-1 lg:hidden" />

            {/* Search toggle, Country / currency, Account, Cart (icons only) */}
            <div className="flex flex-shrink-0 items-center gap-0.5 sm:gap-1.5">
              <button
                type="button"
                aria-label={searchOpen ? "Close search" : "Search"}
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((o) => !o)}
                className="flex h-10 w-9 items-center justify-center text-black transition-opacity hover:opacity-60"
              >
                <Search className="h-6 w-6" strokeWidth={1.5} />
              </button>
              <WishlistLink />

              {/* User Menu (hidden on phones: the bottom bar has Account, the ☰ menu has sign in / logout) */}
              {!isLoading && (
                user ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button aria-label="Account menu" className="hidden sm:flex h-10 w-9 items-center justify-center text-black transition-opacity hover:opacity-60">
                        <UserRound className="h-6 w-6" strokeWidth={1.5} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuLabel className="py-2">
                        <p className="font-medium text-sm">{profile?.full_name || "User"}</p>
                        <p className="text-xs text-muted-foreground capitalize">{role || "Buyer"} Account</p>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {role === "admin" ? (
                        <Link to="/admin">
                          <DropdownMenuItem className="text-sm font-semibold text-accent">
                            <LayoutDashboard className="h-4 w-4 mr-2" />
                            Admin Panel
                          </DropdownMenuItem>
                        </Link>
                      ) : (
                        <Link to="/dashboard">
                          <DropdownMenuItem className="text-sm">
                            <LayoutDashboard className="h-4 w-4 mr-2" />
                            My Dashboard
                          </DropdownMenuItem>
                        </Link>
                      )}
                      <Link to="/chat">
                        <DropdownMenuItem className="text-sm">
                          <MessageSquare className="h-4 w-4 mr-2" />
                          Messages
                        </DropdownMenuItem>
                      </Link>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => { navigate("/"); signOut(); }} className="text-destructive text-sm">
                        <LogOut className="h-4 w-4 mr-2" />
                        Logout
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Link
                    to="/login"
                    aria-label="Login or register"
                    className="hidden sm:flex h-10 w-9 items-center justify-center text-black transition-opacity hover:opacity-60"
                  >
                    <UserRound className="h-6 w-6" strokeWidth={1.5} />
                  </Link>
                )
              )}

              <CartSheet />
            </div>
          </div>
        </div>

        {/* Desktop hover menu: sub-categories of the category under the mouse */}
        {hovered && hoverSubs.length > 0 && (
          <div className="absolute inset-x-0 top-full hidden border-t border-black/10 bg-white shadow-[0_10px_20px_-10px_rgba(0,0,0,0.25)] lg:block">
            <div className="grid max-h-[60vh] grid-cols-4 gap-x-8 gap-y-1 overflow-y-auto px-5 py-5 xl:grid-cols-6">
              <Link
                to={`/products?category=${hovered.slug}`}
                onClick={() => setHoverCat(null)}
                className="col-span-full mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[1.2px] text-black hover:underline"
              >
                Shop all {hovered.name}
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              {hoverSubs.map((sub) => (
                <Link
                  key={sub.id}
                  to={`/products?category=${sub.slug}`}
                  onClick={() => setHoverCat(null)}
                  className="rounded-md px-2 py-2 text-sm text-black/80 transition-colors hover:bg-[#f9f9f9] hover:text-black"
                >
                  {sub.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Search panel: opens from the search icon; big pill field with its own close button */}
      {searchOpen && (
        <div className="flex items-center gap-2 bg-[#f9f9f9] px-3 py-3 sm:gap-4 sm:px-[30px] sm:py-4">
          <InstantSearch
            className="min-w-0 flex-1 [&_input]:!h-12 [&_input]:!rounded-full [&_input]:!border-0 [&_input]:!bg-white [&_input]:!ring-0 [&_input]:!ring-offset-0 [&_input]:!pl-5 [&_input]:!text-lg [&_input]:!shadow-none sm:[&_input]:!h-[58px] sm:[&_input]:!pl-6 sm:[&_input]:!text-[28px] lg:[&_input]:!text-4xl"
            placeholder="Find a product"
            staticPlaceholder
            autoFocus
            onClose={() => setSearchOpen(false)}
          />
          <button type="button" aria-label="Close search" onClick={() => setSearchOpen(false)} className="flex h-10 w-10 flex-shrink-0 items-center justify-center text-black transition-opacity hover:opacity-60">
            <X className="h-7 w-7" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </header>
  );
}

function WishlistLink() {
  const count = useWishlist().ids.length;
  return (
    <Link to="/wishlist" aria-label={`Wishlist, ${count} items`} className="relative flex h-10 w-9 items-center justify-center text-black transition-opacity hover:opacity-60">
      <Heart className="h-6 w-6" strokeWidth={1.5} />
      {count > 0 && (
        <span className="absolute -right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#4f0341] px-1 text-[10px] font-semibold text-white">{count}</span>
      )}
    </Link>
  );
}

function CountrySelect() {
  const { country, setCountry } = useDeliveryLocation();
  const current = COUNTRIES[country];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Shopping in ${current.name}. Change country`}
          className="group flex h-7 shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-semibold uppercase tracking-[1.2px] text-white transition-opacity hover:opacity-80"
        >
          <span>{current.short}/{current.currency}</span>
          <ChevronDown className="h-3 w-3 transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className="max-h-80 w-48 overflow-y-auto p-0">
        {(Object.keys(COUNTRIES) as CountryCode[]).map((code) => (
          <DropdownMenuItem
            key={code}
            onClick={() => setCountry(code)}
            className={cn("group gap-3 rounded-none border-b px-3 py-2.5 last:border-b-0 data-[highlighted]:text-white", code === country && "bg-muted")}
          >
            <CountryFlag code={code} className="h-7 w-7" />
            <span className="leading-tight">
              <span className="block text-sm font-semibold">{COUNTRIES[code].short} {COUNTRIES[code].symbol}</span>
              <span className="block text-xs text-muted-foreground group-data-[highlighted]:text-white/90">{COUNTRIES[code].name}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
