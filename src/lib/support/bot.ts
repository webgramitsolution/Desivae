// The support bot: fixed intents answered from the store's own data (orders, coupons, catalogue).
// No AI service is involved, so it never invents prices, statuses or policies.
import { supabase } from "@/integrations/supabase/client";
import { detectLang, reply, type Lang } from "./i18n";

export interface BotProduct {
  id: string;
  name: string;
  slug: string;
  images: string[] | null;
  guest_price: number | null;
  retail_price: number | null;
}

export interface BotAnswer {
  text: string;
  lang: Lang;
  products?: BotProduct[];
  /** The customer asked for a person: the widget turns the chat into a ticket. */
  handover?: boolean;
  /** Show a "Talk to agent" button under the reply. */
  offerAgent?: boolean;
  /** Show a "Log in" button under the reply. */
  needLogin?: boolean;
}

const SHOPPING = /\b(products?|items?|looking for|search|find|buy|purchase|want|need|show me|kharid\w*|chahiye|chahie|chaiye|dikhao|lena hai|busco|quiero|cherche|acheter)\b|प्रोडक्ट|सामान|चाहिए|खरीद|दिखाओ|பொருள்|ఉత్పత్తి|পণ্য|ઉત્પાદન|ਉਤਪਾਦ|ಉತ್ಪನ್ನ|ഉൽപ്പന്ന|پروڈکٹ|منتج/i;

