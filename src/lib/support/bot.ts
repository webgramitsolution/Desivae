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
  /** Sizes or colours to choose: ordering by voice opens the product page instead. */
  has_variations?: boolean | null;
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

const STOP = new Set("the a an i me my you your is are do does have has want need please show shwo find search for of to in on and or with some any looking buy price cost how much what which can get about info information product products item items mujhe chahiye chahie chaiye chahta chahti dikhao dikha dikhaiye dikhana batao ka ki ke hai kya order karo kar kardo place now cart add isko ise wala wali vala lo le dijiye this that it one not yes just also good best new".split(" "));

type Indexed = BotProduct & { words: string[]; extra: string[] };
const wordsOf = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

// Newest first; each product also knows its category, the categories above it and tags, so "spiritual" or
// "pooja" finds products whose names do not say it.
let catalogue: Promise<Indexed[]> | null = null;
const loadCatalogue = () =>
  (catalogue ??= Promise.all([
    supabase.from("products").select("id, name, slug, images, guest_price, retail_price, has_variations, category_id, tags").eq("is_active", true).order("created_at", { ascending: false }).limit(1000),
    supabase.from("categories").select("id, name, parent_id").eq("is_active", true),
  ]).then(([products, categories]) => {
    if (products.error || !products.data) { catalogue = null; return []; }
    const cats = new Map((categories.data ?? []).map((c) => [c.id, c]));
    return products.data.map(({ category_id, tags, ...p }) => {
      const cat = category_id ? cats.get(category_id) : undefined;
      const parent = cat?.parent_id ? cats.get(cat.parent_id) : undefined;
      const top = parent?.parent_id ? cats.get(parent.parent_id) : undefined;
      return { ...p, words: wordsOf(p.name), extra: wordsOf([cat?.name, parent?.name, top?.name, ...(tags ?? [])].filter(Boolean).join(" ")) };
    });
  }));

/** Loads the catalogue ahead of the first question so the first answer is instant. */
export const warmUp = () => void loadCatalogue();

/** Edit distance between two short words. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length]!;
}

/** A typed or spoken word matches a catalogue word: same start ("saree"/"sarees"), or a letter or two off ("spritual"). */
export function like(token: string, word: string): boolean {
  if (word.startsWith(token) || (word.length >= 4 && token.startsWith(word))) return true;
  if (token.length < 5) return false;
  const max = token.length >= 7 ? 2 : 1;
  for (let n = token.length - 1; n <= Math.min(token.length + 1, word.length); n++) if (distance(token, word.slice(0, n)) <= max) return true;
  return false;
}

export async function searchProducts(text: string): Promise<BotProduct[]> {
  const tokens = [...new Set(wordsOf(text).filter((t) => !STOP.has(t)))];
  if (!tokens.length) return [];
  const all = await loadCatalogue();
  return all
    .map((p) => {
      let hits = 0, score = 0;
      for (const t of tokens) {
        if (p.words.some((w) => like(t, w))) { hits++; score += 2; } // in the name
        else if (p.extra.some((w) => like(t, w))) { hits++; score += 1; } // in its category or tags
      }
      return { p, hits, score };
    })
    // Every word for short queries, at least half the words for longer ones, so loose matches are not shown
    .filter((x) => x.hits >= Math.max(1, Math.ceil(tokens.length / 2)))
    .sort((a, b) => b.score - a.score)
    // Products named after the search come first; ones that only share a category or tag fill up a short list
    .filter((x, _, list) => list.filter((y) => y.score === list[0]!.score).length < 3 || x.score === list[0]!.score)
    .slice(0, 6)
    .map((x) => x.p);
}

/** A few of the newest products, for "show me products" without a name. */
async function someProducts(): Promise<BotProduct[]> {
  return (await loadCatalogue()).slice(0, 6);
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
  const browse = async () => {
    const some = await someProducts();
    return some.length ? say(reply(lang, "browse"), { products: some }) : say(reply(lang, "askProduct"));
  };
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
        return browse();
    }
    const products = await searchProducts(message);
    if (products.length) return say(reply(lang, "products", { n: products.length }), { products });
    // Wants to shop but named nothing we know: show some products instead of "I did not understand"
    if (SHOPPING.test(message)) return browse();
  } catch (error) {
    console.error("Support bot error:", error);
  }
  return say(reply(lang, "fallback"), { offerAgent: true });
}

/** "Order it", "pehla wala order karo", "add the Dabur one to cart": the customer wants to buy now. */
export const ORDER = /\b(order (it|this|that|now|karo|kar do|kardo|kar dijiye|kr do|krdo|chahiye)|place (an |the |my )?order|buy (it|this|that|now)|add (it |this |that )?to (my )?cart|(ise|isko|ye|yeh|wo|woh|wala|wali|vala) order|kharid (lo|do|na)|comprar|commander)\b|^\s*(please\s+)?order\s+(?!status|kahan|kaha|kab|number|id|track)\p{L}+|ऑर्डर कर|ऑर्डर दे|खरीद/iu;

const ORDINALS: [RegExp, number][] = [
  [/\b(first|1st|pehl[aie]|pahl[aie]|number one|primero|premier)\b|पहला|पहली|पहले/i, 0],
  [/\b(second|2nd|dusr[aie]|doosr[aie]|number two|segundo|deuxi[eè]me)\b|दूसरा|दूसरी|दूसरे/i, 1],
  [/\b(third|3rd|teesr[aie]|tisr[aie]|number three|tercero|troisi[eè]me)\b|तीसरा|तीसरी|तीसरे/i, 2],
  [/\b(fourth|4th|chauth[aie]|number four)\b|चौथा|चौथी/i, 3],
  [/\b(fifth|5th|paanchv[aie]|panchv[aie]|number five)\b|पांचवा|पांचवी/i, 4],
  [/\b(sixth|6th|chhath[aie]|number six)\b|छठा|छठी/i, 5],
];

/**
 * Which of the products on screen the customer means: a word of its name only it has ("Dabur"),
 * a position ("first", "dusra"), "last", or the only one shown. Null when it cannot tell.
 */
export function pickProduct(text: string, list: BotProduct[]): BotProduct | null {
  if (list.length === 1) return list[0]!;
  const said = text.toLowerCase();
  const words = (p: BotProduct) => p.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const shared = (w: string) => list.every((p) => words(p).includes(w));
  const scored = list.map((p) => ({ p, score: words(p).filter((w) => !shared(w) && !STOP.has(w) && new RegExp(String.raw`\b${w}\b`, "u").test(said)).length }));
  const best = Math.max(...scored.map((x) => x.score));
  const top = scored.filter((x) => x.score === best);
  if (best > 0 && top.length === 1) return top[0]!.p;
  if (/\b(last|aakhri|akhri)\b|आखिरी/i.test(said)) return list.at(-1) ?? null;
  for (const [re, i] of ORDINALS) if (re.test(said) && list[i]) return list[i]!;
  return null;
}
