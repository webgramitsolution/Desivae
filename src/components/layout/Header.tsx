import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { 
  Menu, MessageSquare, LogOut, 
  LayoutDashboard, ChevronDown, ChevronRight,
  LifeBuoy, UserRound, Heart, MapPin
} from "lucide-react";
import { useWishlist } from "@/hooks/useWishlist";

import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { CartSheet } from "@/components/cart/CartSheet";
import { Badge } from "@/components/ui/badge";
import { InstantSearch } from "@/components/search/InstantSearch";
import { supabase } from "@/integrations/supabase/client";
const mobileMenuBanner = { url: "https://ik.imagekit.io/desivae/Banner/ChatGPT%20Image%20Aug%2021,%202026,%2012_41_03%20AM.png?updatedAt=1787331579833", asset_id: "v3" };
const DEFAULT_LOGO_URL = "/cdn/desivae-logo-transparent.png";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { COUNTRIES, type CountryCode, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { CountryFlag } from "@/components/layout/CountryFlag";
import { PostcodeForm } from "@/components/location/PostcodeForm";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SignedImage } from "@/components/common/SignedImage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface BottomMenuItem {
  type: "page" | "category";
  id: string;
  enabled: boolean;
}

const MAIN_CATEGORIES: Category[] = [
  { id: "food-snacks", name: "Food and Snacks", slug: "food-and-snacks" },
  { id: "clothing", name: "Clothing", slug: "clothing" },
  { id: "beauty", name: "Skincare and Beauty", slug: "skincare-and-beauty" },
  { id: "brands", name: "Shop by Brands", slug: "shop-by-brands" },
  { id: "home-kitchen", name: "Home Decor and Kitchen", slug: "home-decor-and-kitchen" },
  { id: "spirituality", name: "Spirituality", slug: "spirituality" },
  { id: "footwear", name: "Footwear", slug: "footwear" },
  { id: "bridal", name: "Bridal Wear", slug: "bridal-wear" },
  { id: "wellness", name: "Wellness", slug: "wellness" },
];
export function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [logoUrl, setLogoUrl] = useState("");
  const currentPath = useLocation().pathname;
  const navigate = useNavigate();
  const { user, profile, role, signOut, isLoading } = useAuth();
  

  // Fetch categories + logo with retry
  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const [catRes, logoRes, bottomMenuRes] = await Promise.all([
            supabase.from("categories").select("id, name, slug").eq("is_active", true).is("parent_id", null).order("sort_order").order("created_at"),
            supabase.from("site_settings").select("value").eq("key", "store").maybeSingle(),
            supabase.from("site_settings").select("value").eq("key", "bottom_menu").maybeSingle(),
          ]);

          if (!isMounted) return;

          const allParentCategories = catRes.data?.length ? catRes.data : MAIN_CATEGORIES;
          const bottomMenuItems = (bottomMenuRes.data?.value as { items?: BottomMenuItem[] } | null)?.items;

          if (Array.isArray(bottomMenuItems)) {
            const selectedCategoryIds = bottomMenuItems
              .filter((item) => item.enabled && item.type === "category" && item.id.startsWith("cat-"))
              .map((item) => item.id.replace("cat-", ""));

            const selectedCategories = selectedCategoryIds
              .map((catId) => allParentCategories.find((cat) => cat.id === catId))
              .filter((cat): cat is Category => Boolean(cat));

            setCategories(selectedCategories.length > 0 ? selectedCategories : allParentCategories);
          } else {
            setCategories(allParentCategories);
          }

          if (logoRes.data?.value) {
            const v = logoRes.data.value as any;
            if (v.logoUrl) setLogoUrl(v.logoUrl);
          }

          if (!catRes.error && !logoRes.error && !bottomMenuRes.error) break;
          if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 500));
        } catch (err) {
          console.error("Header fetch failed:", err);
          if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 500));
        }
      }
    };
    fetchData();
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
          <div className="flex items-center gap-2 sm:gap-5 h-14 sm:h-[72px]">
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
              <SheetTrigger asChild className="md:hidden">
                <Button variant="ghost" size="icon" className="flex-shrink-0 h-9 w-9" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[280px] bg-card p-0 text-foreground">
                <div className="flex flex-col h-full">
                  {/* Mobile Menu Banner (replaces greeting bar) */}
                  <Link
                    to="/products"
                    onClick={() => setIsOpen(false)}
                    className="block w-full overflow-hidden border-b border-border"
                  >
                    <img
                      src={`${mobileMenuBanner.url}?v=${mobileMenuBanner.asset_id}`}
                      alt="desivae — A Divine Taste"
                      className="w-full h-auto object-cover bg-secondary"
                      loading="eager"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.getAttribute('data-fallback') !== "1") {
                          img.setAttribute('data-fallback', '1');
                          img.src = "/placeholder.svg";
                        }
                      }}
                    />
                  </Link>

                {/* Mobile Search */}
                   <div className="p-3 border-b border-border bg-card">
                     <InstantSearch className="[&_input]:bg-card [&_input]:text-foreground [&_input::placeholder]:text-muted-foreground" onClose={() => setIsOpen(false)} autoFocus={false} mobileMenuOpen={isOpen} />
                   </div>

                  {/* Mobile Nav: categories */}
                  <nav className="flex-1 p-3 overflow-y-auto">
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

            <DeliverTo className="hidden md:flex" />

            {/* Search Bar - Desktop (center) */}
            <div className="hidden md:flex flex-1 min-w-0">
              <InstantSearch className="w-full" placeholder="Search for product, brand & more" />
            </div>

            {/* Spacer for mobile */}
            <div className="md:hidden flex-1" />

            {/* Country / currency, Account, Cart */}
            <div className="flex items-center gap-1 sm:gap-3">
              <CountrySelect />
              <WishlistLink />

              {/* User Menu */}
              {!isLoading && (
                user ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button aria-label="Account menu" className="flex h-10 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-foreground transition-colors hover:bg-white/60">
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
                    className="flex h-10 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-foreground transition-colors hover:bg-white/60"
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

      {/* Mobile search row */}
      <div className="border-t border-[#d6d8f5] bg-[#e6e8ff] px-3 pb-2 pt-1 md:hidden">
        <DeliverTo inline className="mb-1 flex w-full py-0.5" />
        <InstantSearch placeholder="Search for product, brand & more" />
      </div>

      {/* Bottom Header - category bar (Desktop/Tablet only) */}
      <div className="hidden md:block border-b border-border bg-card text-foreground shadow-[0_2px_4px_rgba(0,0,0,0.04)]">
        <div className="container mx-auto px-4">
          <nav className="flex h-12 items-center justify-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Link
              to="/products"
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap hover:text-[#5a4fcf]"
            >
              <Menu className="h-4 w-4" />
              All Categories
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/products?category=${cat.slug}`}
                className="px-3 py-1.5 text-sm transition-colors whitespace-nowrap hover:text-[#5a4fcf]"
              >
                {cat.name}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}

/** Shopping country picker: changes currency for every price on the site. */
function DeliverTo({ className, inline = false }: { className?: string; inline?: boolean }) {
  const { country, location } = useDeliveryLocation();
  const [open, setOpen] = useState(false);
  const saved = location?.countryCode === country ? location : null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={cn("min-w-0 shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-foreground hover:bg-white/60", className)}>
          <MapPin className="h-4 w-4 shrink-0" />
          {inline ? (
            <span className="min-w-0 truncate text-xs text-muted-foreground">
              Deliver to <span className="font-semibold text-foreground">{saved ? saved.displayLabel : `${COUNTRIES[country].name} · Add postcode`}</span>
            </span>
          ) : (
          <span className="min-w-0 leading-tight">
            <span className="block max-w-[11rem] truncate text-[11px] text-muted-foreground">Deliver to {saved ? "" : COUNTRIES[country].name}</span>
            <span className="block max-w-[11rem] truncate text-sm font-semibold">{saved ? saved.displayLabel : "Add postcode"}</span>
          </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="w-80">
        <PostcodeForm onSaved={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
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
          className="group flex h-10 items-center gap-1.5 rounded-md px-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-white/60"
        >
          <CountryFlag code={country} />
          {current.short} {current.symbol}
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]:rotate-180" />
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
