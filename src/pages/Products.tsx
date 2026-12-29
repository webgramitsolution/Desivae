import { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CategoryCircle } from "@/components/home/PromoBanners";
import { CategoryBanner, type BannerSlide } from "@/components/products/CategoryBanner";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Package, Filter, Grid3X3, List, SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/products/ProductCard";
import { Link } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { inCategory } from "@/lib/categoryTree";
import { loadCategories } from "@/hooks/useMenuCategories";
import { useAuth } from "@/contexts/AuthContext";
import { SEOHead, SchemaGenerators } from "@/components/SEOHead";
import { SignedImage } from "@/components/common/SignedImage";

const PAGE = 24; // cards added each time the visitor nears the end of the list

interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  images: string[] | null;
  guest_price: number;
  retail_price: number;
  shop_price: number;
  regular_price: number;
  shop_moq: number;
  retail_moq: number;
  has_variations: boolean | null;
  category: { name: string; id: string } | null;
  category_id: string | null;
}

interface Category {
  id: string;
  name: string;
  slug: string;
  banner_image: string | null;
  image_url: string | null;
  description?: string | null;
}

/** Main category at the top of the branch. */
function topCategory<T extends { id: string; parent_id: string | null }>(rows: T[], from: T): T {
  const parent = rows.find((c) => c.id === from.parent_id);
  return parent ? topCategory(rows, parent) : from;
}

