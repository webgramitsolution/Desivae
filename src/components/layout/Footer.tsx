import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Mail, Phone, Linkedin, Facebook, Instagram, Twitter, Truck, ShieldCheck, Wallet, CreditCard, Headphones } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { useMenuCategories } from "@/hooks/useMenuCategories";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const FOOTER_LOGO_URL = "/cdn/desivae-logo-clear.webp";
const ABOUT = "Authentic Indian products — food, fashion, beauty, home and pooja essentials — shipped from India to your door.";

const policyLinks = [
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "DPDP Policy", href: "/dpdp-policy" },
  { label: "Terms and Conditions", href: "/terms-of-service" },
  { label: "Refund and Cancellation", href: "/payment-terms" },
  { label: "Shipping Policy", href: "/shipping-delivery" },
  { label: "Sitemap", href: "/sitemap" },
];

const supportLinks = [
  { label: "Help & FAQ", href: "/help" },
  { label: "About Us", href: "/about-us" },
  { label: "Contact Sales", href: "/chat" },
];

// The store-wide promises (this replaces the separate trust strip that used to sit above the footer)
const perks = [
  [Wallet, "Great Value", "Popular brands and a wide range at the best prices"],
  [Truck, "Worldwide Delivery", "Tracked shipping to the USA, UK, Canada & Australia"],
  [CreditCard, "Secure Payment", "SSL-encrypted, trusted payment partners"],
  [ShieldCheck, "Buyer Protection", "A smooth, protected shopping experience"],
  [Headphones, "Mon–Fri Help Desk", "Chat with our team Monday to Friday"],
] as const;

type FooterLink = { label: string; href: string };

const LINK = "inline-block text-[13px] md:text-xs font-light leading-5 text-white/75 transition-all duration-200 hover:translate-x-1 hover:text-white";
const HEADING = "mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#b58d5b]";

