import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronRight, Globe, Headphones, Mic, MicOff, Minus, PhoneOff, Settings, ThumbsDown, ThumbsUp, Volume2, VolumeX, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { SignedImage } from "@/components/common/SignedImage";
import { cn } from "@/lib/utils";
import { answer, type BotProduct } from "@/lib/support/bot";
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

const LANG_KEY = "desivae-support-lang";
const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
let seq = 0;
const newId = () => `m${Date.now()}-${seq++}`;

/** Floating support button with the chat box and the voice chat screen. */
export function SupportWidget() {
  const { pathname, search } = useLocation();
  const { user } = useAuth();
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
  const [setting, setSetting] = useState<"auto" | Lang>(() => {
    const saved = typeof localStorage === "undefined" ? null : localStorage.getItem(LANG_KEY);
    return isLang(saved) ? saved : "auto";
  });
  // Voice call
  const [phase, setPhase] = useState<"listening" | "thinking" | "speaking" | "paused">("paused");
  const [heard, setHeard] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [micOff, setMicOff] = useState(false);
  const [speakerOff, setSpeakerOff] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");

  const deviceLang: Lang = (() => {
    const l = typeof navigator === "undefined" ? "en" : navigator.language.slice(0, 2).toLowerCase();
    return isLang(l) ? l : "en";
  })();
  // In auto mode the language follows what the customer last wrote or said
  const [autoLang, setAutoLang] = useState<Lang>(deviceLang);
  const lang: Lang = setting === "auto" ? autoLang : setting;

  const localeOf = useCallback(
    (l: Lang) => (l === "en" ? (country === "GB" ? "en-GB" : country === "AU" ? "en-AU" : "en-US") : LANGS.find((x) => x.code === l)!.speech),
    [country],
  );

  // Latest values for callbacks that outlive a render (speech events, timers)
  const live = useRef({ lang, setting, conv, userId, view, micOff, speakerOff, open, seconds });
  live.current = { lang, setting, conv, userId, view, micOff, speakerOff, open, seconds };
  const stopListening = useRef<() => void>(() => {});
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const lastSeen = useRef<string>(new Date(0).toISOString());
  const resumed = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const add = useCallback((m: Omit<Msg, "id" | "ts">) => setMessages((prev) => [...prev, { ...m, id: newId(), ts: Date.now() }]), []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing, open, view]);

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
      if (live.current.view === "voice" && !live.current.speakerOff) {
        setPhase("speaking");
        speak(m.text, localeOf(l), onSpoken);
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

  /** One customer turn. `auto` is false for the quick buttons, which are always in English. */
  const send = useCallback(
    async (raw: string, auto = true, onSpoken?: () => void) => {
      const text = raw.trim();
      if (!text) return onSpoken?.();
      const { setting: s, lang: preferred, conv: c, userId: uid } = live.current;
      const l = s === "auto" && auto ? detectLang(text, preferred) : preferred;
      if (s === "auto" && auto && l !== preferred) setAutoLang(l);
      add({ from: "me", text });
      save(text, false);
      if (c?.needs_agent && !/^talk to an agent$/i.test(text)) return onSpoken?.(); // a person answers from here on
      setTyping(true);
      setPhase("thinking");
      const res = await answer(text, l, uid, false);
      setTyping(false);
      if (res.handover) return handover(l, onSpoken);
      const actions: Action[] = [...(res.offerAgent && !live.current.conv?.needs_agent ? (["agent"] as const) : []), ...(res.needLogin ? (["login"] as const) : [])];
      say({ text: res.text, ...(res.products ? { products: res.products } : {}), ...(actions.length ? { actions } : {}) }, l, onSpoken);
    },
    [add, save, say, handover],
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

  const changeLang = (v: string) => {
    const next = v === "auto" ? "auto" : isLang(v) ? v : "auto";
    setSetting(next);
    if (next === "auto") localStorage.removeItem(LANG_KEY); else localStorage.setItem(LANG_KEY, next);
    live.current.setting = next;
    if (next !== "auto") live.current.lang = next;
    if (view === "voice" && !micOff) { stopSpeaking(); hear(); }
  };

  const close = () => {
    setOpen(false);
    if (!conv?.needs_agent) { setMessages([]); setConv(null); live.current.conv = null; }
  };

  if (pathname.startsWith("/admin") || ["/login", "/signup", "/onboarding"].includes(pathname)) return null;

  const loginHref = `/login?next=${encodeURIComponent(pathname + search)}`;
  const langSelect = (
    <label className="flex items-center gap-2 rounded-full border border-[#e7e5f5] bg-white px-3 py-1.5 text-sm text-[#1b1740]">
      <Globe className="h-4 w-4 text-[#5a4fcf]" aria-hidden="true" />
      <span className="sr-only">Language</span>
      <select value={setting} onChange={(e) => changeLang(e.target.value)} className="max-w-[9.5rem] bg-transparent text-sm font-medium outline-none">
        <option value="auto">All Languages</option>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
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
        className="fixed bottom-20 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-[#5a4fcf] text-white shadow-[0_10px_24px_-8px_rgba(90,79,207,0.7)] transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:right-6"
      >
        <Headphones className="h-6 w-6" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#e5484d] px-1 text-[11px] font-semibold">{unread}</span>}
      </button>
    );
  }

  return (
    <section
      aria-label="Customer support"
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-white md:inset-auto md:bottom-6 md:right-6 md:h-[600px] md:max-h-[calc(100dvh-3rem)] md:w-[380px] md:rounded-2xl md:border md:border-[#e7e5f5] md:shadow-[0_24px_60px_-20px_rgba(27,23,64,0.35)]"
    >
      <header className="flex shrink-0 items-center gap-2 bg-[#5a4fcf] px-4 py-3 text-white">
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
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-white px-5 py-5 text-center">
          <div className="relative flex w-full items-center justify-center">
            <span className="rounded-full bg-[#ebe7ff] px-5 py-1.5 text-base font-semibold tabular-nums text-[#1b1740]">{clock(seconds)}</span>
            <button type="button" onClick={endVoice} aria-label="End voice chat" className="absolute right-0 grid h-10 w-10 place-items-center rounded-full bg-[#e5484d] text-white"><PhoneOff className="h-4 w-4" /></button>
          </div>

          <button type="button" onClick={interrupt} aria-label={phase === "speaking" ? "Stop speaking and listen" : "Microphone"} className="relative mt-7 grid h-44 w-44 place-items-center rounded-full">
            <span className={cn("absolute inset-0 rounded-full bg-[#5a4fcf]/10", phase === "listening" && "animate-ping [animation-duration:1.8s]")} />
            <span className="absolute inset-0 rounded-full bg-[#5a4fcf]/[0.07]" />
            <span className="absolute inset-5 rounded-full bg-[#5a4fcf]/15" />
            <span className={cn("relative grid h-20 w-20 place-items-center rounded-full text-white transition-colors", micOff ? "bg-[#8a85a6]" : "bg-[#5a4fcf]")}>
              {micOff ? <MicOff className="h-8 w-8" /> : phase === "speaking" ? <Volume2 className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
            </span>
          </button>

          <p className="mt-5 text-base font-semibold text-[#1b1740]" aria-live="polite">
            {micOff ? "Microphone off" : phase === "listening" ? "Listening..." : phase === "speaking" ? "Speaking..." : phase === "thinking" ? "One moment..." : "Paused"}
          </p>
          <div className="mt-3 flex h-8 items-center gap-1" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className={cn("w-1 rounded-full bg-[#5a4fcf]", phase === "listening" || phase === "speaking" ? "animate-pulse" : "opacity-30")}
                style={{ height: `${8 + ((i * 7) % 5) * 5}px`, animationDelay: `${(i % 6) * 120}ms` }}
              />
            ))}
          </div>
          <p className="mt-3 min-h-[2.5rem] max-w-full text-sm text-[#5f5a7a]">{voiceNote || heard || messages.at(-1)?.text.split("\n")[0]}</p>

          <div className="mt-2 w-full rounded-xl bg-[#f3f1fb] px-4 py-3 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#1b1740]">Language: {setting === "auto" ? "Auto-Detect" : LANGS.find((l) => l.code === setting)?.label}</span>
              {langSelect}
            </div>
            <p className="mt-1 text-xs text-[#5f5a7a]">English / हिंदी / தமிழ் / తెలుగు + More</p>
          </div>
          {conv?.needs_agent && <p className="mt-2 text-xs text-[#5f5a7a]">Ticket #{conv.ticket_no}: what you say is sent to our support team as text.</p>}

          <div className="mt-auto grid w-full grid-cols-3 gap-2 pt-6 text-xs font-medium text-[#1b1740]">
            <button type="button" onClick={toggleMic} disabled={!canListen} className="flex flex-col items-center gap-1.5 disabled:opacity-40">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[#f3f1fb]">{micOff ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</span>
              {micOff ? "Unmute" : "Mute"}
            </button>
            <button type="button" onClick={toggleSpeaker} className="flex flex-col items-center gap-1.5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[#f3f1fb]">{speakerOff ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}</span>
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
            <div className="relative mx-auto w-fit">
              <img src="/cdn/support-center-hero.webp" alt="desivae support" width={112} height={112} className="h-28 w-28 rounded-full bg-[#ebe7ff] object-cover object-[78%_center] ring-4 ring-[#ebe7ff]" />
              <p className="absolute -right-16 bottom-0 flex items-center gap-1.5 text-sm font-medium text-[#1b1740]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#30a46c]" /> Online
              </p>
            </div>
            {conv?.needs_agent && (
              <p className="text-center text-xs text-[#5f5a7a]">Ticket #{conv.ticket_no} · {conv.status === "resolved" ? "Resolved" : "With our support team"}</p>
            )}

            <p className="w-fit max-w-[85%] rounded-2xl rounded-tl-md bg-[#f3f1fb] px-4 py-2.5 text-[15px] text-[#1b1740]">{reply(lang, "greet")}</p>

            <button
              type="button"
              onClick={startVoice}
              disabled={!canListen}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#ebe7ff] p-3.5 text-left transition-colors hover:bg-[#e2ddff] disabled:opacity-60"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#5a4fcf] text-white"><Mic className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-[#1b1740]">Tap to speak</span>
                <span className="block text-xs text-[#5f5a7a]">{canListen ? "(Voice Chat)" : "Voice chat is not supported in this browser"}</span>
              </span>
              <span className="flex h-8 items-center gap-[3px]" aria-hidden="true">
                {WAVE.map((h, i) => <span key={i} className="w-[3px] rounded-full bg-[#5a4fcf]/60" style={{ height: h }} />)}
              </span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              {CHIPS.map(([label, message]) => (
                <button key={label} type="button" onClick={() => void send(message, false)} className="rounded-xl border border-[#e7e5f5] bg-white px-1 py-2 text-[13px] font-medium text-[#1b1740] hover:border-[#5a4fcf]">
                  {label}
                </button>
              ))}
            </div>

            {messages.map((m) => (
              <div key={m.id} className={cn("flex flex-col", m.from === "me" ? "items-end" : "items-start")}>
                {m.from === "agent" && <span className="mb-0.5 text-[11px] font-medium text-[#5a4fcf]">Support agent</span>}
                <p className={cn("max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 text-sm", m.from === "me" ? "rounded-tr-md bg-[#5a4fcf] text-white" : "rounded-tl-md bg-[#f3f1fb] text-[#1b1740]")}>
                  {m.text}
                </p>
                {m.products && (
                  <div className="mt-2 flex w-full gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {m.products.map((p) => {
                      const price = (p.guest_price ?? 0) > 0 ? p.guest_price! : p.retail_price ?? 0;
                      return (
                        <Link key={p.id} to={`/product/${p.slug}`} onClick={() => setOpen(false)} className="w-28 shrink-0 rounded-xl bg-white p-2 ring-1 ring-[#e7e5f5]">
                          <div className="aspect-square overflow-hidden rounded-lg bg-[#f7f6ff]">
                            {p.images?.[0] && <SignedImage src={p.images[0]} alt={p.name} loading="lazy" className="h-full w-full object-cover" />}
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] font-medium leading-tight text-[#1b1740]">{p.name}</p>
                          {price > 0 && <p className="mt-0.5 text-[11px] font-semibold text-[#5a4fcf]">{formatPrice(price)}</p>}
                        </Link>
                      );
                    })}
                  </div>
                )}
                {m.actions && (
                  <div className="mt-2 flex gap-2">
                    {m.actions.includes("agent") && !conv?.needs_agent && (
                      <button type="button" onClick={() => void send("Talk to an agent", false)} className="rounded-full bg-[#5a4fcf] px-3 py-1.5 text-xs font-medium text-white">Talk to Agent</button>
                    )}
                    {m.actions.includes("login") && !userId && (
                      <Link to={loginHref} onClick={() => setOpen(false)} className="rounded-full bg-[#5a4fcf] px-3 py-1.5 text-xs font-medium text-white">Log in</Link>
                    )}
                  </div>
                )}
                <span className="mt-0.5 text-[10px] text-[#8a85a6]">{time(m.ts)}</span>
              </div>
            ))}

            {typing && (
              <p className="flex w-fit gap-1 rounded-2xl rounded-tl-md bg-[#f3f1fb] px-4 py-3" aria-label="Typing">
                {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8a85a6]" style={{ animationDelay: `${i * 150}ms` }} />)}
              </p>
            )}

            {conv?.status === "resolved" && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f3f1fb] px-3.5 py-2.5 text-sm text-[#1b1740]">
                {conv.rating ? "Thank you for your feedback." : "Was this chat helpful?"}
                {!conv.rating && (
                  <span className="flex gap-2">
                    <button type="button" onClick={() => void rate(5)} aria-label="Yes, helpful" className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-[#e7e5f5] hover:text-[#30a46c]"><ThumbsUp className="h-4 w-4" /></button>
                    <button type="button" onClick={() => void rate(1)} aria-label="No, not helpful" className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-[#e7e5f5] hover:text-[#e5484d]"><ThumbsDown className="h-4 w-4" /></button>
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
                className="h-12 min-w-0 flex-1 rounded-xl border border-[#e7e5f5] bg-white px-4 text-[15px] outline-none focus:border-[#5a4fcf]"
              />
              <button type="submit" disabled={!input.trim()} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#5a4fcf] text-white disabled:opacity-50"><ChevronRight className="h-6 w-6" /></button>
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              {langSelect}
              <button type="button" onClick={() => setMenu((v) => !v)} aria-label="More options" aria-expanded={menu} className="grid h-9 w-9 place-items-center rounded-full text-[#5a4fcf] hover:bg-[#f3f1fb]"><Settings className="h-5 w-5" /></button>
            </div>
            {menu && (
              <div className="absolute bottom-14 right-4 z-10 w-52 overflow-hidden rounded-xl border border-[#e7e5f5] bg-white py-1 text-sm shadow-[0_12px_30px_-12px_rgba(27,23,64,0.35)]">
                {MORE.map(([label, message]) => (
                  <button key={label} type="button" onClick={() => { setMenu(false); void send(message, false); }} className="block w-full px-3.5 py-2 text-left text-[#1b1740] hover:bg-[#f3f1fb]">{label}</button>
                ))}
                <button type="button" onClick={newChat} className="block w-full border-t border-[#e7e5f5] px-3.5 py-2 text-left text-[#1b1740] hover:bg-[#f3f1fb]">Start new chat</button>
              </div>
            )}
          </form>
        </>
      )}
    </section>
  );
}