function FilterSidebar({
  categories,
  selectedCategory,
  onCategoryChange,
  variant = "sidebar",
}: {
  categories: Category[];
  selectedCategory: string;
  onCategoryChange: (id: string) => void;
  variant?: "sidebar" | "sheet";
}) {
  const isSheet = variant === "sheet";
  const [moq, setMoq] = useState<string>("");

  const CategoryRow = ({ id, label }: { id: string; label: string }) => {
    const active = selectedCategory === id;
    return (
      <button
        type="button"
        onClick={() => onCategoryChange(id)}
        className={`group w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all ${
          active
            ? "bg-accent/10 ring-1 ring-accent/30 shadow-sm"
            : "hover:bg-secondary/60 ring-1 ring-transparent"
        }`}
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
            active ? "bg-accent border-accent" : "border-muted-foreground/40 group-hover:border-accent/50"
          }`}
        >
          {active && <span className="h-2 w-2 rounded-full bg-accent-foreground" />}
        </span>
        <span className={`text-sm ${active ? "font-semibold text-foreground" : "text-foreground/80"}`}>
          {label}
        </span>
      </button>
    );
  };

  const MoqChip = ({ range }: { range: string }) => {
    const active = moq === range;
    return (
      <button
        type="button"
        onClick={() => setMoq(active ? "" : range)}
        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
          active
            ? "bg-accent text-accent-foreground border-accent shadow-sm"
            : "bg-background text-foreground/70 border-border hover:border-accent/40 hover:text-foreground"
        }`}
      >
        {range} units
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {isSheet && (
        <div className="-mx-1 rounded-2xl bg-gradient-to-br from-accent/10 via-accent/5 to-transparent p-4 border border-accent/15">
          <div className="text-[11px] font-bold uppercase tracking-wider text-accent">Refine</div>
          <div className="mt-0.5 text-sm text-muted-foreground">
            Narrow the catalog to exactly what you need.
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-semibold text-foreground">Categories</h3>
          {selectedCategory && (
            <button
              onClick={() => onCategoryChange("")}
              className="text-[11px] font-medium text-accent hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="space-y-1">
          <CategoryRow id="" label="All Products" />
          {categories.map((cat) => (
            <CategoryRow key={cat.id} id={cat.id} label={cat.name} />
          ))}
        </div>
      </div>

      <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent" />

      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-semibold text-foreground">Minimum Order</h3>
          {moq && (
            <button onClick={() => setMoq("")} className="text-[11px] font-medium text-accent hover:underline">
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {["1-50", "51-100", "101-500", "500+"].map((r) => (
            <MoqChip key={r} range={r} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Products() {
  const { user, role } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortBy, setSortBy] = useState("featured");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  // Top-level and sub-categories, so a sub-category slug in the URL filters too
  const [allCategories, setAllCategories] = useState<(Category & { parent_id: string | null })[]>([]);
  const brandId = searchParams.get("brand");
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "");
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [categoriesReady, setCategoriesReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [visible, setVisible] = useState(PAGE);
  const moreRef = useRef<HTMLDivElement>(null);
  const [categoryBanner, setCategoryBanner] = useState<{ id: string; name: string; banner_image: string | null; description: string | null; artSlug: string } | null>(null);
  const [subCategories, setSubCategories] = useState<Category[]>([]);

  const buyerType: "guest" | "shop" | "retail" = !user ? "guest" : role === "shop" ? "shop" : role === "retail" ? "retail" : "guest";

  const getDisplayPrice = (p: Product) => {
    if (buyerType === "shop") return p.shop_price;
    if (buyerType === "retail") return p.retail_price;
    return p.guest_price;
  };

  const getMrp = (p: Product) => p.regular_price > 0 ? p.regular_price : p.guest_price;

  const getDiscount = (p: Product) => {
    const price = getDisplayPrice(p);
    const mrp = getMrp(p);
    if (mrp <= 0 || price >= mrp) return 0;
    return Math.round(((mrp - price) / mrp) * 100);
  };

  const getPriceLabel = () => {
    if (buyerType === "shop") return "Wholesaler";
    if (buyerType === "retail") return "Retailer";
    return null;
  };

  // Category banner slides: the category itself, then up to three of its sub-categories.
  // On the all-products page, one slide per top-level category.
  const bannerSlides = useMemo<BannerSlide[]>(() => {
    const kids = (id: string) => allCategories.filter((c) => c.parent_id === id);
    const slideFor = (c: (typeof allCategories)[number], artSlug: string): BannerSlide => ({
      key: c.id,
      title: c.name,
      subtitle: c.description?.trim() || `Explore our ${c.name} collection, shipped to the USA, UK, Canada and Australia.`,
      href: `/products?category=${encodeURIComponent(c.slug)}`,
      categoryFilter: inCategory(allCategories, c.id),
      artSlug,
      image: c.banner_image,
      photo: c.image_url || topCategory(allCategories, c).image_url,
    });
    if (!selectedCategory) return allCategories.filter((c) => !c.parent_id).map((c) => slideFor(c, c.slug));
    const match = allCategories.find((c) => c.slug === selectedCategory || c.id === selectedCategory);
    if (!match) return [];
    const artSlug = topCategory(allCategories, match).slug;
    return [slideFor(match, artSlug), ...kids(match.id).slice(0, 3).map((k) => slideFor(k, artSlug))];
  }, [selectedCategory, allCategories]);

  // Sync URL params
  useEffect(() => {
    const cat = searchParams.get("category");
    const search = searchParams.get("search");
    setSelectedCategory(cat || "");
    setSearchQuery(search || "");
  }, [searchParams]);


  const clearSearch = () => {
    setSearchQuery("");
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("search");
    setSearchParams(newParams);
  };

  const clearCategory = () => {
    setSelectedCategory("");
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("category");
    setSearchParams(newParams);
  };

  useEffect(() => {
    let alive = true;
    loadCategories().then((data) => {
      if (!alive) return;
      setAllCategories(data);
      setCategories(data.filter((c) => !c.parent_id));
      setCategoriesReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Fetch category banner and sub-categories when a category is selected
  useEffect(() => {
    const showCategoryDetails = () => {
      if (!selectedCategory || allCategories.length === 0) {
        setCategoryBanner(null);
        setSubCategories([]);
        return;
      }
      const match = allCategories.find(c => c.slug === selectedCategory || c.id === selectedCategory);
      if (match) {
        setCategoryBanner({
          id: match.id,
          name: match.name,
          banner_image: match.banner_image,
          description: match.description ?? null,
          // A sub-category borrows its main category artwork
          artSlug: topCategory(allCategories, match).slug,
        });

        setSubCategories(allCategories.filter((c) => c.parent_id === match.id));
      } else {
        setCategoryBanner(null);
        setSubCategories([]);
      }
    };
    showCategoryDetails();
  }, [selectedCategory, allCategories]);

  useEffect(() => {
    // A category page needs the category list first; without it this would load the whole shop
    if (selectedCategory && !categoriesReady) return;
    let alive = true; // a slower answer for the previous category must not replace this one
    const fetchProducts = async () => {
      setIsLoading(true);
      const categoryMatch = selectedCategory
        ? allCategories.find((c) => c.slug === selectedCategory || c.id === selectedCategory)
        : undefined;
      // Menu groups such as "Shop by Brands" hold brand names: those pages list the brand's products
      let menuBrandId: string | undefined;
      if (categoryMatch?.parent_id && !allCategories.some((c) => c.parent_id === categoryMatch.id)) {
        const { data: brand } = await supabase.from("brands").select("id").eq("is_active", true).eq("name", categoryMatch.name).limit(1).maybeSingle();
        menuBrandId = brand?.id;
      }
      let query = supabase
        .from("products")
        .select(`
          id,
          name,
          slug,
          short_description,
          images,
          guest_price,
          retail_price,
          shop_price,
          regular_price,
          shop_moq,
          retail_moq,
          has_variations,
          category_id,
          category:categories${categoryMatch && !menuBrandId ? "!inner" : ""}(id, name)
        ` as "*")
        .eq("is_active", true);

      // Filter by category slug or id
      if (menuBrandId) query = query.eq("brand_id", menuBrandId);
      // A parent category also lists the products of everything below it
      else if (categoryMatch) query = query.or(inCategory(allCategories, categoryMatch.id), { referencedTable: "category" });
      if (brandId) query = query.eq("brand_id", brandId);

      // Search filter
      if (searchQuery) {
        query = query.ilike("name", `%${searchQuery}%`);
      }

      const { data, error } = await query;
      if (!alive) return;

      if (!error && data) {
        setProducts(data as unknown as Product[]);
      }
      setIsLoading(false);
    };

    fetchProducts();
    return () => {
      alive = false;
    };
  // The category list only matters when a category is open, so "all products" loads once
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, searchQuery, brandId, selectedCategory ? allCategories : null]);

  useEffect(() => setVisible(PAGE), [products, sortBy]);

  const hasMore = !isLoading && visible < products.length;
  useEffect(() => {
    if (!hasMore || !moreRef.current) return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible((n) => n + PAGE), { rootMargin: "1000px 0px" });
    seen.observe(moreRef.current);
    return () => seen.disconnect();
  }, [hasMore, visible]);

  // Sort products
  const sortedProducts = [...products].sort((a, b) => {
    switch (sortBy) {
      case "moq-low":
        return a.shop_moq - b.shop_moq;
      case "moq-high":
        return b.shop_moq - a.shop_moq;
      case "name-az":
        return a.name.localeCompare(b.name);
      case "name-za":
        return b.name.localeCompare(a.name);
      default:
        return 0;
    }
  });

  return (
    <div className="min-h-screen bg-background overflow-x-clip">
      <SEOHead
        title={categoryBanner?.name ? `${categoryBanner.name} — Buy Online at desivae` : "Shop All Indian Products Online | desivae"}
        description={categoryBanner?.name
          ? `Shop ${categoryBanner.name} at desivae. Authentic Indian products shipped from India to the USA, UK, Canada and Australia.`
          : "Shop authentic Indian food and snacks, clothing, beauty, home decor and pooja essentials at desivae. Shipped from India to the USA, UK, Canada and Australia."}
        keywords={`${categoryBanner?.name || "desivae"}, buy ${categoryBanner?.name || "Indian products"} online, Indian store USA, UK, Canada, Australia`}
        jsonLd={[
          SchemaGenerators.collectionPage(
            categoryBanner?.name ? `${categoryBanner.name} — desivae` : "All Products — desivae",
            categoryBanner?.name
              ? `Shop from desivae, shipped from India to the USA, UK, Canada and Australia.`
              : "Browse the complete desivae catalogue of devotional offerings.",
            "https://desivae.com/products"
          ),
          SchemaGenerators.breadcrumb([
            { name: "Home", url: "https://desivae.com/" },
            { name: "Products", url: "https://desivae.com/products" },
            ...(categoryBanner?.name
              ? [{ name: categoryBanner.name, url: `https://desivae.com/products?category=${encodeURIComponent(selectedCategory)}` }]
              : []),
          ]),
        ]}
      />
      <Header />
      <main className="pt-4 pb-10 sm:pb-12 overflow-x-clip">
        <div className="container mx-auto px-3 sm:px-4 overflow-x-clip">
          {/* Category Banner */}
          {bannerSlides.length > 0 ? (
            <div className="mb-6">
              {categoryBanner && <h1 className="sr-only">{categoryBanner.name}</h1>}
              <CategoryBanner slides={bannerSlides} couponCategoryId={categoryBanner?.id ?? null} />
            </div>
          ) : selectedCategory ? (
            <div className="mb-6">
              <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">{categoryBanner?.name || selectedCategory}</h1>
            </div>
          ) : null}

          {/* Sub-categories: under the banner, round pictures like the home page when every one has a photo, otherwise name buttons */}
          {subCategories.length > 0 && !subCategories.every((s) => s.image_url) && (
            <nav aria-label="Sub-categories" className="mb-6 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap">
              {subCategories.map((sub) => (
                <Link key={sub.id} to={`/products?category=${sub.slug}`} className="shrink-0 rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground transition-colors hover:border-primary hover:bg-muted">
                  {sub.name}
                </Link>
              ))}
            </nav>
          )}
          {subCategories.length > 0 && subCategories.every((s) => s.image_url) && (
            <nav
              aria-label="Sub-categories"
              className="-mx-3 mb-6 flex snap-x snap-mandatory gap-2 overflow-x-auto bg-promo-category px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-4 sm:gap-4 sm:px-4 sm:py-4 lg:gap-5 [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto"
            >
              {subCategories.map((sub, i) => (
                <Link
                  key={sub.id}
                  to={`/products?category=${sub.slug}`}
                  aria-label={sub.name}
                  className="group block w-[calc((100%-2rem)/5)] shrink-0 snap-start sm:w-[118px] lg:w-[150px]"
                >
                  <CategoryCircle name={sub.name} imageUrl={(sub as { image_url?: string | null }).image_url ?? null} eager={i < 5} />
                </Link>
              ))}
            </nav>
          )}

          {/* Visible page heading so crawlers, screen readers and shoppers all get the page name,
              even when the mobile banner is showing (no visible category h1). */}
          {!selectedCategory && (
            <h1 className="sr-only">
              Shop all authentic Indian products at desivae
            </h1>
          )}

          {/* Sub-categories */}
          {/* Active Filters (search only — category badge hidden) */}
          {searchQuery && (
            <div className="flex flex-wrap gap-2 mb-4">
              <Badge variant="secondary" className="gap-1 pr-1">
                Search: {searchQuery}
                <button onClick={clearSearch} className="ml-1 hover:bg-muted rounded p-0.5">
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            </div>
          )}

          <div className="flex gap-4 min-w-0">
            {/* Desktop Filter Sidebar */}
            <div className="hidden lg:block w-64 flex-shrink-0">
              <div className="sticky top-36 max-h-[calc(100dvh-10rem)] overflow-y-auto bg-card rounded-xl p-6 shadow-card border border-border">
                <h2 className="font-display font-semibold text-lg mb-4 flex items-center gap-2">
                  <Filter className="h-5 w-5" />
                  Filters
                </h2>
                <FilterSidebar 
                  categories={categories}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                />
              </div>
            </div>

            {/* Products Grid */}
            <div className="flex-1 min-w-0">
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-3 mb-6 bg-card rounded-xl p-2 sm:p-4 shadow-card border border-border max-w-full overflow-hidden">
                <p className="text-sm text-muted-foreground hidden sm:block">
                  Showing <span className="font-medium text-foreground">{sortedProducts.length}</span> products
                </p>

                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-none justify-between sm:justify-end">

                  {/* Mobile Filter Button */}
                  <Sheet>
                    <SheetTrigger asChild className="lg:hidden">
                        <Button variant="outline" size="sm" className="gap-1.5 h-9 px-3 sm:px-6 sm:h-10 shrink-0">
                        <SlidersHorizontal className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        Filters
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="left" className="w-[85vw] sm:w-96 p-0 border-r border-border/60 bg-background">
                      <div className="relative">
                        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-br from-accent/20 via-accent/5 to-transparent pointer-events-none" />
                        <SheetHeader className="relative px-5 pt-6 pb-4">
                          <SheetTitle className="flex items-center gap-2.5 text-lg font-display font-bold">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-foreground shadow-sm">
                              <SlidersHorizontal className="h-4 w-4" />
                            </span>
                            Filters
                          </SheetTitle>
                        </SheetHeader>
                      </div>
                      <div className="px-5 pb-8 overflow-y-auto max-h-[calc(100dvh-6rem)]">
                        <FilterSidebar
                          categories={categories}
                          selectedCategory={selectedCategory}
                          onCategoryChange={setSelectedCategory}
                          variant="sheet"
                        />
                      </div>
                    </SheetContent>
                  </Sheet>

                  {/* Sort */}
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger className="h-9 sm:h-10 flex-1 sm:flex-none sm:w-44 sm:max-w-[45vw] text-sm">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="featured">Featured</SelectItem>
                      <SelectItem value="moq-low">MOQ: Low to High</SelectItem>
                      <SelectItem value="moq-high">MOQ: High to Low</SelectItem>
                      <SelectItem value="name-az">Name: A to Z</SelectItem>
                      <SelectItem value="name-za">Name: Z to A</SelectItem>
                    </SelectContent>
                  </Select>

                  {/* View Toggle */}
                  <div className="hidden sm:flex border border-border rounded-lg overflow-hidden">
                    <button
                      onClick={() => setViewMode("grid")}
                      className={`p-2 ${viewMode === "grid" ? "bg-accent text-accent-foreground" : "bg-card hover:bg-secondary"}`}
                    >
                      <Grid3X3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setViewMode("list")}
                      className={`p-2 ${viewMode === "list" ? "bg-accent text-accent-foreground" : "bg-card hover:bg-secondary"}`}
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Products Grid */}
              {isLoading ? (
                <div className="grid gap-[10px] grid-cols-2 sm:grid-cols-3 md:grid-cols-4 min-w-0">
                  {[...Array(10)].map((_, i) => (
                    <div key={i} className="bg-card rounded-xl overflow-hidden shadow-card border border-border">
                      <div className="aspect-square bg-muted animate-pulse" />
                      <div className="p-3 sm:p-4 space-y-2">
                        <div className="h-4 bg-muted rounded animate-pulse w-3/4" />
                        <div className="h-3 bg-muted rounded animate-pulse" />
                        <div className="h-8 bg-muted rounded animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : sortedProducts.length === 0 ? (
                <div className="text-center py-20">
                  <Package className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-xl font-semibold text-foreground mb-2">No Products Found</h3>
                  <p className="text-muted-foreground mb-6">Try adjusting your filters or browse all products.</p>
                  <Button onClick={() => setSelectedCategory("")} variant="outline">
                    Clear Filters
                  </Button>
                </div>
              ) : (
                <div className={`grid gap-2 sm:gap-3 min-w-0 ${viewMode === "grid" ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4" : "grid-cols-1"}`}>
                  {sortedProducts.slice(0, visible).map((product, index) => (
                    <ProductCard key={product.id} product={product} index={index % PAGE} />
                  ))}
                  {hasMore && <div ref={moreRef} className="col-span-full h-px" aria-hidden="true" />}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