function LinkList({ links, columns = false }: { links: FooterLink[]; columns?: boolean }) {
  return (
    <ul className={columns ? "grid grid-cols-2 gap-x-6 gap-y-0.5 leading-5" : "leading-5 max-md:divide-y max-md:divide-white/10 max-md:border-t max-md:border-white/10 md:space-y-0.5"}>
      {links.map((link) => (
        <li key={link.label} className="max-md:py-2.5 max-md:last:pb-0 md:max-lg:border-b md:max-lg:border-white/10 md:max-lg:py-1.5">
          <Link to={link.href} className={LINK}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Footer() {
  // Same categories as the header menu (Admin → Categories)
  const categoryLinks = useMenuCategories().map(({ category }) => ({ label: category.name, href: `/products?category=${category.slug}` }));
  const [contact, setContact] = useState({ email: "", phone: "" });
  const [social, setSocial] = useState({ facebook: "", instagram: "", linkedin: "", twitter: "", whatsapp: "" });

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("site_settings").select("value").eq("key", "store").maybeSingle();
      const v = data?.value as { storeEmail?: string; storePhone?: string; socialFacebook?: string; socialInstagram?: string; socialLinkedin?: string; socialTwitter?: string; socialWhatsapp?: string } | undefined;
      if (!v) return;
      setContact({ email: v.storeEmail || "", phone: v.storePhone || "" });
      setSocial({ facebook: v.socialFacebook || "", instagram: v.socialInstagram || "", linkedin: v.socialLinkedin || "", twitter: v.socialTwitter || "", whatsapp: v.socialWhatsapp || "" });
    })();
  }, []);

  const socialItems = [
    { key: "Facebook", icon: Facebook, url: social.facebook || "#" },
    { key: "Instagram", icon: Instagram, url: social.instagram || "#" },
    { key: "LinkedIn", icon: Linkedin, url: social.linkedin || "#" },
    { key: "Twitter", icon: Twitter, url: social.twitter || "#" },
    { key: "WhatsApp", icon: WhatsAppIcon, url: social.whatsapp || "#" },
  ];

  // Phones: right of the logo. Tablet and desktop: under the Support links.
  const socials = (
    <ul className="flex flex-wrap gap-1 md:mt-3 md:gap-1.5">
      {socialItems.map(({ key, icon: Icon, url }) => (
        // Phones have room for three beside the logo
        <li key={key} className={key === "LinkedIn" || key === "Twitter" ? "max-md:hidden" : undefined}>
          <a
            href={url}
            target={url !== "#" ? "_blank" : undefined}
            rel="noopener noreferrer"
            aria-label={key}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] md:h-7 md:w-7 text-white/80 ring-1 ring-white/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#ad614b] hover:text-white hover:ring-transparent"
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
          </a>
        </li>
      ))}
    </ul>
  );

  const brand = (
    <>
      <img src={FOOTER_LOGO_URL} alt="desivae" className="footer-logo-light h-10 w-auto object-contain max-md:h-8 max-[359px]:h-7" />
      <p className="mt-2 max-w-xs text-[13px] md:text-xs font-light leading-5 text-white/70 max-md:order-3 max-md:mt-3 max-md:w-full">{ABOUT}</p>
      {(contact.email || contact.phone) && (
        <ul className="mt-3 space-y-1 md:space-y-0 text-[13px] md:text-xs font-light text-white/80 max-md:hidden">
          {contact.email && (
            <li>
              <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-2.5 hover:text-white">
                <Mail className="h-3.5 w-3.5 text-[#b58d5b]" aria-hidden="true" />
                {contact.email}
              </a>
            </li>
          )}
          {contact.phone && (
            <li>
              <a href={`tel:${contact.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-2.5 hover:text-white">
                <Phone className="h-3.5 w-3.5 text-[#b58d5b]" aria-hidden="true" />
                {contact.phone}
              </a>
            </li>
          )}
        </ul>
      )}
    </>
  );

  return (
    <footer className="relative isolate overflow-hidden bg-[#26382f] text-white">
      {/* Soft brand glows behind the content */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-32 -top-40 h-96 w-96 rounded-full bg-[#ad614b]/25 blur-3xl" />
        <div className="absolute -bottom-48 right-0 h-96 w-96 rounded-full bg-[#b58d5b]/15 blur-3xl" />
      </div>

      <div className="container mx-auto px-4 md:max-lg:max-w-[90%] md:max-lg:px-0">
        {/* Why shop with us */}
        {/* Phones: one swipeable row of compact pills; tablet/desktop: grid with descriptions */}
        <ul className="scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto border-b border-white/10 px-4 py-4 md:mx-0 md:grid md:snap-none md:grid-cols-4 md:gap-x-4 md:gap-y-5 md:overflow-visible md:px-0 md:py-8 lg:grid-cols-5">
          {perks.map(([Icon, title, sub], i) => (
            <li
              key={title}
              // Tablets show four in one row: the first is left out there only
              className={`flex shrink-0 snap-start items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1.5 ring-1 ring-white/10 md:items-start md:gap-3 md:rounded-none md:bg-transparent md:p-0 md:ring-0${i === 0 ? " md:max-lg:hidden" : ""}`}
            >
              <span className="flex shrink-0 items-center justify-center md:h-11 md:w-11 md:rounded-xl md:bg-white/[0.06] md:ring-1 md:ring-white/10">
                <Icon className="h-3.5 w-3.5 text-[#b58d5b] md:h-5 md:w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-xs font-medium md:whitespace-normal md:text-xs md:font-medium">{title}</span>
                <span className="hidden text-[11px] font-light leading-4 text-white/60 md:block">{sub}</span>
              </span>
            </li>
          ))}
        </ul>

        {/* Phones: logo with social icons on its right, about line, then collapsible link groups */}
        <div className="pb-2 pt-8 md:hidden">
          <div className="flex flex-wrap items-center justify-between">{brand}{socials}</div>
          <Accordion type="single" collapsible className="mt-2 w-full">
            {(
              [
                ["Categories", categoryLinks],
                ["Policy", policyLinks],
                ["Support", supportLinks],
              ] as const
            ).map(([title, links]) => (
              <AccordionItem key={title} value={title} className="border-white/10 last:border-b-0">
                <AccordionTrigger className="py-3 text-[13px] font-medium hover:no-underline">{title}</AccordionTrigger>
                <AccordionContent>
                  <LinkList links={[...links]} />
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        {/* Tablet and desktop */}
        <div className="hidden gap-x-8 gap-y-8 py-[22px] md:grid md:grid-cols-[1.7fr_1fr_1fr] lg:gap-10 lg:py-[30px] lg:grid-cols-[1.5fr_1.6fr_1fr_1fr]">
          {/* Tablets: logo and contact details in one row, about line below */}
          <div className="md:col-span-3 md:max-lg:flex md:max-lg:flex-wrap md:max-lg:items-center md:max-lg:justify-between md:max-lg:gap-x-8 md:max-lg:gap-y-4 md:max-lg:[&>p]:order-last md:max-lg:[&>p]:w-full md:max-lg:[&>p]:max-w-none md:max-lg:[&>*]:mt-0 md:max-lg:[&>img]:shrink-0 lg:col-span-1">{brand}</div>
          <nav aria-label="Categories" className="lg:border-l lg:border-[#b58d5b]/30 lg:pl-10">
            <h4 className={HEADING}>Categories</h4>
            <LinkList links={categoryLinks} columns />
          </nav>
          <nav aria-label="Policy" className="border-l border-[#b58d5b]/30 pl-8 lg:pl-10">
            <h4 className={HEADING}>Policy</h4>
            <LinkList links={policyLinks} />
          </nav>
          <nav aria-label="Support" className="border-l border-[#b58d5b]/30 pl-8 lg:pl-10">
            <h4 className={HEADING}>Support</h4>
            <LinkList links={supportLinks} />
            {socials}
          </nav>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container mx-auto flex flex-col items-center justify-between gap-0.5 px-4 text-center md:max-lg:max-w-[90%] md:max-lg:px-0 py-2 text-xs text-white/55 sm:flex-row md:py-5">
          <p>© {new Date().getFullYear()} desivae. All rights reserved.</p>
          <p>Development by: <span className="font-medium text-white/80">Webgram IT Solution</span></p>
        </div>
      </div>
    </footer>
  );
}
