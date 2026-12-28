import { useState, useEffect, useRef } from "react";
import { COUNTRIES, usePrice, useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { CreditCard, Truck, FileText, AlertTriangle, CheckCircle, WalletCards, Landmark, HandCoins, ShieldCheck, ShoppingCart, MapPin, Check, Plus, Minus, X, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { SEOHead } from "@/components/SEOHead";
import { CouponInput } from "@/components/checkout/CouponInput";
import { startGuestAccount } from "@/lib/guestAccount";
import { AccountAddresses, ChangePassword } from "@/components/dashboard/AccountSections";
import { getSavedAddresses, type AccountAddress } from "@/lib/accountAddresses";
import { OrderSuccessFlow, type OrderFlowStage } from "@/components/checkout/OrderSuccessFlow";
import { Checkbox } from "@/components/ui/checkbox";
import type { Database } from "@/integrations/supabase/types";

export default function Checkout() {
  const formatPrice = usePrice();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, profile, role } = useAuth();
  const { items, buyerType, getItemPrice, subtotal, tax, allMoqValid, clearCart, updateQuantity, removeFromCart, getItemMoq } = useCart();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderNumber, setOrderNumber] = useState("");
  const [flowStage, setFlowStage] = useState<OrderFlowStage>("idle");
  const [placedTotal, setPlacedTotal] = useState(0);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState<any>(null);
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<"stripe" | "cod">("stripe");
  const [shippingConfig, setShippingConfig] = useState({
    enabled: true,
    freeThreshold: 500,
    rate: 25
  });
  const [billingPhoneValue, setBillingPhoneValue] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [editSelection, setEditSelection] = useState<{ address: AccountAddress } | null>(null);
  const [updatingCart, setUpdatingCart] = useState(false);
  const [addressReady, setAddressReady] = useState(false);
  const addressRef = useRef<HTMLDivElement>(null);
  // Set when a logged-out shopper types an e-mail that already has an account: ask for its password in place
  const [accountEmail, setAccountEmail] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const savedAddresses = getSavedAddresses(user);
  // Pre-fill from what the shopper already chose: the header country they saw prices in, and the
  // "Deliver to" postcode (with its city/state) when it is for that same country.
  const { country: shopCountry, location: deliveryLocation } = useDeliveryLocation();
  const shopCountryName = COUNTRIES[shopCountry].name;
  const presetPlace = deliveryLocation?.countryCode === shopCountry ? deliveryLocation : null;

  function fillAddress(address: AccountAddress) {
    const fields = billingSameAsShipping
      ? { billingFullName: address.name, billingAddress: [address.street, address.landmark].filter(Boolean).join(", "),
          billingCity: address.city, billingState: address.state, billingPostalCode: address.postalCode, billingCountry: shopCountryName }
      : { fullName: address.name, phone: address.phone, address: [address.street, address.landmark].filter(Boolean).join(", "),
          city: address.city, state: address.state, postalCode: address.postalCode, country: shopCountryName };

    for (const [name, value] of Object.entries(fields)) {
      const input = formRef.current?.elements.namedItem(name);
      if (input instanceof HTMLInputElement && typeof value === "string") input.value = value;
    }
    if (billingSameAsShipping) setBillingPhoneValue(address.phone);
    setSelectedAddress(address.id);
  }

  async function changeCart(operation: () => Promise<boolean>) {
    setUpdatingCart(true);
    try { await operation(); } finally { setUpdatingCart(false); }
  }


  // Keep the billing phone in sync once the profile finishes loading
  useEffect(() => {
    if (profile?.phone && !billingPhoneValue) setBillingPhoneValue(profile.phone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.phone]);



  useEffect(() => {
    async function fetchShippingConfig() {
      try {
        const { data: shipData } = await supabase
          .from("site_settings")
          .select("value")
          .eq("key", "shipping_settings")
          .maybeSingle();

        if (shipData?.value) {
          const s = shipData.value as any;
          setShippingConfig({
            enabled: s.enableShipping ?? true,
            freeThreshold: Number(s.freeShippingThreshold || 500),
            rate: Number(s.defaultShippingRate || 25)
          });
        }
      } catch (e) {
        console.error("Error fetching shipping config:", e);
      }
    }
    fetchShippingConfig();
  }, []);

  const shipping = !shippingConfig.enabled ? 0 : (subtotal > shippingConfig.freeThreshold ? 0 : shippingConfig.rate);
  const exclusiveTax = items.reduce((sum, item) => {
    const gst = Number((item.product as any)?.gst_percentage ?? 0);
    const enabled = (item.product as any)?.gst_enabled !== false && gst > 0;
    if (!enabled || (item.product as any)?.gst_pricing_mode === "inclusive") return sum;
    return sum + getItemPrice(item) * item.quantity * (gst / 100);
  }, 0);
  const total = subtotal + exclusiveTax + shipping - couponDiscount;

  const handleCouponApply = (discount: number, coupon: any) => {
    setCouponDiscount(discount);
    setAppliedCoupon(coupon);
  };

  const startStripeCheckout = async (order: any) => {
    const { data, error } = await supabase.functions.invoke("create-stripe-checkout", {
      body: {
        order_id: order.id,
        success_url: `${window.location.origin}/checkout?payment=success&order=${encodeURIComponent(order.order_number)}`,
        cancel_url: `${window.location.origin}/checkout?payment=cancelled`,
      },
    });
    if (error || !data?.url) {
      throw new Error(data?.error || error?.message || "Failed to initialize Stripe checkout");
    }
    window.location.assign(data.url);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (updatingCart) {
      toast({ title: "Cart is updating", description: "Please wait and submit again." });
      return;
    }
    if (!allMoqValid) return;

    setIsSubmitting(true);
    const formData = new FormData(e.currentTarget);
    const flowStartedAt = Date.now();
    if (paymentMethod === "cod") setFlowStage("processing");

    try {
      // Billing fields (Primary)
      const billingFullName = (formData.get("billingFullName") as string)?.trim();
      const billingCompany = (formData.get("billingCompany") as string)?.trim();
      const billingPhone = (formData.get("billingPhone") as string)?.trim();
      const billingEmail = (formData.get("billingEmail") as string)?.trim();
      const billingAddress = (formData.get("billingAddress") as string)?.trim();
      const billingCity = (formData.get("billingCity") as string)?.trim();
      const billingState = (formData.get("billingState") as string)?.trim();
      const billingPostalCode = (formData.get("billingPostalCode") as string)?.trim();
      const billingCountry = (formData.get("billingCountry") as string)?.trim();
      const gstNumber = (formData.get("gstNumber") as string)?.trim();

      // Shipping fields - use billing data if same
      const shippingFullName = billingSameAsShipping ? billingFullName : (formData.get("fullName") as string)?.trim();
      const shippingCompany = billingSameAsShipping ? billingCompany : (formData.get("company") as string)?.trim();
      const shippingPhone = billingSameAsShipping ? billingPhone : (formData.get("phone") as string)?.trim();
      const shippingAddress = billingSameAsShipping ? billingAddress : (formData.get("address") as string)?.trim();
      const shippingCity = billingSameAsShipping ? billingCity : (formData.get("city") as string)?.trim();
      const shippingState = billingSameAsShipping ? billingState : (formData.get("state") as string)?.trim();
      const shippingPostalCode = billingSameAsShipping ? billingPostalCode : (formData.get("postalCode") as string)?.trim();
      const shippingCountry = billingSameAsShipping ? billingCountry : (formData.get("country") as string)?.trim();

      const shippingAddr = {
        full_name: shippingFullName,
        company: shippingCompany,
        address: shippingAddress,
        city: shippingCity,
        state: shippingState,
        postal_code: shippingPostalCode,
        country: shippingCountry,
        phone: shippingPhone,
      };

      const billingAddr = {
        full_name: billingFullName,
        email: billingEmail,
        phone: billingPhone,
        address: billingAddress,
        city: billingCity,
        state: billingState,
        postal_code: billingPostalCode,
        country: billingCountry,
        company_name: billingCompany,
        company: billingCompany,
        gst_number: gstNumber,
      };

      // Logged out: the billing e-mail becomes the account, so there is no separate login step.
      if (!user) {
        if (accountEmail && accountEmail === billingEmail) {
          const { error } = await supabase.auth.signInWithPassword({ email: billingEmail, password: formData.get("accountPassword") as string });
          if (error) throw error;
          // Their saved cart is merged in now, so let them see the new total before ordering.
          setAccountEmail("");
          setFlowStage("idle");
          toast({ title: "You are logged in", description: "Check your cart, then place your order." });
          return;
        }
        const guest = await startGuestAccount(billingEmail, billingFullName);
        if (!guest.ok) {
          if (!guest.exists) throw new Error(guest.message);
          setAccountEmail(billingEmail);
          setFlowStage("idle");
          setTimeout(() => document.getElementById("accountPassword")?.focus(), 50);
          return;
        }
      }

      // Use server-side order creation for price integrity
      const { data: orderResult, error: orderError } = await supabase.functions.invoke("create-order", {
        body: {
          items: items.map((item) => ({
            product_id: item.product_id,
            variation_id: item.variation_id || null,
            quantity: item.quantity,
          })),
          buyer_type: "retail",
          shipping_address: shippingAddr,
          billing_address: billingAddr,
          notes: (formData.get("notes") as string) || null,
          coupon_id: appliedCoupon?.id || null,
          payment_method: paymentMethod,
        },
      });

      if (orderError) {
        let serverMessage = "";
        const errorContext = (orderError as any).context;
        if (errorContext && typeof errorContext.json === "function") {
          try {
            const serverError = await errorContext.json();
            serverMessage = serverError?.error || "";
          } catch {}
        }

        // Check for auth errors - prompt re-login
        const isAuthError =
          serverMessage.toLowerCase().includes("unauthorized") ||
          serverMessage.toLowerCase().includes("invalid authentication") ||
          orderError.message?.toLowerCase().includes("unauthorized") ||
          (errorContext?.status === 401);

        if (isAuthError) {
          console.error("Authentication error during checkout:", serverMessage || orderError.message);
          toast({
            title: "Session Issue",
            description: "There was a problem with your session. Please try logging in again if this persists.",
            variant: "destructive",
          });
          // Only sign out if it's clearly a fatal auth error
          if (serverMessage.toLowerCase().includes("invalid jwt") || serverMessage.toLowerCase().includes("expired")) {
            await supabase.auth.signOut();
            navigate("/login");
          }
          return;
        }

        throw new Error(serverMessage || orderError.message || "Failed to place order");
      }

      if (!orderResult?.success) {
        throw new Error(orderResult?.error || "Order creation failed");
      }

      const order = orderResult.order;

      if (paymentMethod === "stripe") {
        try {
          await startStripeCheckout(order);
        } catch (payErr) {
          const msg = payErr instanceof Error ? payErr.message : "Payment failed";
          toast({ title: "Payment not completed", description: msg, variant: "destructive" });
          setIsSubmitting(false);
          setFlowStage("idle");
          return;
        }
        // The browser is leaving for Stripe; the cart is cleared only when Stripe sends the shopper back paid.
        setFlowStage("processing");
        return;
      }

      setPlacedTotal(total);
      setOrderNumber(order.order_number);
      // Keep the branded processing animation visible for a moment
      const minWait = Math.max(0, (paymentMethod === "cod" ? 2200 : 1400) - (Date.now() - flowStartedAt));
      await new Promise((r) => setTimeout(r, minWait));
      setFlowStage("success");
      setOrderPlaced(true);
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      await clearCart();
      
      toast({
        title: "Order Placed!",
        description: `Your order ${order.order_number} has been placed successfully.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to place order. Please try again.";
      console.error("Error placing order:", error);
      setFlowStage("idle");
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fill empty address boxes once the form is on screen; a country box that still holds one of our
  // shipping countries follows the header choice. Anything the shopper typed is left alone.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const countryNames = Object.values(COUNTRIES).map((c) => c.name);
    const preset: Record<string, string> = {
      billingCountry: shopCountryName,
      country: shopCountryName,
      billingPostalCode: presetPlace?.pincode ?? "",
      postalCode: presetPlace?.pincode ?? "",
      billingCity: presetPlace?.city ?? "",
      city: presetPlace?.city ?? "",
      billingState: presetPlace?.state ?? "",
      state: presetPlace?.state ?? "",
    };
    for (const [name, value] of Object.entries(preset)) {
      const input = form.elements.namedItem(name);
      if (!(input instanceof HTMLInputElement) || !value) continue;
      const isCountry = name === "country" || name === "billingCountry";
      if (!input.value || (isCountry && countryNames.includes(input.value))) input.value = value;
    }
  }, [shopCountryName, presetPlace?.pincode, presetPlace?.city, presetPlace?.state, user?.id, items.length]);

  // Sticky right column that is always shown in full: if it fits on screen it sticks 16px below the
  // 153px header; if it is taller, it scrolls until its bottom (Place Order) is in view and sticks there.
  const summaryColumnRef = useRef<HTMLDivElement>(null);
  const [summaryTop, setSummaryTop] = useState(169);
  useEffect(() => {
    const el = summaryColumnRef.current;
    if (!el) return;
    const update = () => setSummaryTop(Math.min(169, window.innerHeight - el.offsetHeight - 16));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [user?.id, items.length]);

  // Address step is done once every required delivery box is valid. Runs after each render (saved
  // address picked, preset filled, shipping card toggled) and on every keystroke via the form's onInput.
  const refreshAddress = () => setAddressReady(!!addressRef.current && !addressRef.current.querySelector("input:invalid"));
  useEffect(refreshAddress);

  // Back from Stripe: paid → show Order Placed and empty the cart; cancelled → stay on the payment step.
  useEffect(() => {
    const payment = searchParams.get("payment");
    if (!payment || !user) return;
    if (payment === "success") {
      setOrderNumber(searchParams.get("order") || "");
      setOrderPlaced(true);
      clearCart();
    } else {
      toast({ title: "Payment cancelled", description: "Your cart is saved. Choose a payment method and try again.", variant: "destructive" });
    }
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, user?.id]);

  const steps = [[ShoppingCart, "Cart", "checkout-cart"], [MapPin, "Address", "checkout-address"], [CreditCard, "Payment", "checkout-payment"], [Check, "Order Placed", "checkout-place"]] as const;
  const currentStep = orderPlaced ? 3 : addressReady ? 2 : 1;

  function goToStep(index: number, id: string) {
    // Payment and Place Order need a complete address first: point at the first missing box.
    const missing = index >= 1 ? addressRef.current?.querySelector<HTMLInputElement>("input:invalid") : null;
    if (missing) return void missing.reportValidity();
    const target = document.getElementById(id);
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    target?.focus({ preventScroll: true });
  }

  const renderSteps = (interactive: boolean) => (
    <ol aria-label="Checkout progress" className="mt-3 flex w-full max-w-xl items-start">
      {steps.map(([Icon, label, id], index) => {
        const done = index < currentStep;
        const active = index === currentStep;
        const circle = cn("grid h-10 w-10 place-items-center rounded-full border border-[#e4e8df] bg-white text-[#26382f] shadow-sm transition-colors sm:h-11 sm:w-11",
          done && "border-[#26382f] bg-[#e4e8df] text-[#26382f]",
          active && "border-[#26382f] bg-[#26382f] text-white ring-4 ring-[#26382f]/15");
        const content = <><span className={circle}><Icon size={18} /></span><span className={cn((done || active) && "text-[#26382f]")}>{label}</span></>;
        return <li key={label} aria-current={active ? "step" : undefined} className={cn("relative flex flex-1 flex-col items-center text-xs font-semibold text-[#26382f] before:absolute before:right-1/2 before:top-5 before:-z-10 before:h-0.5 before:w-full before:bg-[#d3d9cd] first:before:hidden sm:text-sm sm:before:top-[1.375rem]", (done || active) && "before:bg-[#26382f]")}>
          {interactive
            ? <button type="button" onClick={() => goToStep(index, id)} className="flex flex-col items-center gap-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#26382f]">{content}</button>
            : <span className="flex flex-col items-center gap-1">{content}</span>}
        </li>;
      })}
    </ol>
  );

  if (orderPlaced) {
    return (
      <div className="min-h-screen bg-background">
        <OrderSuccessFlow
          stage={flowStage}
          orderNumber={orderNumber}
          total={placedTotal}
          onStageChange={setFlowStage}
          onViewOrder={() => navigate("/dashboard?tab=orders")}
          onContinue={() => navigate("/products")}
          onClose={() => setFlowStage("idle")}
          onSetPassword={user?.user_metadata['guest'] ? () => setFlowStage("idle") : undefined}
        />
        <Header />
        <main className="pb-20">
          <div className="container mx-auto px-4 pt-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-md mx-auto text-center"
            >
              <div className="mb-8 flex justify-center">{renderSteps(false)}</div>
              <div className="w-20 h-20 mx-auto rounded-full bg-success/10 flex items-center justify-center mb-6">
                <CheckCircle className="h-10 w-10 text-success" />
              </div>
              <h1 className="text-3xl font-display font-bold text-foreground mb-4">
                Order Placed Successfully!
              </h1>
              <p className="text-muted-foreground mb-2">
                Thank you for your order.
              </p>
              <p className="text-lg font-semibold text-foreground mb-8">
                Order Number: <span className="text-accent">{orderNumber}</span>
              </p>
              {user?.user_metadata['guest'] && (
                <div className="mb-8 rounded-xl border bg-card p-4 text-left">
                  <h2 className="font-semibold">Set a password</h2>
                  <p className="text-sm text-muted-foreground">Use it with {user.email} to log in and track this order later.</p>
                  <ChangePassword />
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button onClick={() => navigate("/products")} variant="outline">
                  Continue Shopping
                </Button>
                <Button onClick={() => navigate("/dashboard?tab=orders")} className="bg-gradient-accent">
                  View Order
                </Button>
              </div>
            </motion.div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // While an order is being placed the cart moves into the new account and is empty for a moment.
  if (items.length === 0 && !isSubmitting) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="pb-20">
          <div className="container mx-auto px-4 pt-4 text-center">
            <h1 className="text-2xl font-bold mb-4">Your Cart is Empty</h1>
            <p className="text-muted-foreground mb-6">Add some products to checkout.</p>
            <Button onClick={() => navigate("/products")}>Browse Products</Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background overflow-x-clip">
      <OrderSuccessFlow
        stage={flowStage}
        orderNumber={orderNumber}
        total={total}
        onStageChange={setFlowStage}
        onViewOrder={() => {}}
        onContinue={() => {}}
        onClose={() => {}}
      />
      <SEOHead title="Checkout" description="Complete your order on desivae. Secure checkout with multiple payment options." noIndex />
      <Header />
      
      <main className="bg-[#e4e8df] pb-16">
        {/* Secure checkout hero: full-width sage band, centred title and steps, flowers left and bag right */}
        <section className="relative isolate mb-5 overflow-hidden bg-gradient-to-b from-[#e4e8df] via-[#e4e8df] to-[#f7f5ef] px-4 py-3 sm:py-4">
          <img src="/cdn/checkout-hero-flower.webp?v=2" alt="" aria-hidden="true" fetchPriority="high" className="absolute left-0 top-0 -z-10 h-24 w-auto opacity-70 [mask-image:linear-gradient(to_right,#000_65%,transparent)] xl:h-full xl:opacity-100" />
          <img src="/cdn/checkout-hero-bag.webp?v=2" alt="" aria-hidden="true" className="absolute bottom-0 right-0 -z-10 hidden h-full w-auto [mask-image:linear-gradient(to_left,#000_70%,transparent)] xl:block" />
          <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-px w-10 bg-[#d3d9cd] sm:w-16" />
              <svg viewBox="0 0 24 24" className="h-7 w-7 sm:h-8 sm:w-8">
                <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#26382f" />
                <rect x="9" y="11" width="6" height="5" rx="1" fill="#fff" />
                <path d="M10.2 11V9.6a1.8 1.8 0 0 1 3.6 0V11" stroke="#fff" strokeWidth="1.4" fill="none" />
              </svg>
              <span className="h-px w-10 bg-[#d3d9cd] sm:w-16" />
            </div>
            <h1 className="mt-1 text-2xl font-bold leading-tight text-[#26382f] sm:text-4xl">Secure <span className="text-[#26382f]">Checkout</span></h1>
            <p className="mt-1 text-xs text-[#26382f] sm:text-sm">Your information is safe and secure with us</p>
            {renderSteps(true)}
          </div>
        </section>
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 overflow-x-clip">
          {!allMoqValid && (
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-destructive/10 p-4 text-destructive mb-6">
              <AlertTriangle className="h-5 w-5" />
              <span>Some items don't meet minimum order quantity. Please update your cart.</span>
            </div>
          )}

          <form ref={formRef} onSubmit={handleSubmit} onInput={refreshAddress} className="max-w-full overflow-x-clip">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(400px,0.82fr)] gap-4 md:gap-6 items-start min-w-0">
              {/* Shipping & Billing */}
              <div className="min-w-0 space-y-4">
                {user && <section className="rounded-lg border border-border bg-white p-4 sm:p-5">
                  <AccountAddresses user={user} profile={undefined} onSelect={fillAddress} editSelection={editSelection} />
                  <p className="mt-1 text-sm text-muted-foreground">Choose a saved address or enter your details below.</p>
                  <div className="mt-3 space-y-2">{[...savedAddresses].sort((left, right) => Number(right.isDefault) - Number(left.isDefault)).map(address =>
                    <div key={address.id} className="relative"><button type="button" aria-pressed={selectedAddress === address.id} onClick={() => fillAddress(address)}
                      className="block w-full rounded-lg border p-3 pr-16 text-left text-sm hover:border-[#26382f] aria-pressed:border-[#26382f] aria-pressed:bg-[#e4e8df]">
                      <span className="font-semibold">{address.name}</span><span className="ml-2 rounded bg-[#e4e8df] px-2 py-1 text-xs text-[#26382f]">{address.type}</span>
                      <span className="mt-1 block">{address.street}, {address.city} {address.postalCode}</span><span className="block text-muted-foreground">{address.phone}</span>
                    </button><Button type="button" variant="ghost" size="sm" className="absolute right-2 top-2 text-[#26382f]" onClick={() => setEditSelection({ address })}>Edit</Button></div>)}</div>
                </section>}
                {/* Billing Address (Primary) */}
                <div ref={addressRef} id="checkout-address" tabIndex={-1} className="space-y-4 outline-none">
                <Card className="overflow-hidden max-w-full">
                  <CardHeader className="px-4 sm:px-6 py-4 sm:py-6">
                    <CardTitle className="flex items-center gap-2 text-lg sm:text-xl">
                      <FileText className="h-5 w-5" />
                      Billing & Delivery Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 px-4 sm:px-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                      <div className="space-y-2">
                        <Label htmlFor="billingFullName">Full Name *</Label>
                        <Input
                          id="billingFullName"
                          name="billingFullName"
                          defaultValue={profile?.full_name || ""}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="billingPhone">Phone *</Label>
                        <Input
                          id="billingPhone"
                          name="billingPhone"
                          type="tel"
                          inputMode="tel"
                          pattern="[0-9+\-\s()]{7,15}"
                          title="Enter a valid phone number"
                          value={billingPhoneValue}
                          onChange={(e) => setBillingPhoneValue(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="billingEmail">Email *</Label>
                      <Input 
                        id="billingEmail" 
                        name="billingEmail" 
                        type="email" 
                        defaultValue={user?.email || ""} 
                        onChange={() => setAccountEmail("")}
                        required
                      />
                      {!user && !accountEmail && <p className="text-xs text-muted-foreground">No account needed. Already have one? <Link to="/login?next=/checkout" className="font-medium text-foreground underline">Log in</Link></p>}
                      {!user && accountEmail && (
                        <div className="space-y-2 rounded-lg bg-[#e4e8df] p-3">
                          <Label htmlFor="accountPassword">This email already has an account. Enter its password *</Label>
                          <Input id="accountPassword" name="accountPassword" type="password" autoComplete="current-password" className="bg-white" required />
                          <p className="text-xs text-muted-foreground">Or use a different email to continue without logging in.</p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="billingAddress">Address *</Label>
                      <Input id="billingAddress" name="billingAddress" required />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 min-w-0">
                      <div className="space-y-2">
                        <Label htmlFor="billingCity">City *</Label>
                        <Input id="billingCity" name="billingCity" required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="billingState">State *</Label>
                        <Input id="billingState" name="billingState" required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="billingPostalCode">Postal Code *</Label>
                        <Input id="billingPostalCode" name="billingPostalCode" required />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                      <div className="space-y-2">
                        <Label htmlFor="billingCountry">Country *</Label>
                        <Input id="billingCountry" name="billingCountry" required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="billingCompany">Company Name (Optional)</Label>
                        <Input
                          id="billingCompany"
                          name="billingCompany"
                          defaultValue={profile?.company_name || ""}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="gstNumber">GST/VAT Number (Optional)</Label>
                      <Input
                        id="gstNumber"
                        name="gstNumber"
                        placeholder="For GST/VAT invoice"
                        defaultValue={profile?.gst_number || ""}
                      />
                      <p className="text-xs text-muted-foreground">Enter your GST/VAT number to show it on the invoice</p>
                    </div>


                    <div className="flex items-center space-x-2 pt-2">
                      <Checkbox
                        id="shipToDifferent"
                        checked={!billingSameAsShipping}
                        onCheckedChange={(checked) => { setBillingSameAsShipping(checked !== true); setSelectedAddress(""); }}
                      />
                      <Label htmlFor="shipToDifferent" className="text-sm font-medium cursor-pointer">
                        Ship to a different address?
                      </Label>
                    </div>
                  </CardContent>
                </Card>

                {/* Shipping Address (Optional if different) */}
                {!billingSameAsShipping && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Card className="overflow-hidden max-w-full">
                      <CardHeader className="px-4 sm:px-6 py-4 sm:py-6">
                        <CardTitle className="flex items-center gap-2 text-lg sm:text-xl">
                          <Truck className="h-5 w-5" />
                          Shipping Address
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4 px-4 sm:px-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                          <div className="space-y-2">
                            <Label htmlFor="fullName">Full Name *</Label>
                            <Input id="fullName" name="fullName" required />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="phone">Phone *</Label>
                            <Input id="phone" name="phone" type="tel" inputMode="tel" required />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="address">Address *</Label>
                          <Input id="address" name="address" required />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 min-w-0">
                          <div className="space-y-2">
                            <Label htmlFor="city">City *</Label>
                            <Input id="city" name="city" required />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="state">State *</Label>
                            <Input id="state" name="state" required />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="postalCode">Postal Code *</Label>
                            <Input id="postalCode" name="postalCode" required />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                          <div className="space-y-2">
                            <Label htmlFor="country">Country *</Label>
                            <Input id="country" name="country" required />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="company">Company Name (Optional)</Label>
                            <Input id="company" name="company" />
                          </div>
                        </div>
                      </CardContent>

                    </Card>
                  </motion.div>
                )}
                </div>

                <Card className="overflow-hidden max-w-full">
                  <CardContent className="pt-6 px-4 sm:px-6">
                    <div className="space-y-2">
                      <Label htmlFor="notes">Delivery Instructions (Optional)</Label>
                      <Textarea
                        id="notes"
                        name="notes"
                        placeholder="Leave at the gate, call before delivery, etc."
                        rows={3}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Review Your Items + Order Summary: sticky, never cut off (top is set by summaryTop above) */}
              <div ref={summaryColumnRef} style={{ top: summaryTop }} className="min-w-0 space-y-4 md:sticky md:self-start">

                <Card id="checkout-cart" tabIndex={-1} className="max-w-full overflow-hidden outline-none">
                  <CardHeader className="px-4 sm:px-6 py-4"><CardTitle className="flex items-center gap-2 text-lg sm:text-xl"><Package className="h-5 w-5 text-[#26382f]" />Review Your Items</CardTitle></CardHeader>
                  <CardContent className="space-y-2 px-4 sm:px-6">
                    {items.map(item => (
                      <div key={item.id} className="flex items-start gap-3 rounded-lg border p-3">
                        {item.product?.images?.[0] && <img src={item.product.images[0]} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover max-[359px]:h-12 max-[359px]:w-12" loading="lazy" />}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-1">
                            <Link className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold hover:text-[#26382f]" to={`/product/${item.product_id}`}>{item.product?.name || "Product"}</Link>
                            <Button variant="ghost" size="icon" type="button" className="-mr-1.5 -mt-1.5 h-8 w-8 shrink-0" aria-label={`Remove ${item.product?.name || "item"}`} disabled={updatingCart || isSubmitting} onClick={() => changeCart(() => removeFromCart(item.id))}><X size={16} /></Button>
                          </div>
                          <p className="text-xs text-muted-foreground">{formatPrice(getItemPrice(item))} each</p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="flex items-center rounded-md border">
                              <Button variant="ghost" size="icon" type="button" className="h-8 w-8" aria-label="Decrease quantity" disabled={updatingCart || isSubmitting || item.quantity <= Math.max(1, getItemMoq(item))} onClick={() => changeCart(() => updateQuantity(item.id, item.quantity - 1))}><Minus size={15} /></Button>
                              <span className="px-1 text-sm tabular-nums">{item.quantity}</span>
                              <Button variant="ghost" size="icon" type="button" className="h-8 w-8" aria-label="Increase quantity" disabled={updatingCart || isSubmitting} onClick={() => changeCart(() => updateQuantity(item.id, item.quantity + 1))}><Plus size={15} /></Button>
                            </div>
                            <span className="whitespace-nowrap text-sm font-semibold">{formatPrice((getItemPrice(item) * item.quantity))}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                <Card className="max-w-full overflow-hidden">
                  <CardHeader className="px-4 sm:px-6 py-4 sm:py-6">
                    <CardTitle className="flex items-center gap-2 text-lg sm:text-xl">
                      <CreditCard className="h-5 w-5" />
                      Order Summary
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 px-4 sm:px-6">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Subtotal ({items.length} {items.length === 1 ? "item" : "items"})</span>
                        <span>{formatPrice(subtotal)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          GST/VAT{(() => {
                            const rates = Array.from(new Set(items.filter(i => (i.product as any)?.gst_enabled !== false && Number((i.product as any)?.gst_percentage ?? 0) > 0).map(i => Number((i.product as any)?.gst_percentage ?? 0))));
                            if (rates.length === 1) return ` (${rates[0]}%)`;
                            if (subtotal > 0) return ` (~${Math.round((tax / subtotal) * 100)}%)`;
                            return "";
                          })()}
                        </span>
                        <span>{formatPrice(tax)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Delivery Charges</span>
                        <span>{shipping === 0 ? "Free" : `${formatPrice(shipping)}`}</span>
                      </div>
                      {couponDiscount > 0 && (
                        <div className="flex justify-between text-sm text-success">
                          <span>
                            Coupon Discount
                            {appliedCoupon?.code && (
                              <span className="ml-1 text-[10px] font-semibold uppercase tracking-wide bg-success/10 text-success px-1.5 py-0.5 rounded">
                                {appliedCoupon.code}
                              </span>
                            )}
                          </span>
                          <span>-{formatPrice(couponDiscount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-lg font-bold pt-2 border-t">
                        <span>Total</span>
                        <div className="text-right">
                          {couponDiscount > 0 && (
                            <div className="text-xs font-normal text-muted-foreground line-through">
                              {formatPrice((total + couponDiscount))}
                            </div>
                          )}
                          <span className="text-accent">{formatPrice(total)}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground text-right">
                        Charged in US Dollars: ${total.toLocaleString("en-US")}
                      </p>
                      {couponDiscount > 0 && (
                        <p className="text-[11px] text-success text-right font-medium">
                          🎉 You saved {formatPrice(couponDiscount)} on this order
                        </p>
                      )}
                    </div>

                    {/* Coupon Code Input */}
                    <CouponInput subtotal={subtotal} onApply={handleCouponApply} />

                    {/* Payment Method */}
                    <div id="checkout-payment" tabIndex={-1} className="space-y-3 pt-2 outline-none">
                      <Label className="text-sm font-semibold">Payment Method</Label>
                      <div className="hkcp" role="radiogroup" aria-label="Payment method">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={paymentMethod === "stripe"}
                          onClick={() => setPaymentMethod("stripe")}
                          className={cn("hkcp-card hkcp-online", paymentMethod === "stripe" && "is-checked")}
                        >
                          <span className="hkcp-radio" aria-hidden="true" />
                          <span className="hkcp-head">
                            <span className="hkcp-avatar hkcp-avatar--blue">
                              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3" fill="#26382f"/><path d="M3 9.5h18" stroke="#fff" strokeWidth="1.6"/><rect x="14" y="12" width="5" height="3.5" rx="1.2" fill="#fff"/></svg>
                            </span>
                            <span className="hkcp-titlewrap">
                              <span className="hkcp-title">Pay with Stripe</span>
                              <span className="hkcp-sub">UPI, Cards &amp; NetBanking</span>
                            </span>
                            <span className="hkcp-powered">
                              <span>Powered by Stripe</span>
                            </span>
                          </span>
                          <span className="hkcp-body">
                            <span className="hkcp-chips">
                              <span className="hkcp-chip hkcp-chip--upi">
                                <svg viewBox="0 0 64 22" aria-label="UPI" focusable="false"><text x="0" y="18" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontSize="20" fontStyle="italic" fill="#6b6b6b">UPI</text><path d="M49 2 56 11 49 20Z" fill="#f47f24" /><path d="M53 2 60 11 53 20Z" fill="#2f9e44" /></svg>
                              </span>
                              <span className="hkcp-chip">
                                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" fill="#26382f"/><rect x="2" y="9" width="20" height="3" fill="#fff"/><rect x="5" y="14" width="6" height="2" rx="1" fill="#fff"/></svg>
                                <span><b>Cards</b><small>Credit / Debit</small></span>
                              </span>
                              <span className="hkcp-chip">
                                <svg viewBox="0 0 24 24" fill="#26382f" aria-hidden="true"><path d="M12 3 2.5 8v1.5h19V8L12 3ZM4.5 11h2v6h-2zM9 11h2v6H9zM13 11h2v6h-2zM17.5 11h2v6h-2z"/><rect x="2.5" y="18.5" width="19" height="2.5" rx="1"/></svg>
                                <span><b>Net Banking</b></span>
                              </span>
                            </span>
                            <span className="hkcp-trust">
                              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" fill="#1f9d55"/><path d="m8.5 12 2.4 2.4L15.8 9.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                              <span><b>100% Secure Payment</b><small>Payments are processed securely by Stripe</small></span>
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={paymentMethod === "cod"}
                          onClick={() => setPaymentMethod("cod")}
                          className={cn("hkcp-card", paymentMethod === "cod" && "is-checked")}
                        >
                          <span className="hkcp-radio" aria-hidden="true" />
                          <span className="hkcp-head">
                            <span className="hkcp-avatar hkcp-avatar--orange">
                              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="3" width="10" height="8" rx="1.5" fill="#26382f"/><path d="M12 3v3h4V3" stroke="#fff" strokeWidth="1.4"/><path d="M3 15c2-2 4-2.5 6.5-1.5L13 15c1 .4 1 2-.5 2H9M3 19.5c3 .5 6 .5 9 0l7-3.5c1-.5.4-2-.8-1.6L13 16" stroke="#26382f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                            </span>
                            <span className="hkcp-titlewrap">
                              <span className="hkcp-title">Cash on Delivery</span>
                              <span className="hkcp-sub">Pay securely when your order is delivered at your doorstep.</span>
                            </span>
                            <span className="hkcp-available">
                              <svg viewBox="0 0 24 24" fill="none" stroke="#1f9d55" strokeWidth="1.8" aria-hidden="true"><path d="M2 6h11v9H2zM13 9h4.5L21 12.5V15h-8z" strokeLinejoin="round"/><circle cx="6" cy="17" r="2" fill="#fff"/><circle cx="17" cy="17" r="2" fill="#fff"/></svg>
                              <span>Available for your location</span>
                            </span>
                          </span>
                        </button>
                      </div>
                    </div>



                    <button
                      id="checkout-place"
                      type="submit"
                      disabled={isSubmitting || !allMoqValid}
                      className="osf-place-btn w-full h-14 rounded-md bg-accent text-accent-foreground font-bold tracking-wide inline-flex items-center justify-center gap-2 px-3 hover:opacity-90 transition-opacity disabled:opacity-60 mt-4"
                    >
                      {isSubmitting && <Truck className="h-5 w-5 flex-shrink-0 motion-safe:animate-[delivery-van_1.1s_ease-in-out_infinite]" aria-hidden="true" />}
                      <span className="text-sm sm:text-base whitespace-nowrap">
                        {isSubmitting
                          ? paymentMethod === "stripe"
                            ? "PROCESSING PAYMENT..."
                            : "PLACING ORDER..."
                          : paymentMethod === "stripe"
                            ? `PAY $${total.toLocaleString("en-US")}`
                            : "PLACE ORDER"}
                      </span>
                    </button>

                    <p className="text-xs text-muted-foreground text-center">
                      By placing an order, you agree to our Terms of Service.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}