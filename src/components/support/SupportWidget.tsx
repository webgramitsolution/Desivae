import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight, Headphones, Mic, MicOff, Minus, PhoneOff, Settings, ThumbsDown, ThumbsUp, Volume2, VolumeX, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { SignedImage } from "@/components/common/SignedImage";
import { cn } from "@/lib/utils";
import { ORDER, answer, pickProduct, searchProducts, warmUp, type BotProduct } from "@/lib/support/bot";
import { LANGS, detectLang, isLang, reply, type Lang } from "@/lib/support/i18n";
import { canListen, listen, speak, stopSpeaking } from "@/lib/support/voice";

type Action = "agent" | "login";
interface Msg {
  id: string;
  from: "me" | "bot" | "agent";
  text: string;
  ts: number;
  products?: BotProduct[];
  actions?: Action[];
}
interface Conv { id: string; needs_agent: boolean; status: string; ticket_no: number | null; rating: number | null }

const CHIPS = [
  ["Track Order", "Track my order"],
  ["Return Policy", "What is your return policy?"],
  ["Offers", "Show me current offers"],
] as const;

// Under the settings button
const MORE = [
  ["Delivery information", "Delivery information"],
  ["Payment support", "Payment support"],
  ["Raise a ticket", "Talk to an agent"],
  ["Talk to an agent", "Talk to an agent"],
] as const;
const WAVE = [6, 12, 20, 14, 26, 18, 30, 16, 24, 12, 20, 8];

const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
let seq = 0;
const newId = () => `m${Date.now()}-${seq++}`;

