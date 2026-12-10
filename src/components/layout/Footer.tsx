import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Linkedin, Facebook, X as XIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMenuCategories } from "@/hooks/useMenuCategories";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const ABOUT = "Authentic Indian products — food, fashion, beauty, home and pooja essentials — shipped from India to your door.";

const policyLinks = [
  { label: "Privacy Policy", href: "/privacy-policy" },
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

// The store-wide promises, as short lines
const perks = ["Worldwide tracked delivery", "Secure, SSL-encrypted payment", "365 days help desk"];

type FooterLink = { label: string; href: string };

// Small wide-set capitals, used for every heading and link
const CAPS = "text-[11px] uppercase tracking-[1.2px] text-black";
const HEADING = `${CAPS} mb-4 font-bold`;
const LINK = `${CAPS} font-medium underline-offset-4 hover:underline`;
const PILL = `${CAPS} inline-flex h-10 items-center justify-center rounded-full border-2 border-black px-8 font-semibold transition-colors hover:bg-black hover:text-white`;

function LinkList({ links }: { links: FooterLink[] }) {
  return (
    <ul className="space-y-2.5">
      {links.map((link) => (
        <li key={link.label}>
          <Link to={link.href} className={LINK}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Footer() {
  // Header-menu categories (Admin → Categories). Phones list them all in the accordion;
  // the desktop column shows the first few plus "View all", so it is as long as Policy.
  const allCategoryLinks = useMenuCategories().map((cat) => ({ label: cat.name, href: `/products?category=${cat.slug}` }));
  const categoryLinks = [...allCategoryLinks.slice(0, policyLinks.length - 1), { label: "View all", href: "/products" }];
  const [contact, setContact] = useState({ email: "", phone: "" });
  const [social, setSocial] = useState({ facebook: "", linkedin: "", twitter: "" });

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("site_settings").select("value").eq("key", "store").maybeSingle();
      const v = data?.value as { storeEmail?: string; storePhone?: string; socialFacebook?: string; socialLinkedin?: string; socialTwitter?: string } | undefined;
      if (!v) return;
      setContact({ email: v.storeEmail || "", phone: v.storePhone || "" });
      setSocial({ facebook: v.socialFacebook || "", linkedin: v.socialLinkedin || "", twitter: v.socialTwitter || "" });
    })();
  }, []);

  const socialItems = [
    { key: "Facebook", icon: Facebook, url: social.facebook || "#" },
    { key: "LinkedIn", icon: Linkedin, url: social.linkedin || "#" },
    { key: "X", icon: XIcon, url: social.twitter || "#" },
  ];

  const customerServices = (
    <div className="text-sm text-black">
      {contact.email && (
        <p>
          Email{" "}
          <a href={`mailto:${contact.email}`} className="underline underline-offset-2">
            {contact.email}
          </a>
        </p>
      )}
      {contact.phone && (
        <p className="mt-1">
          Telephone:{" "}
          <a href={`tel:${contact.phone.replace(/\s+/g, "")}`} className="underline underline-offset-2">
            {contact.phone}
          </a>
        </p>
      )}
      <Link to="/help" className={`${PILL} mt-5`}>
        Help centre
      </Link>
    </div>
  );

  return (
    <footer className="bg-[#f9f9f9] text-black">
      <div className="px-5 sm:px-[30px]">
        {/* Phones: collapsible link groups */}
        <div className="pt-6 md:hidden">
          <Accordion type="single" collapsible className="w-full">
            {(
              [
                ["Categories", allCategoryLinks],
                ["Policy", policyLinks],
                ["Support", supportLinks],
              ] as const
            ).map(([title, links]) => (
              <AccordionItem key={title} value={title} className="border-black/15">
                <AccordionTrigger className={`${CAPS} py-4 font-bold hover:no-underline`}>{title}</AccordionTrigger>
                <AccordionContent>
                  <LinkList links={[...links]} />
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <div className="py-6">
            <h4 className={HEADING}>Customer services</h4>
            {customerServices}
          </div>
        </div>

        {/* Tablet and desktop: four columns */}
        <div className="mx-auto hidden max-w-[1130px] grid-cols-2 gap-x-8 gap-y-10 py-14 md:grid lg:grid-cols-4">
          <nav aria-label="Categories">
            <h4 className={HEADING}>Categories</h4>
            <LinkList links={categoryLinks} />
          </nav>
          <nav aria-label="Policy">
            <h4 className={HEADING}>Policy</h4>
            <LinkList links={policyLinks} />
          </nav>
          <nav aria-label="Support">
            <h4 className={HEADING}>Support</h4>
            <LinkList links={supportLinks} />
          </nav>
          <div>
            <h4 className={HEADING}>Customer services</h4>
            {customerServices}
          </div>
        </div>

        {/* Promises, social links, brand */}
        <div className="grid items-center gap-8 border-t border-black/15 py-8 md:grid-cols-3">
          <ul className="space-y-3.5">
            {perks.map((perk) => (
              <li key={perk} className="text-[13px] uppercase tracking-[1.2px] text-black">
                {perk}
              </li>
            ))}
          </ul>
          <ul className="flex gap-6 md:justify-center">
            {socialItems.map(({ key, icon: Icon, url }) => (
              <li key={key}>
                <a
                  href={url}
                  target={url !== "#" ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  aria-label={key}
                  className="block text-black transition-opacity hover:opacity-60"
                >
                  <Icon className="h-6 w-6" />
                </a>
              </li>
            ))}
          </ul>
          <div className="md:text-right">
            <Link to="/" aria-label="desivae home" className="font-['Jost',system-ui,sans-serif] text-[26px] leading-none tracking-[0.06em] text-black">
              <span aria-hidden="true">DЄSIVAЄ.</span>
            </Link>
            <p className="mt-3 text-xs leading-relaxed text-black/70 md:ml-auto md:max-w-xs">{ABOUT}</p>
          </div>
        </div>

        <div className="flex flex-col gap-1 border-t border-black/15 py-4 text-[11px] text-black sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} desivae. All rights reserved.</p>
          <p>
            Development by: <span className="font-semibold">Webgram IT Solution</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
