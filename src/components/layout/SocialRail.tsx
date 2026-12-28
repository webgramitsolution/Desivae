import { useEffect, useState } from "react";
import { Facebook } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";

interface SocialLinks {
  facebook?: string;
  youtube?: string;
  linkedin?: string;
  whatsapp?: string;
}

import { supabase } from "@/integrations/supabase/client";

export function SocialRail() {
  const [social, setSocial] = useState<SocialLinks>({
    facebook: "https://facebook.com",
    whatsapp: "https://wa.me",
  });

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("site_settings").select("value").eq("key", "store").maybeSingle();
      const v = data?.value as any;
      if (v) {
        setSocial({
          facebook: v.socialFacebook || "https://facebook.com",
          whatsapp: v.socialWhatsapp || "https://wa.me",
        });
      }
    })();
  }, []);

  const brandStyle = { background: "hsl(var(--accent))", color: "hsl(var(--accent-foreground))" } as const;

  const items = [
    { key: "Facebook", icon: Facebook, url: social.facebook, style: brandStyle },
    { key: "WhatsApp", icon: WhatsAppIcon, url: social.whatsapp, style: brandStyle },
  ].filter((i) => i.url && i.url !== "#");

  if (items.length === 0) return null;

  return (
    <div className="hidden lg:flex fixed right-0 top-1/2 -translate-y-1/2 z-40 flex-col gap-px rounded-l-lg overflow-hidden shadow-lg">
      {items.map(({ key, icon: Icon, url, style }) => (
        <a
          key={key}
          href={url as string}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={key}
          style={style}
          className="p-2.5 transition-transform hover:scale-105"
        >
          <Icon className="h-4 w-4" />
        </a>
      ))}
    </div>
  );
}

