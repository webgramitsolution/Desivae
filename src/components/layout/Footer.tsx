import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Mail, Phone, Linkedin, Facebook, Youtube, MessageCircle, X as XIcon,
  HelpCircle
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const FOOTER_LOGO_URL = "/cdn/desivae-logo-transparent.png";

const categoryLinks = [
  { label: "Food and Snacks", href: "/products?category=food-and-snacks" },
  { label: "Clothing", href: "/products?category=clothing" },
  { label: "Skincare and Beauty", href: "/products?category=skincare-and-beauty" },
  { label: "Shop by Brands", href: "/products?category=shop-by-brands" },
  { label: "Home Decor and Kitchen", href: "/products?category=home-decor-and-kitchen" },
  { label: "Spirituality", href: "/products?category=spirituality" },
  { label: "Footwear", href: "/products?category=footwear" },
  { label: "Bridal Wear", href: "/products?category=bridal-wear" },
  { label: "Wellness", href: "/products?category=wellness" },
];

const policyLinks = [
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms and Conditions", href: "/terms-of-service" },
  { label: "Refund and Cancellation", href: "/payment-terms" },
  { label: "Shipping Policy", href: "/shipping-delivery" },
  { label: "Sitemap", href: "/sitemap" },
];

const supportLinks = [
  { label: "Help & FAQ", href: "/help", icon: HelpCircle },
  { label: "About Us", href: "/about-us", icon: HelpCircle },
  
  { label: "Contact Sales", href: "/chat", icon: MessageCircle },
];

interface SocialLinks {
  facebook?: string;
  twitter?: string;
  youtube?: string;
  linkedin?: string;
  whatsapp?: string;
}

interface StoreInfo {
  storeName: string;
  storeEmail: string;
  storePhone: string;
  logoUrl: string;
}

