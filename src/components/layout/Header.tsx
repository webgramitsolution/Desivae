import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { 
  Menu, MessageSquare, LogOut, 
  LayoutDashboard, ChevronDown, ChevronRight,
  LifeBuoy, UserRound, Heart, X, Search
} from "lucide-react";
import { useWishlist } from "@/hooks/useWishlist";

import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { CartSheet } from "@/components/cart/CartSheet";
import { Badge } from "@/components/ui/badge";
import { InstantSearch } from "@/components/search/InstantSearch";
import { supabase } from "@/integrations/supabase/client";
import { useMenuCategories } from "@/hooks/useMenuCategories";
const DEFAULT_LOGO_URL = "/cdn/desivae-logo-clear.webp";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { COUNTRIES, type CountryCode, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { CountryFlag } from "@/components/layout/CountryFlag";
import { SignedImage } from "@/components/common/SignedImage";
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
  const categories = useMenuCategories();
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
    <header className="sticky top-0 left-0 right-0 z-50 bg-card shadow-sm">

      {/* Top Announcement Header */}
      <AnnouncementBar />

      {/* Main Header - White/Card */}
      <div className="bg-[#e6e8ff]">
        <div className="container mx-auto px-3 sm:px-4">
          <div className="flex items-center gap-1 sm:gap-5 h-14 sm:h-[72px]">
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
                <Button variant="ghost" size="icon" className="-ml-1.5 flex-shrink-0 h-9 w-9" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[280px] bg-card p-0 text-foreground">
                <div className="flex flex-col h-full">
                  {/* Menu banner: brand panel with the logo, links to all products */}
                  <Link
                    to="/products"
                    onClick={() => setIsOpen(false)}
                    className="phone-auth-shell flex items-center gap-3 px-4 py-5 text-white"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-md">
                      <img src="/cdn/desivae-logo-clear.webp" alt="" className="h-9 w-9 object-contain" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-base font-bold leading-tight">Shop desivae</span>
                      <span className="block text-xs text-white/80">Authentic Indian products, delivered worldwide</span>
                    </span>
                  </Link>

                {/* Mobile Search */}
                   <div className="p-3 border-b border-border bg-card">
                     <InstantSearch className="[&_input]:bg-card [&_input]:text-foreground [&_input::placeholder]:text-muted-foreground" onClose={() => setIsOpen(false)} autoFocus={false} mobileMenuOpen={isOpen} />
                   </div>

                  {/* Mobile Nav: categories */}
                  <nav className="flex-1 p-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                     <p className="px-3 text-xs font-semibold text-foreground uppercase mb-2">Categories</p>
                    <div className="divide-y divide-border border-y border-border">
                      {categories.map((cat) => (
                        <Link
                          key={cat.id}
                          to={`/products?category=${cat.slug}`}
                          onClick={() => setIsOpen(false)}
                           className="group flex items-center justify-between px-3 py-3 text-sm text-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-accent active:text-accent-foreground"
                        >
                          {cat.name}
                           <ChevronRight className="h-4 w-4 text-foreground transition-colors group-hover:text-accent-foreground group-active:text-accent-foreground" />
                        </Link>
                      ))}
                    </div>


                     <p className="px-3 mt-4 text-xs font-semibold text-foreground uppercase mb-2">Support</p>
                    <div className="divide-y divide-border border-y border-border">
                      <Link
                        to="/help"
                        onClick={() => setIsOpen(false)}
                         className="group flex items-center justify-between px-3 py-3 text-sm text-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-accent active:text-accent-foreground"
                      >
                        <span className="flex items-center gap-2">
                           <LifeBuoy className="h-4 w-4 text-accent transition-colors group-hover:text-accent-foreground group-active:text-accent-foreground" /> Help &amp; FAQ
                        </span>
                         <ChevronRight className="h-4 w-4 text-foreground transition-colors group-hover:text-accent-foreground group-active:text-accent-foreground" />
                      </Link>
                    </div>
                  </nav>


                  {/* Mobile Footer */}
                  <div className="p-3 border-t border-border bg-secondary/30">
                    {user ? (
                      <div className="space-y-2">
                        <Link to={role === "admin" ? "/admin" : "/dashboard"} onClick={() => setIsOpen(false)}>
                          <Button variant="outline" className="w-full justify-start gap-2 h-9 text-sm">
                            <LayoutDashboard className="h-4 w-4" />
                            {role === "admin" ? "Admin Panel" : "My Dashboard"}
                          </Button>
                        </Link>
                        <Button onClick={() => { setIsOpen(false); navigate("/"); signOut(); }} variant="destructive" className="w-full h-9 text-sm">
                          <LogOut className="h-4 w-4 mr-2" />
                          Logout
                        </Button>
                      </div>
                    ) : (
                      <Link to="/login" onClick={() => setIsOpen(false)}>
                        <Button className="w-full bg-accent hover:bg-accent-hover h-9 text-sm">
                          Sign In / Register
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            {/* Logo - left */}
            <Link to="/" className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
              {/* Mobile (phone) logo */}
              <SignedImage
                src={DEFAULT_LOGO_URL}
                alt="desivae"
                data-keep-src="true"
                className="h-7 w-auto object-contain mix-blend-multiply sm:hidden"
              />
              {/* Desktop & tablet logo */}
              <img
                src={DEFAULT_LOGO_URL}
                alt="desivae"
                data-keep-src="true"
                className="hidden h-10 w-auto object-contain mix-blend-multiply sm:block"
              />
            </Link>

            <div className="flex-1" />

            {/* Search toggle, Country / currency, Account, Cart */}
            <div className="flex items-center gap-0.5 sm:gap-3">
              <button
                type="button"
                aria-label={searchOpen ? "Close search" : "Search"}
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((o) => !o)}
                className="flex h-10 items-center rounded-md px-1.5 text-foreground transition-colors hover:bg-white/60"
              >
                {searchOpen ? <X className="h-5 w-5" strokeWidth={1.75} /> : <Search className="h-5 w-5" strokeWidth={1.75} />}
              </button>
              <CountrySelect />
              <WishlistLink />

              {/* User Menu (hidden on phones: the bottom bar has Account, the ☰ menu has sign in / logout) */}
              {!isLoading && (
                user ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button aria-label="Account menu" className="hidden h-10 items-center sm:flex gap-1.5 rounded-md px-1.5 text-sm font-medium text-foreground transition-colors hover:bg-white/60">
                        <UserRound className="h-5 w-5" strokeWidth={1.75} />
                        <span className="hidden sm:inline">Account</span>
                        <ChevronDown className="hidden h-3.5 w-3.5 sm:block" />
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
                    className="hidden h-10 items-center sm:flex gap-1.5 rounded-md px-1.5 text-sm font-medium text-foreground transition-colors hover:bg-white/60"
                  >
                    <UserRound className="h-5 w-5" strokeWidth={1.75} />
                    <span className="hidden sm:inline">Login</span>
                  </Link>
                )
              )}

              <CartSheet />
            </div>
          </div>
        </div>
      </div>

      {/* Search bar: opens from the search icon. Categories live in the ☰ menu. */}
      {searchOpen && (
        <div className="border-t border-[#d6d8f5] bg-[#e6e8ff] px-3 py-2">
          <InstantSearch className="mx-auto max-w-2xl" placeholder="Search for product, brand & more" autoFocus onClose={() => setSearchOpen(false)} />
        </div>
      )}
    </header>
  );
}

function WishlistLink() {
  const count = useWishlist().ids.length;
  return (
    <Link to="/wishlist" aria-label={`Wishlist, ${count} items`} className="relative flex h-10 items-center rounded-md px-1.5 text-foreground transition-colors hover:bg-white/60">
      <Heart className="h-5 w-5" strokeWidth={1.75} />
      {count > 0 && (
        <span className="absolute -right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#5a4fcf] px-1 text-[10px] font-semibold text-white">{count}</span>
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
          className="group flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1 text-sm font-semibold text-foreground transition-colors hover:bg-white/60 sm:gap-1.5 sm:px-1.5"
        >
          <CountryFlag code={country} />
          <span>{current.short}<span className="hidden sm:inline">&nbsp;{current.symbol}</span></span>
          <ChevronDown className="hidden h-3.5 w-3.5 transition-transform sm:block group-data-[state=open]:rotate-180" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={8} className="max-h-80 w-48 overflow-y-auto p-0">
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