/** Floating support button with the chat box and the voice chat screen. */
export function SupportWidget() {
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  const { country, formatPrice } = useDeliveryLocation();
  const userId = user?.id ?? null;

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"chat" | "voice">("chat");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [conv, setConv] = useState<Conv | null>(null);
  const [unread, setUnread] = useState(0);
  const [menu, setMenu] = useState(false);
  // Voice call
  const [phase, setPhase] = useState<"listening" | "thinking" | "speaking" | "paused">("paused");
  const [heard, setHeard] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [micOff, setMicOff] = useState(false);
  const [speakerOff, setSpeakerOff] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [noVoice, setNoVoice] = useState(false); // this device could not say the last reply

  const deviceLang: Lang = (() => {
    const l = typeof navigator === "undefined" ? "en" : navigator.language.slice(0, 2).toLowerCase();
    return isLang(l) ? l : "en";
  })();
  // The language follows what the customer last wrote or said
  const [lang, setLang] = useState<Lang>(deviceLang);

  const localeOf = useCallback(
    (l: Lang) => (l === "en" ? (country === "GB" ? "en-GB" : country === "AU" ? "en-AU" : "en-US") : LANGS.find((x) => x.code === l)!.speech),
    [country],
  );

  // Latest values for callbacks that outlive a render (speech events, timers)
  const live = useRef({ lang, conv, userId, view, micOff, speakerOff, open, seconds });
  live.current = { lang, conv, userId, view, micOff, speakerOff, open, seconds };
  const stopListening = useRef<() => void>(() => {});
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const lastSeen = useRef<string>(new Date(0).toISOString());
  const resumed = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const shown = useRef<BotProduct[]>([]); // products of the latest search, for "order the first one"

  const add = useCallback((m: Omit<Msg, "id" | "ts">) => setMessages((prev) => [...prev, { ...m, id: newId(), ts: Date.now() }]), []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing, open, view]);

  // The first answer needs the catalogue; fetch it as soon as the box opens
  useEffect(() => { if (open) warmUp(); }, [open]);

  // ---------------------------------------------------------------- saving (signed-in customers only)

  /** Runs database writes one after another so messages keep their order. */
  const queue = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const next = saving.current.then(job, job);
    saving.current = next.catch(() => undefined);
    return next;
  }, []);

  const ensureConv = useCallback(
    (subject: string): Promise<Conv | null> =>
      queue(async () => {
        const { conv: current, userId: uid, view: v, lang: l } = live.current;
        if (current || !uid) return current;
        const { data, error } = await supabase
          .from("chat_conversations")
          .insert({ buyer_id: uid, subject: subject.slice(0, 80), needs_agent: false, channel: v === "voice" ? "voice" : "chat", language: l, is_read: true })
          .select("id, needs_agent, status, ticket_no, rating")
          .single();
        if (error) { console.error("Support chat could not be saved:", error); return null; }
        live.current.conv = data;
        setConv(data);
        return data;
      }),
    [queue],
  );

  const save = useCallback(
    (text: string, isBot: boolean) => {
      if (!live.current.userId || !text) return;
      void ensureConv(text).then((c) => {
        if (!c) return;
        void queue(async () => {
          const uid = live.current.userId;
          if (!uid) return;
          const now = new Date().toISOString();
          const { error } = await supabase
            .from("chat_messages")
            .insert({ conversation_id: c.id, sender_id: uid, message: text.slice(0, 5000), is_bot: isBot, is_voice: live.current.view === "voice", is_read: isBot });
          if (error) { console.error("Support message could not be saved:", error); return; }
          // is_read on the conversation is the admin's unread flag: only real customer lines on a ticket raise it
          const patch = !isBot && live.current.conv?.needs_agent ? { last_message_at: now, is_read: false } : { last_message_at: now };
          await supabase.from("chat_conversations").update(patch).eq("id", c.id);
        });
      });
    },
    [ensureConv, queue],
  );

  // ---------------------------------------------------------------- bot and agent handover

  const say = useCallback(
    (m: Omit<Msg, "id" | "ts" | "from">, l: Lang, onSpoken?: () => void) => {
      add({ ...m, from: "bot" });
      save(m.text, true);
      if (m.products?.length) shown.current = m.products;
      if (live.current.view === "voice" && !live.current.speakerOff) {
        setPhase("speaking");
        setNoVoice(false);
        speak(m.text, localeOf(l), onSpoken, () => setNoVoice(true));
      } else onSpoken?.();
    },
    [add, save, localeOf],
  );

  const handover = useCallback(
    async (l: Lang, onSpoken?: () => void) => {
      if (!live.current.userId) return say({ text: reply(l, "agentLogin"), actions: ["login"] }, l, onSpoken);
      const c = await ensureConv("Support request");
      if (!c) return say({ text: reply(l, "fallback") }, l, onSpoken);
      if (c.needs_agent) return say({ text: reply(l, "agentWait") }, l, onSpoken);
      const { data, error } = await queue(async () =>
        supabase.from("chat_conversations").update({ needs_agent: true, is_read: false, last_message_at: new Date().toISOString() }).eq("id", c.id).select("id, needs_agent, status, ticket_no, rating").single(),
      );
      if (error || !data) { console.error("Handover failed:", error); return say({ text: reply(l, "fallback") }, l, onSpoken); }
      live.current.conv = data;
      setConv(data);
      say({ text: reply(l, "agent", { ticket: `#${data.ticket_no ?? ""}` }) }, l, onSpoken);
    },
    [ensureConv, queue, say],
  );

  /**
   * "Order it" / "pehla wala order karo": puts the product in the cart and opens checkout, where the saved
   * address and phone are filled in. Guests are sent to log in first and come back to checkout.
   */
  const placeOrder = useCallback(
    async (text: string, l: Lang, onSpoken?: () => void) => {
      let list = shown.current;
      if (!list.length) {
        const found = await searchProducts(text);
        if (found.length > 1) return say({ text: `${reply(l, "products", { n: found.length })} ${reply(l, "orderWhich")}`, products: found }, l, onSpoken);
        list = found;
      }
      if (!list.length) return say({ text: reply(l, "askProduct") }, l, onSpoken);
      const product = pickProduct(text, list);
      if (!product) return say({ text: reply(l, "orderWhich") }, l, onSpoken);
      const name = product.name.split(/[|(,–-]/)[0]!.trim().split(/\s+/).slice(0, 5).join(" ");
      // The call ends and the page opens once the confirmation has been said
      const go = (path: string) => () => { setOpen(false); navigate(path); };
      if (product.has_variations) return say({ text: reply(l, "orderOptions", { name }) }, l, go(`/product/${product.slug}`));
      if (!(await addToCart(product.id, 1))) return say({ text: reply(l, "orderFail") }, l, onSpoken);
      const signedIn = !!live.current.userId;
      say({ text: reply(l, signedIn ? "orderDone" : "orderLogin", { name }) }, l, go(signedIn ? "/checkout" : "/login?next=%2Fcheckout"));
    },
    [say, addToCart, navigate],
  );

  /** One customer turn. `auto` is false for the quick buttons, which are always in English. */
  const send = useCallback(
    async (raw: string, auto = true, onSpoken?: () => void) => {
      const text = raw.trim();
      if (!text) return onSpoken?.();
      const { lang: preferred, conv: c, userId: uid } = live.current;
      const l = auto ? detectLang(text, preferred) : preferred;
      if (l !== preferred) setLang(l);
      add({ from: "me", text });
      save(text, false);
      setTyping(true);
      setPhase("thinking");
      if (ORDER.test(text)) {
        try { await placeOrder(text, l, onSpoken); } finally { setTyping(false); }
        return;
      }
      const res = await answer(text, l, uid, false);
      setTyping(false);
      if (res.handover) return handover(l, onSpoken);
      if (c?.needs_agent && c.status !== "resolved" && res.text === reply(l, "fallback")) return say({ text: reply(l, "agentWait") }, l, onSpoken);
      const actions: Action[] = [...(res.offerAgent && !live.current.conv?.needs_agent ? (["agent"] as const) : []), ...(res.needLogin ? (["login"] as const) : [])];
      say({ text: res.text, ...(res.products ? { products: res.products } : {}), ...(actions.length ? { actions } : {}) }, l, onSpoken);
    },
    [add, save, say, handover, placeOrder],
  );

  // ---------------------------------------------------------------- ticket: resume, agent replies, unread badge

  // Signed-in customers come back to their open ticket
  useEffect(() => {
    if (!open || !userId || resumed.current === userId) return;
    resumed.current = userId;
    (async () => {
      const { data: c } = await supabase
        .from("chat_conversations")
        .select("id, needs_agent, status, ticket_no, rating")
        .eq("buyer_id", userId).eq("needs_agent", true).in("status", ["open", "pending"])
        .order("last_message_at", { ascending: false }).limit(1).maybeSingle();
      if (!c || live.current.conv) return;
      const { data: rows } = await supabase
        .from("chat_messages").select("id, sender_id, message, is_bot, created_at")
        .eq("conversation_id", c.id).order("created_at", { ascending: true }).limit(200);
      live.current.conv = c;
      setConv(c);
      lastSeen.current = rows?.at(-1)?.created_at ?? lastSeen.current;
      setMessages((prev) => [
        ...(rows ?? []).map((r): Msg => ({ id: r.id, from: r.is_bot ? "bot" : r.sender_id === userId ? "me" : "agent", text: r.message, ts: new Date(r.created_at).getTime() })),
        ...prev,
      ]);
    })();
  }, [open, userId]);

  // Realtime is not running on the server, so agent replies are fetched every few seconds while the chat is open
  useEffect(() => {
    if (!open || !userId || !conv?.needs_agent) return;
    const convId = conv.id;
    const tick = async () => {
      const { data: rows } = await supabase
        .from("chat_messages").select("id, message, created_at")
        .eq("conversation_id", convId).neq("sender_id", userId).gt("created_at", lastSeen.current)
        .order("created_at", { ascending: true });
      if (rows?.length) {
        lastSeen.current = rows.at(-1)!.created_at;
        setMessages((prev) => [...prev, ...rows.filter((r) => !prev.some((m) => m.id === r.id)).map((r): Msg => ({ id: r.id, from: "agent", text: r.message, ts: new Date(r.created_at).getTime() }))]);
        if (live.current.view === "voice" && !live.current.speakerOff) speak(rows.map((r) => r.message).join(". "), localeOf(live.current.lang));
        void supabase.rpc("mark_conversation_read", { _conversation_id: convId });
        setUnread(0);
      }
      const { data: c } = await supabase.from("chat_conversations").select("id, needs_agent, status, ticket_no, rating").eq("id", convId).maybeSingle();
      if (c && (c.status !== live.current.conv?.status || c.rating !== live.current.conv?.rating)) { live.current.conv = c; setConv(c); }
    };
    void tick();
    const timer = window.setInterval(tick, 4000);
    return () => window.clearInterval(timer);
  }, [open, userId, conv?.id, conv?.needs_agent, localeOf]);

  // Badge on the button: agent replies the customer has not opened yet
  useEffect(() => {
    if (!userId || open) return;
    const check = async () => {
      const { count } = await supabase.from("chat_messages").select("id", { count: "exact", head: true }).neq("sender_id", userId).eq("is_read", false).eq("is_bot", false);
      setUnread(count ?? 0);
    };
    void check();
    const timer = window.setInterval(check, 30000);
    return () => window.clearInterval(timer);
  }, [userId, open]);

  // A new customer (login/logout) starts clean
  useEffect(() => {
    setMessages([]);
    setConv(null);
    live.current.conv = null;
    resumed.current = null;
    lastSeen.current = new Date(0).toISOString();
  }, [userId]);

  const rate = async (rating: number) => {
    if (!conv) return;
    setConv({ ...conv, rating });
    await supabase.from("chat_conversations").update({ rating }).eq("id", conv.id);
  };

  // ---------------------------------------------------------------- voice call

  const hear = useCallback(() => {
    stopListening.current();
    const { view: v, micOff: off, lang: l } = live.current;
    if (v !== "voice" || off) { setPhase("paused"); return; }
    setPhase("listening");
    setHeard("");
    let got = false;
    stopListening.current = listen(localeOf(l), {
      onInterim: setHeard,
      onFinal: (text) => {
        got = true;
        setHeard(text);
        void send(text, true, () => hear());
      },
      onError: (error) => {
        if (error === "not-allowed" || error === "service-not-allowed") {
          setVoiceNote("Microphone access is blocked. Allow the microphone in your browser, or type your message.");
          setMicOff(true);
          live.current.micOff = true;
        } else if (error === "language-not-supported" || error === "unsupported") {
          setVoiceNote("Voice input is not available for this language on this device. Please type your message.");
          setMicOff(true);
          live.current.micOff = true;
        }
      },
      // Silence: keep listening for as long as the call is on
      onEnd: () => { if (!got) window.setTimeout(() => { if (live.current.view === "voice" && !live.current.micOff) hear(); else setPhase("paused"); }, 300); },
    });
  }, [localeOf, send]);

  const startVoice = () => {
    setView("voice");
    live.current.view = "voice";
    setSeconds(0);
    setVoiceNote("");
    setMicOff(false);
    live.current.micOff = false;
    if (live.current.conv) void supabase.from("chat_conversations").update({ channel: "voice" }).eq("id", live.current.conv.id);
    const greeting = reply(live.current.lang, "greet");
    add({ from: "bot", text: greeting });
    if (live.current.speakerOff) hear();
    else { setPhase("speaking"); speak(greeting, localeOf(live.current.lang), () => hear()); }
  };

  const endVoice = useCallback(() => {
    stopListening.current();
    stopSpeaking();
    const { conv: c, seconds: s, view: v } = live.current;
    if (v === "voice" && c && s > 0) void supabase.from("chat_conversations").update({ channel: "voice", voice_seconds: s }).eq("id", c.id);
    live.current.view = "chat";
    setView("chat");
    setPhase("paused");
  }, []);

  useEffect(() => {
    if (view !== "voice") return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [view]);

  // Leaving the page or closing the box ends the call
  useEffect(() => () => { stopListening.current(); stopSpeaking(); }, []);
  useEffect(() => { if (!open && live.current.view === "voice") endVoice(); }, [open, endVoice]);

  const toggleMic = () => {
    const off = !micOff;
    setMicOff(off);
    live.current.micOff = off;
    if (off) { stopListening.current(); setPhase("paused"); } else { setVoiceNote(""); hear(); }
  };
  const toggleSpeaker = () => {
    const off = !speakerOff;
    setSpeakerOff(off);
    live.current.speakerOff = off;
    if (off && phase === "speaking") { stopSpeaking(); hear(); }
  };
  /** Tapping the big button while the bot talks cuts it short and listens again. */
  const interrupt = () => {
    if (phase === "speaking") { stopSpeaking(); hear(); } else if (micOff) toggleMic();
  };

  const close = () => {
    setOpen(false);
    if (!conv?.needs_agent) { setMessages([]); setConv(null); live.current.conv = null; }
  };

  if (pathname.startsWith("/admin") || ["/login", "/signup", "/onboarding"].includes(pathname)) return null;

  const loginHref = `/login?next=${encodeURIComponent(pathname + search)}`;
  const productRow = (products: BotProduct[]) => (
    <div className="mt-2 flex w-full gap-2 overflow-x-auto pb-1 text-left [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {products.map((p) => {
        const price = (p.guest_price ?? 0) > 0 ? p.guest_price! : p.retail_price ?? 0;
        return (
          <Link key={p.id} to={`/product/${p.slug}`} onClick={() => setOpen(false)} className="w-28 shrink-0 rounded-xl bg-white p-2 ring-1 ring-[#eee6ec]">
            <div className="aspect-square overflow-hidden rounded-lg bg-[#fbf8fa]">
              {p.images?.[0] && <SignedImage src={p.images[0]} alt={p.name} loading="lazy" className="h-full w-full object-cover" />}
            </div>
            <p className="mt-1.5 line-clamp-2 text-[11px] font-medium leading-tight text-[#2a0222]">{p.name}</p>
            {price > 0 && <p className="mt-0.5 text-[11px] font-semibold text-[#4f0341]">{formatPrice(price)}</p>}
          </Link>
        );
      })}
    </div>
  );
  // On the voice screen: the bot's latest reply, and the products it found, stay visible while the call goes on
  const lastBot = [...messages].reverse().find((m) => m.from === "bot");
  const voiceProducts = lastBot?.products?.length ? lastBot.products : null;
  const newChat = () => {
    setMenu(false);
    if (conv?.needs_agent && conv.status !== "resolved") return;
    setMessages([]); setConv(null); live.current.conv = null;
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => { setOpen(true); setUnread(0); }}
        aria-label={unread ? `Open support chat, ${unread} new messages` : "Open support chat"}
        className="fixed bottom-20 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-[#4f0341] text-white shadow-[0_10px_24px_-8px_rgba(79,3,65,0.7)] transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:right-6"
      >
        <Headphones className="h-6 w-6" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#e5484d] px-1 text-[11px] font-semibold">{unread}</span>}
      </button>
    );
  }

  return (
    <section
      aria-label="Customer support"
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-white md:inset-auto md:bottom-6 md:right-6 md:h-[600px] md:max-h-[calc(100dvh-3rem)] md:w-[380px] md:rounded-2xl md:border md:border-[#eee6ec] md:shadow-[0_24px_60px_-20px_rgba(27,23,64,0.35)]"
    >
      <header className="flex shrink-0 items-center gap-2 bg-[#4f0341] px-4 py-3 text-white">
        {view === "voice" ? (
          <button type="button" onClick={endVoice} aria-label="Back to chat" className="-ml-1 grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"><ArrowLeft className="h-5 w-5" /></button>
        ) : (
          <Headphones className="h-5 w-5" aria-hidden="true" />
        )}
        <h2 className="flex-1 text-base font-semibold">{view === "voice" ? "Voice Chat" : "Chat Support"}</h2>
        <button type="button" onClick={() => setOpen(false)} aria-label="Minimise" className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"><Minus className="h-5 w-5" /></button>
        <button type="button" onClick={close} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"><X className="h-5 w-5" /></button>
      </header>

      {view === "voice" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-white px-5 py-5 text-center [&>*]:shrink-0">
          <div className="flex w-full justify-center">
            <span className="rounded-full bg-[#f3e8f0] px-5 py-1.5 text-base font-semibold tabular-nums text-[#2a0222]">{clock(seconds)}</span>
          </div>

          <button type="button" onClick={interrupt} aria-label={phase === "speaking" ? "Stop speaking and listen" : "Microphone"} className={cn("relative grid shrink-0 place-items-center rounded-full transition-all", voiceProducts ? "mt-2 h-20 w-20" : "mt-7 h-44 w-44")}>
            <span className={cn("absolute inset-0 rounded-full bg-[#4f0341]/10", phase === "listening" && "animate-ping [animation-duration:1.8s]")} />
            <span className="absolute inset-0 rounded-full bg-[#4f0341]/[0.07]" />
            <span className={cn("absolute rounded-full bg-[#4f0341]/15", voiceProducts ? "inset-2" : "inset-5")} />
            <span className={cn("relative grid place-items-center rounded-full text-white transition-all", voiceProducts ? "h-12 w-12" : "h-20 w-20", micOff ? "bg-[#8a85a6]" : "bg-[#4f0341]")}>
              {micOff ? <MicOff className={voiceProducts ? "h-5 w-5" : "h-8 w-8"} /> : phase === "speaking" ? <Volume2 className={voiceProducts ? "h-5 w-5" : "h-8 w-8"} /> : <Mic className={voiceProducts ? "h-5 w-5" : "h-8 w-8"} />}
            </span>
          </button>

          <p className={cn("text-base font-semibold text-[#2a0222]", voiceProducts ? "mt-2" : "mt-5")} aria-live="polite">
            {micOff ? "Microphone off" : phase === "listening" ? "Listening..." : phase === "speaking" ? "Speaking..." : phase === "thinking" ? "One moment..." : "Paused"}
          </p>
          <div className={cn("flex items-center gap-1", voiceProducts ? "mt-1 h-5" : "mt-3 h-8")} aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className={cn("w-1 rounded-full bg-[#4f0341]", phase === "listening" || phase === "speaking" ? "animate-pulse" : "opacity-30")}
                style={{ height: `${voiceProducts ? 4 + ((i * 7) % 5) * 3 : 8 + ((i * 7) % 5) * 5}px`, animationDelay: `${(i % 6) * 120}ms` }}
              />
            ))}
          </div>
          {voiceNote && <p className="mt-2 text-xs text-[#b4441b]">{voiceNote}</p>}
          {heard && phase !== "speaking" && <p className="mt-3 max-w-full text-sm italic text-[#5f5a7a]">“{heard}”</p>}
          {lastBot && (phase === "speaking" || !heard) && (
            <p className="mt-3 line-clamp-4 max-w-full whitespace-pre-line text-[15px] text-[#2a0222]" aria-live="polite">{lastBot.text}</p>
          )}
          {noVoice && phase !== "listening" && <p className="mt-1 text-xs text-[#5f5a7a]">This device has no voice for this language, so the reply is shown here.</p>}
          {voiceProducts && productRow(voiceProducts)}

          {conv?.needs_agent && <p className="mt-2 text-xs text-[#5f5a7a]">Ticket #{conv.ticket_no}: what you say is sent to our support team as text.</p>}

          <div className="mt-auto grid w-full grid-cols-3 gap-2 pt-6 text-xs font-medium text-[#2a0222]">
            <button type="button" onClick={toggleMic} disabled={!canListen} className="flex flex-col items-center gap-1.5 disabled:opacity-40">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[#f9f5f8]">{micOff ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</span>
              {micOff ? "Unmute" : "Mute"}
            </button>
            <button type="button" onClick={toggleSpeaker} className="flex flex-col items-center gap-1.5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[#f9f5f8]">{speakerOff ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</span>
              Speaker
            </button>
            <button type="button" onClick={endVoice} className="flex flex-col items-center gap-1.5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[#e5484d] text-white"><PhoneOff className="h-5 w-5" /></span>
              End
            </button>
          </div>
        </div>
      ) : (
        <>
          <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4">
            {/* Photo-free welcome strip: brand mark, a line of help text and the online badge */}
            <div className="-mx-4 -mt-4 flex items-center gap-3 border-b border-black/10 bg-[#f9f9f9] px-4 py-5">
              <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-full bg-primary text-white">
                <Headphones className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-['Jost',system-ui,sans-serif] text-lg leading-none tracking-[0.06em] text-black" aria-label="desivae">DЄSIVAЄ.</span>
                <span className="mt-1.5 block text-xs text-black/70">Orders, delivery, returns and coupons — ask us anything.</span>
              </span>
              <p className="flex flex-shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-black ring-1 ring-black/10">
                <span className="h-2 w-2 rounded-full bg-[#30a46c]" /> Online
              </p>
            </div>
            {conv?.needs_agent && (
              <p className="text-center text-xs text-[#5f5a7a]">Ticket #{conv.ticket_no} · {conv.status === "resolved" ? "Resolved" : "With our support team"}</p>
            )}

            <p className="w-fit max-w-[85%] rounded-2xl rounded-tl-md bg-[#f9f5f8] px-4 py-2.5 text-[15px] text-[#2a0222]">{reply(lang, "greet")}</p>

            <button
              type="button"
              onClick={startVoice}
              disabled={!canListen}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#f3e8f0] p-3.5 text-left transition-colors hover:bg-[#f0e2ec] disabled:opacity-60"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#4f0341] text-white"><Mic className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-[#2a0222]">Tap to speak</span>
                <span className="block text-xs text-[#5f5a7a]">{canListen ? "(Voice Chat)" : "Voice chat is not supported in this browser"}</span>
              </span>
              <span className="flex h-8 items-center gap-[3px]" aria-hidden="true">
                {WAVE.map((h, i) => <span key={i} className="w-[3px] rounded-full bg-[#4f0341]/60" style={{ height: h }} />)}
              </span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              {CHIPS.map(([label, message]) => (
                <button key={label} type="button" onClick={() => void send(message, false)} className="rounded-xl border border-[#eee6ec] bg-white px-1 py-2 text-[13px] font-medium text-[#2a0222] hover:border-[#4f0341]">
                  {label}
                </button>
              ))}
            </div>

            {messages.map((m) => (
              <div key={m.id} className={cn("flex flex-col", m.from === "me" ? "items-end" : "items-start")}>
                {m.from === "agent" && <span className="mb-0.5 text-[11px] font-medium text-[#4f0341]">Support agent</span>}
                <p className={cn("max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 text-sm", m.from === "me" ? "rounded-tr-md bg-[#4f0341] text-white" : "rounded-tl-md bg-[#f9f5f8] text-[#2a0222]")}>
                  {m.text}
                </p>
                {m.products && productRow(m.products)}
                {m.actions && (
                  <div className="mt-2 flex gap-2">
                    {m.actions.includes("agent") && !conv?.needs_agent && (
                      <button type="button" onClick={() => void send("Talk to an agent", false)} className="rounded-full bg-[#4f0341] px-3 py-1.5 text-xs font-medium text-white">Talk to Agent</button>
                    )}
                    {m.actions.includes("login") && !userId && (
                      <Link to={loginHref} onClick={() => setOpen(false)} className="rounded-full bg-[#4f0341] px-3 py-1.5 text-xs font-medium text-white">Log in</Link>
                    )}
                  </div>
                )}
                <span className="mt-0.5 text-[10px] text-[#8a85a6]">{time(m.ts)}</span>
              </div>
            ))}

            {typing && (
              <p className="flex w-fit gap-1 rounded-2xl rounded-tl-md bg-[#f9f5f8] px-4 py-3" aria-label="Typing">
                {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8a85a6]" style={{ animationDelay: `${i * 150}ms` }} />)}
              </p>
            )}

            {conv?.status === "resolved" && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f9f5f8] px-3.5 py-2.5 text-sm text-[#2a0222]">
                {conv.rating ? "Thank you for your feedback." : "Was this chat helpful?"}
                {!conv.rating && (
                  <span className="flex gap-2">
                    <button type="button" onClick={() => void rate(5)} aria-label="Yes, helpful" className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-[#eee6ec] hover:text-[#30a46c]"><ThumbsUp className="h-4 w-4" /></button>
                    <button type="button" onClick={() => void rate(1)} aria-label="No, not helpful" className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-[#eee6ec] hover:text-[#e5484d]"><ThumbsDown className="h-4 w-4" /></button>
                  </span>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); const text = input; setInput(""); void send(text); }}
            className="relative shrink-0 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2"
          >
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type a message..."
                maxLength={1000}
                aria-label="Message"
                className="h-12 min-w-0 flex-1 rounded-xl border border-[#eee6ec] bg-white px-4 text-[15px] outline-none focus:border-[#4f0341]"
              />
              <button type="submit" disabled={!input.trim()} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#4f0341] text-white disabled:opacity-50"><ChevronRight className="h-6 w-6" /></button>
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              <button type="button" onClick={() => setMenu((v) => !v)} aria-label="More options" aria-expanded={menu} className="grid h-9 w-9 place-items-center rounded-full text-[#4f0341] hover:bg-[#f9f5f8]"><Settings className="h-5 w-5" /></button>
            </div>
            {menu && (
              <div className="absolute bottom-14 right-4 z-10 w-52 overflow-hidden rounded-xl border border-[#eee6ec] bg-white py-1 text-sm shadow-[0_12px_30px_-12px_rgba(27,23,64,0.35)]">
                {MORE.map(([label, message]) => (
                  <button key={label} type="button" onClick={() => { setMenu(false); void send(message, false); }} className="block w-full px-3.5 py-2 text-left text-[#2a0222] hover:bg-[#f9f5f8]">{label}</button>
                ))}
                <button type="button" onClick={newChat} className="block w-full border-t border-[#eee6ec] px-3.5 py-2 text-left text-[#2a0222] hover:bg-[#f9f5f8]">Start new chat</button>
              </div>
            )}
          </form>
        </>
      )}
    </section>
  );
}