export function Footer() {
  const [store, setStore] = useState<StoreInfo>({
    storeName: "", storeEmail: "", storePhone: "", logoUrl: "",
  });
  const [social, setSocial] = useState<SocialLinks>({});

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("site_settings").select("value").eq("key", "store").maybeSingle();
      if (data?.value) {
        const v = data.value as any;
        setStore({
          storeName: v.storeName || "",
          storeEmail: v.storeEmail || "",
          storePhone: v.storePhone || "",
          logoUrl: v.logoUrl || "",
        });
        setSocial({
          facebook: v.socialFacebook || "",
          youtube: v.socialYoutube || "",
          linkedin: v.socialLinkedin || "",
          whatsapp: v.socialWhatsapp || "",
        });
      }
    })();
  }, []);

  const socialItems = [
    { key: "Facebook", icon: Facebook, url: social.facebook || "#" },
    { key: "LinkedIn", icon: Linkedin, url: social.linkedin || "#" },
    { key: "X", icon: XIcon, url: social.twitter || "#" },
  ];

  const displayPhone = store.storePhone || "+91 75511 20242";
  const displayEmail = store.storeEmail || "info@webgramitsolution";

  return (
    <footer className="desivae-footer">
      <div className="footer-content container mx-auto px-4 pt-0 md:pt-14 pb-[5px]">
        {/* Company col is wider (2fr); remaining 4 cols equal */}
        {/* Mobile: accordion */}
        <div className="mobile-footer md:hidden">
          <div className="mobile-footer-brand">
            <img src={FOOTER_LOGO_URL} alt="desivae" className="mobile-footer-logo footer-logo-light" />
            <p className="mobile-footer-description">
              desivae delivers thoughtfully crafted devotional offerings and temple prasad for your spiritual journey — premium sweets, pooja samagri, bhog and more. Trusted quality, delivered across India.
            </p>
          </div>
          <Accordion type="single" collapsible className="mobile-footer-accordion w-full">
            <AccordionItem value="categories" className="mobile-footer-item">
              <AccordionTrigger className="mobile-footer-trigger hover:no-underline"><span>Categories</span></AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-2.5 pb-2">
                  {categoryLinks.map((link) => (
                    <li key={link.label}>
                      <Link to={link.href} className="text-primary-foreground/75 hover:text-accent transition-colors text-sm">{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="policy" className="mobile-footer-item">
              <AccordionTrigger className="mobile-footer-trigger hover:no-underline"><span>Policy</span></AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-2.5 pb-2">
                  {policyLinks.map((link) => (
                    <li key={link.label}>
                      <Link to={link.href} className="text-primary-foreground/75 hover:text-accent transition-colors text-sm">{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="support" className="mobile-footer-item">
              <AccordionTrigger className="mobile-footer-trigger hover:no-underline"><span>Support</span></AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-2.5 pb-2">
                  {supportLinks.map(({ label, href }) => (
                    <li key={label}>
                      <Link to={href} className="text-primary-foreground/75 hover:text-accent transition-colors text-sm">{label}</Link>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="connect" className="border-b-0">
              <AccordionTrigger className="mobile-footer-trigger hover:no-underline"><span>Connect</span></AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-2.5 pb-2">
                  {socialItems.map(({ key, icon: Icon, url }) => (
                    <li key={key}>
                      <a
                        href={url}
                        target={url !== "#" ? "_blank" : undefined}
                        rel="noopener noreferrer"
                        aria-label={key}
                        className="flex items-center gap-2.5 text-primary-foreground/75 hover:text-accent transition-colors text-sm"
                      >
                        <span className="w-7 h-7 rounded-full bg-accent/15 text-primary-foreground ring-1 ring-primary-foreground/20 flex items-center justify-center">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        {key}
                      </a>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Desktop / tablet grid */}
        <div className="desktop-footer-grid hidden md:grid gap-8 md:gap-0">

          {/* Company column — wider */}
          <div className="col-span-2 md:col-span-1 space-y-2 md:pr-6">
            <div className="flex flex-col gap-1.5">
              <img src={FOOTER_LOGO_URL} alt="desivae" className="footer-logo-light h-11 w-auto object-contain" />
            </div>
            <p className="text-primary-foreground/85 text-[15px] leading-relaxed">
              desivae delivers thoughtfully crafted devotional offerings and temple prasad for your spiritual journey — premium sweets, pooja samagri, bhog and more. Trusted quality, delivered across India.
            </p>
          </div>

          {/* Categories */}
          <div className="md:px-6">
             <h4 className="font-display font-semibold text-base md:text-lg mb-4">Categories</h4>
            <ul className="space-y-2.5">
              {categoryLinks.map((link) => (
                <li key={link.label}>
                  <Link to={link.href} className="text-primary-foreground/75 hover:text-accent transition-colors text-sm">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Policy */}
          <div className="md:px-6">
             <h4 className="font-display font-semibold text-base md:text-lg mb-4">Policy</h4>
            <ul className="space-y-2.5">
              {policyLinks.map((link) => (
                <li key={link.label}>
                  <Link to={link.href} className="text-primary-foreground/75 hover:text-accent transition-colors text-sm">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support */}
          <div className="md:px-6">
             <h4 className="font-display font-semibold text-base md:text-lg mb-4">Support</h4>
            <ul className="space-y-2.5">
              {supportLinks.map(({ label, href }) => (
                <li key={label}>
                  <Link to={href} className="text-primary-foreground/75 hover:text-accent transition-colors text-sm">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Connect — icon + name */}
          <div className="md:px-6">
             <h4 className="font-display font-semibold text-base md:text-lg mb-4">Connect</h4>
            <ul className="space-y-2.5">
              {socialItems.map(({ key, icon: Icon, url }) => (
                <li key={key}>
                  <a
                    href={url}
                    target={url !== "#" ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    aria-label={key}
                    className="flex items-center gap-2.5 text-primary-foreground/75 hover:text-accent transition-colors text-sm"
                  >
                    <span className="w-7 h-7 rounded-full bg-accent/15 text-primary-foreground ring-1 ring-primary-foreground/20 flex items-center justify-center">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {key}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar — centered copyright */}
      <div className="footer-copyright border-t border-primary-foreground/20 mt-[5px]">
        <div className="container mx-auto px-4 py-[10px]">
          <p className="text-primary-foreground/70 text-xs text-center">
            © 2026 desivae International Private Limited. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
