import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { CartProvider } from "@/contexts/CartContext";
import { DeliveryLocationProvider } from "@/contexts/DeliveryLocationContext";

import { SecurityHeaders } from "@/components/SecurityHeaders";
import { ScrollToTop } from "@/components/ScrollToTop";
import { BottomNavigation } from "@/components/layout/BottomNavigation";
import { CountryPrompt } from "@/components/location/CountryPrompt";
import { OfferCard } from "@/components/offers/OfferCard";
import { PWAInstallPrompt } from "@/pwa/PWAInstallPrompt";

import { lazy, Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Loader2 } from "lucide-react";
import { RouteCanonical } from "./components/RouteCanonical";
import { categoriesQuery, productsQuery } from "@/lib/catalog";

// Homepage is eager; other pages retain code splitting.
import Index from "./pages/Index";
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const Products = lazy(() => import("./pages/Products"));
const Wishlist = lazy(() => import("./pages/Wishlist"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Chat = lazy(() => import("./pages/Chat"));
const Help = lazy(() => import("./pages/Help"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PageContent = lazy(() => import("./pages/PageContent"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const PWADiagnosticsPage = lazy(() => import("./pages/PWADiagnostics"));
const SEOChecklist = lazy(() => import("./pages/SEOChecklist"));

const BambooVsCottonGuide = lazy(() => import("./pages/guides/BambooVsCottonTowels"));
const SupportWidget = lazy(() => import("./components/support/SupportWidget").then(m => ({ default: m.SupportWidget })));


// Admin child pages load inside the persistent layout's Suspense boundary.
const AdminLayout = lazy(() => import("./components/admin/AdminLayout").then(m => ({ default: m.AdminLayout })));
const AdminLogin = lazy(() => import("./pages/admin/Login"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminUsers = lazy(() => import("./pages/admin/Users"));
const AdminUserCreate = lazy(() => import("./pages/admin/UserCreate"));
const AdminProducts = lazy(() => import("./pages/admin/Products"));
const AdminOrders = lazy(() => import("./pages/admin/Orders"));
const AdminCategories = lazy(() => import("./pages/admin/Categories"));
const AdminBrands = lazy(() => import("./pages/admin/Brands"));
const AdminChat = lazy(() => import("./pages/admin/Chat"));
const AdminNotifications = lazy(() => import("./pages/admin/Notifications"));
const AdminSettings = lazy(() => import("./pages/admin/Settings"));

const AdminOffers = lazy(() => import("./pages/admin/Offers"));
const AdminReviews = lazy(() => import("./pages/admin/Reviews"));
const AdminCustomTabs = lazy(() => import("./pages/admin/CustomTabs"));
const AdminHeroSlides = lazy(() => import("./pages/admin/HeroSlides"));
const AdminPromoBanners = lazy(() => import("./pages/admin/PromoBanners"));
const AdminCoupons = lazy(() => import("./pages/admin/Coupons"));
const AdminPincodes = lazy(() => import("./pages/admin/Pincodes"));

const AdminRoles = lazy(() => import("./pages/admin/Roles"));
const AdminDiagnostics = lazy(() => import("./pages/admin/Diagnostics"));
const AdminContactInquiries = lazy(() => import("./pages/admin/ContactInquiries"));
const AdminBlog = lazy(() => import("./pages/admin/Blog"));
const InvoicePreview = lazy(() => import("./pages/dev/InvoicePreview"));
const AdminHomeMerchandising = lazy(() => import("./pages/admin/HomeMerchandising"));


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 min — reduces repeated network calls (site_settings, categories, etc.)
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Fetch the shop pages and the catalogue while the browser is idle, so the first click on a category opens at once.
if (typeof window !== "undefined") {
  const warm = () => {
    void import("./pages/Products");
    void import("./pages/ProductDetail");
    void queryClient.prefetchQuery(categoriesQuery);
    void queryClient.prefetchQuery(productsQuery);
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 4000 });
  else setTimeout(warm, 2500);
}

const RouteFallback = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <Loader2 className="h-6 w-6 animate-spin text-accent" aria-label="Loading" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <DeliveryLocationProvider>
        <CartProvider>
      <TooltipProvider>
        <SecurityHeaders />
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true }}>
          <ScrollToTop />
          <RouteCanonical />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Index />} />
              <Route element={<AuthShell />}>
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
              </Route>
              <Route path="/products" element={<Products />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/product/:id" element={<ProductDetail />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/help" element={<Help />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/onboarding" element={<Onboarding />} />
              <Route path="/about-us" element={<AboutUs />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="/blog/:slug" element={<BlogPost />} />
              <Route path="/pwa-diagnostics" element={<PWADiagnosticsPage />} />
              <Route path="/seo-checklist" element={<SEOChecklist />} />
              <Route path="/guides/bamboo-towels-benefits" element={<Navigate to="/guides/bamboo-vs-cotton-towels" replace />} />
              <Route path="/guides/bamboo-vs-cotton-towels" element={<BambooVsCottonGuide />} />
              <Route path="/privacy-policy" element={<PageContent pageKey="privacy_policy" title="Privacy Policy" description="How desivae collects, uses, stores, and protects your personal data — including cookies, order history, and marketing preferences." />} />
              <Route path="/terms-of-service" element={<PageContent pageKey="terms_of_service" title="Terms of Service" description="The terms governing your use of desivae — accounts, orders, payments, cancellations, and acceptable use of the marketplace." />} />
              <Route path="/payment-terms" element={<PageContent pageKey="payment_terms" title="Payment Terms" description="Accepted payment methods, invoicing rules, taxes, and refund timing for retail and wholesale orders on desivae." />} />
              <Route path="/shipping-delivery" element={<PageContent pageKey="shipping_delivery" title="Shipping & Delivery" description="Shipping timelines, courier partners, delivery charges, and how desivae handles delayed or damaged shipments across India." />} />
              <Route path="/shipping-policy" element={<Navigate to="/shipping-delivery" replace />} />
              <Route path="/return-policy" element={<Navigate to="/payment-terms" replace />} />


              {/* Admin Routes */}
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="users/new" element={<AdminUserCreate />} />
                <Route path="products" element={<AdminProducts />} />
                <Route path="orders" element={<AdminOrders />} />
                <Route path="categories" element={<AdminCategories />} />
                <Route path="brands" element={<AdminBrands />} />
                <Route path="hero-slides" element={<AdminHeroSlides />} />
                <Route path="promo-banners" element={<AdminPromoBanners />} />
                <Route path="home-merchandising" element={<AdminHomeMerchandising />} />
                <Route path="coupons" element={<AdminCoupons />} />
                <Route path="pincodes" element={<AdminPincodes />} />
                <Route path="chat" element={<AdminChat />} />
                <Route path="notifications" element={<AdminNotifications />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="offers" element={<AdminOffers />} />
                <Route path="reviews" element={<AdminReviews />} />
                <Route path="custom-tabs" element={<AdminCustomTabs />} />
                
                <Route path="roles" element={<AdminRoles />} />
                <Route path="diagnostics" element={<AdminDiagnostics />} />
                <Route path="contact-inquiries" element={<AdminContactInquiries />} />
                <Route path="blog" element={<AdminBlog />} />
                 <Route path="dev/invoice-preview" element={<InvoicePreview />} />
                 
              </Route>

              {/* Catch-all */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          
          <BottomNavigation />
          <CountryPrompt />
          <OfferCard />
          <PWAInstallPrompt />
          <Suspense fallback={null}><SupportWidget /></Suspense>
        </BrowserRouter>

      </TooltipProvider>
        </CartProvider>
      </DeliveryLocationProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