// Each intent: English, Hindi typed in English, and the usual word in each supported script.
const INTENTS: [string, RegExp][] = [
  ["agent", /\b(agent|ticket|complaint|shikayat|human|real person|representative|executive|customer care|talk to (someone|a person|support)|live chat|insaan|agent se|baat kar(ni|na|wa)|agente|humano|conseiller)\b|एजेंट|इंसान|ஏஜென்ட்|ఏజెంట్|এজেন্ট|एजंट|એજન્ટ|ਏਜੰਟ|ಏಜೆಂಟ್|ഏജന്റ്|ایجنٹ|موظف/i],
  ["cancel", /\b(cancel|cancellation|cancelar|annuler)\b|कैंसिल|रद्द|ரத்து|రద్దు|বাতিল|રદ|ਰੱਦ|ರದ್ದು|റദ്ദാ|منسوخ|إلغاء/i],
  ["returns", /\b(return|refund|replace|exchange|damaged|broken|wrong item|wapas|vapas|devoluci[oó]n|reembolso|retour|remboursement)\b|रिटर्न|वापस|रिफंड|परत|ரிட்டர்ன்|திருப்ப|రిటర్న్|వాపసు|রিটার্ন|ফেরত|રિટર્ન|પરત|ਵਾਪਸ|ರಿಟರ್ನ್|ಹಿಂತಿರುಗ|റിട്ടേൺ|തിരികെ|واپس|ریفنڈ|إرجاع|استرداد/i],
  ["offers", /\b(offers?|coupons?|discount|deal|promo|code|sale|chhoot|oferta|cup[oó]n|descuento|offre|r[eé]duction)\b|ऑफर|छूट|कूपन|ஆஃபர்|சலுகை|தள்ளுபடி|கூப்பன்|ఆఫర్|డిస్కౌంట్|কুপন|অফার|ছাড়|છૂટ|ઓફર|ਆਫਰ|ಆಫರ್|ഓഫർ|آفر|رعایت|عرض|خصم/i],
  ["track", /\b(track|tracking|order status|where('?s| is) my|my orders?|order kahan|order kaha|kab aayega|kab milega|pedido|commande)\b|ऑर्डर|ट्रैक|ஆர்டர்|ఆర్డర్|অর্ডার|ઓર્ડર|ਆਰਡਰ|ಆರ್ಡರ್|ഓർഡർ|آرڈر|طلبي|الطلب|DV\d+/i],
  ["shipping", /\b(ship|shipping|deliver|delivery|courier|dispatch|kitne din|env[ií]o|entrega|livraison)\b|डिलीवरी|डिलिव्हरी|शिपिंग|டெலிவரி|డెలివరీ|ডেলিভারি|ડિલિવરી|ਡਿਲੀਵਰੀ|ಡೆಲಿವರಿ|ഡെലിവറി|ڈیلیوری|شحن|توصيل/i],
  ["payment", /\b(pay|payment|paid|card|charged|deducted|invoice|paisa kat|pago|tarjeta|paiement|carte)\b|पेमेंट|भुगतान|பணம்|చెల్లింపు|পেমেন্ট|ચુકવણી|ਭੁਗਤਾਨ|ಪಾವತಿ|പേയ്‌മെന്റ്|ادائیگی|الدفع/i],
  ["thanks", /\b(thanks|thank you|thankyou|shukriya|dhanyavad|dhanyawad|gracias|merci)\b|धन्यवाद|शुक्रिया|நன்றி|ధన్యవాదాలు|ধন্যবাদ|આભાર|ਧੰਨਵਾਦ|ಧನ್ಯವಾದ|നന്ദി|شکریہ|شكرا/i],
  ["greet", /^\s*(hi|hello|hey|hii+|namaste|namaskar|hola|bonjour|salaam|salam|good (morning|afternoon|evening))\b|नमस्ते|नमस्कार|வணக்கம்|నమస్కారం|নমস্কার|નમસ્તે|ਸਤ ਸ੍ਰੀ ਅਕਾਲ|ನಮಸ್ಕಾರ|നമസ്കാരം|السلام|سلام|مرحبا/i],
  ["askProduct", /^\s*(find|search)( for)?( a| any| some)? products?\s*$|\bproduct info(rmation)?\b/i],
];

const STOP = new Set("the a an i me my you your is are do does have has want need please show find search for of to in on and or with some any looking buy price cost how much what which can get about info information product products item items mujhe chahiye chahie chaiye chahta chahti dikhao ka ki ke hai kya".split(" "));

let catalogue: Promise<BotProduct[]> | null = null;
const loadCatalogue = () =>
  (catalogue ??= Promise.resolve(
    supabase.from("products").select("id, name, slug, images, guest_price, retail_price").eq("is_active", true).limit(1000),
  ).then(({ data, error }) => {
    if (error) { catalogue = null; return []; }
    return (data as unknown as BotProduct[]) ?? [];
  }));

/** Loads the catalogue ahead of the first question so the first answer is instant. */
export const warmUp = () => void loadCatalogue();

async function searchProducts(text: string): Promise<BotProduct[]> {
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2 && !STOP.has(t));
  if (!tokens.length) return [];
  const phrase = tokens.join(" ");
  const all = await loadCatalogue();
  return all
    .map((p) => {
      const name = p.name.toLowerCase();
      const hits = tokens.filter((t) => name.includes(t)).length;
      return { p, score: name.includes(phrase) ? tokens.length + 1 : hits };
    })
    // Every word for short queries, at least half the words for longer ones, so loose matches are not shown
    .filter((x) => x.score >= Math.max(1, Math.ceil(tokens.length / 2)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.p);
}

async function trackOrders(text: string, lang: Lang, userId: string): Promise<string> {
  const wanted = text.match(/DV\d+/i)?.[0]?.toUpperCase();
  let query = supabase
    .from("orders")
    .select("order_number, status, tracking_number")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(3);
  if (wanted) query = query.eq("order_number", wanted);
  const { data, error } = await query;
  if (error) throw error;
  if (!data?.length) return reply(lang, "trackNone");
  return data
    .map((o) =>
      [
        reply(lang, "trackOne", { order: o.order_number ?? "", status: o.status ?? "pending" }),
        o.tracking_number ? reply(lang, "trackNumber", { tracking: o.tracking_number }) : "",
      ].filter(Boolean).join(" "),
    )
    .join("\n");
}

async function listOffers(lang: Lang): Promise<string> {
  const { data, error } = await supabase.rpc("list_public_coupons");
  if (error) throw error;
  if (!data?.length) return reply(lang, "offersNone");
  const lines = data.slice(0, 4).map((c) => {
    const off = c.discount_type === "percentage" ? `${c.discount_value}% OFF` : `$${c.discount_value} OFF`;
    return `• ${c.code}: ${off}${c.title ? ` (${c.title})` : ""}`;
  });
  return [reply(lang, "offers"), ...lines].join("\n");
}

/** Answers one customer message. `preferred` is the language picked in the widget (or the device language). */
export async function answer(message: string, preferred: Lang, userId: string | null, auto = true): Promise<BotAnswer> {
  const lang = auto ? detectLang(message, preferred) : preferred;
  const say = (text: string, extra: Partial<BotAnswer> = {}): BotAnswer => ({ text, lang, ...extra });
  const intent = INTENTS.find(([, re]) => re.test(message))?.[0];
  try {
    switch (intent) {
      case "agent":
        return userId ? say("", { handover: true }) : say(reply(lang, "agentLogin"), { needLogin: true });
      case "cancel":
        return say(reply(lang, "cancel"), { offerAgent: true });
      case "returns":
        return say(reply(lang, "returns"), { offerAgent: true });
      case "offers":
        return say(await listOffers(lang));
      case "track":
        return userId ? say(await trackOrders(message, lang, userId)) : say(reply(lang, "trackLogin"), { needLogin: true });
      case "shipping":
        return say(reply(lang, "shipping"));
      case "payment":
        return say(reply(lang, "payment"), { offerAgent: true });
      case "thanks":
        return say(reply(lang, "thanks"));
      case "greet":
        return say(reply(lang, "greet"));
      case "askProduct":
        return say(reply(lang, "askProduct"));
    }
    const products = await searchProducts(message);
    if (products.length) return say(reply(lang, "products", { n: products.length }), { products });
    // Wants to shop but named nothing we sell: ask for the product name instead of "I did not understand"
    if (SHOPPING.test(message)) return say(reply(lang, "askProduct"));
  } catch (error) {
    console.error("Support bot error:", error);
  }
  return say(reply(lang, "fallback"), { offerAgent: true });
}
