import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { ArrowDown, ArrowLeft, ArrowUp, Bot, Download, Headphones, Loader2, MessageSquare, Mic, Phone, Search, Send, Smile, Ticket } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { loadAdminConversations, loadSupportAgents, type SupportConversation } from "@/lib/admin-chat";
import { LANGS } from "@/lib/support/i18n";

type Message = Tables<"chat_messages">;
type Order = Pick<Tables<"orders">, "id" | "order_number" | "status" | "total_amount" | "created_at">;
type Filter = "live" | "tickets" | "voice" | "bot" | "all";

const FILTERS: [Filter, string][] = [["live", "Live"], ["tickets", "Tickets"], ["voice", "Voice"], ["bot", "Bot"], ["all", "All"]];
const STATUS: Record<string, { label: string; cls: string }> = {
  bot: { label: "Bot", cls: "bg-slate-100 text-slate-600" },
  open: { label: "Open", cls: "bg-amber-100 text-amber-800" },
  pending: { label: "Replied", cls: "bg-blue-100 text-blue-700" },
  resolved: { label: "Resolved", cls: "bg-emerald-100 text-emerald-700" },
};
const isLive = (c: SupportConversation) => c.needs_agent && c.status !== "resolved";
const nameOf = (c: SupportConversation) => c.buyer_profile?.full_name || c.buyer_profile?.email || "Customer";
const langLabel = (code: string | null) => LANGS.find((l) => l.code === code)?.label ?? "";
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const SELECT = "h-9 rounded-md border border-input bg-background px-2 text-sm";

/** Admin CRM for support: queue, transcript with reply, ticket controls and the customer's profile. */
export default function AdminChat() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [agents, setAgents] = useState<{ user_id: string; name: string }[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [filter, setFilter] = useState<Filter>("live");
  const [query, setQuery] = useState("");
  const [days, setDays] = useState(30);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;
  const listRef = useRef<HTMLDivElement>(null);

  const active = conversations.find((c) => c.id === activeId) ?? null;

  const refresh = useCallback(async () => {
    try {
      setConversations(await loadAdminConversations());
      setState("ready");
    } catch (error) {
      console.error("Error loading support conversations:", error);
      setState((s) => (s === "loading" ? "error" : s));
    }
  }, []);

  // Realtime is not running on the server: the queue refreshes every few seconds instead
  useEffect(() => {
    void refresh();
    loadSupportAgents().then(setAgents).catch((e) => console.error("Error loading agents:", e));
    const timer = window.setInterval(refresh, 8000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const loadMessages = useCallback(async (id: string) => {
    const { data, error } = await supabase.from("chat_messages").select("*").eq("conversation_id", id).order("created_at", { ascending: true });
    if (error || activeRef.current !== id) return;
    setMessages((prev) => (prev.length === data.length && prev.at(-1)?.id === data.at(-1)?.id ? prev : data));
    if (data.some((m) => !m.is_read && m.sender_id !== user?.id)) {
      await supabase.rpc("mark_conversation_read", { _conversation_id: id });
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, is_read: true } : c)));
    }
  }, [user?.id]);

  useEffect(() => {
    setMessages([]);
    setOrders([]);
    if (!activeId) return;
    void loadMessages(activeId);
    const timer = window.setInterval(() => void loadMessages(activeId), 4000);
    return () => window.clearInterval(timer);
  }, [activeId, loadMessages]);

  const buyerId = active?.buyer_id;
  useEffect(() => {
    if (!buyerId) return;
    supabase.from("orders").select("id, order_number, status, total_amount, created_at").eq("user_id", buyerId).order("created_at", { ascending: false }).limit(5)
      .then(({ data }) => setOrders(data ?? []));
  }, [buyerId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  /** Changes ticket fields on the open conversation. */
  const patch = async (changes: Partial<Tables<"chat_conversations">>) => {
    if (!active) return;
    setConversations((prev) => prev.map((c) => (c.id === active.id ? { ...c, ...changes } : c)));
    const { error } = await supabase.from("chat_conversations").update(changes).eq("id", active.id);
    if (error) {
      toast({ title: "Could not save", description: error.message, variant: "destructive" });
      void refresh();
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !active || !user || sending) return;
    setSending(true);
    const { data, error } = await supabase.from("chat_messages").insert({ conversation_id: active.id, sender_id: user.id, message: body, is_read: false }).select("*").single();
    setSending(false);
    if (error) {
      toast({ title: "Message not sent", description: error.message, variant: "destructive" });
      return;
    }
    setText("");
    setMessages((prev) => [...prev, data]);
    // Replying takes the conversation over from the bot and assigns it if nobody has it yet
    await patch({ last_message_at: new Date().toISOString(), is_read: true, needs_agent: true, status: "pending", admin_id: active.admin_id ?? user.id });
    void refresh();
  };

  const since = Date.now() - days * 86400000;
  const inPeriod = useMemo(() => conversations.filter((c) => new Date(c.created_at).getTime() >= since), [conversations, since]);
  // The period before this one, for the trend under each number
  const prevPeriod = useMemo(() => conversations.filter((c) => { const t = new Date(c.created_at).getTime(); return t < since && t >= since - days * 86400000; }), [conversations, since, days]);
  const happy = (list: SupportConversation[]) => { const r = list.filter((c) => c.rating != null); return r.length ? Math.round((r.filter((c) => (c.rating ?? 0) >= 4).length / r.length) * 100) : null; };
  const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : now ? 100 : 0);
  const count = (list: SupportConversation[], test: (c: SupportConversation) => boolean) => list.filter(test).length;
  const isVoice = (c: SupportConversation) => c.channel === "voice";
  const isTicket = (c: SupportConversation) => c.ticket_no != null;
  const satisfaction = happy(inPeriod), satisfactionBefore = happy(prevPeriod);
  const stats = [
    { icon: MessageSquare, label: "Live Chats", value: conversations.filter(isLive).length, trend: change(count(inPeriod, (c) => !isVoice(c)), count(prevPeriod, (c) => !isVoice(c))), unit: "%", tone: "text-blue-600 bg-blue-50" },
    { icon: Phone, label: "Voice Calls", value: count(inPeriod, isVoice), trend: change(count(inPeriod, isVoice), count(prevPeriod, isVoice)), unit: "%", tone: "text-emerald-600 bg-emerald-50" },
    { icon: Ticket, label: "Open Tickets", value: conversations.filter((c) => isTicket(c) && c.status !== "resolved").length, trend: change(count(inPeriod, isTicket), count(prevPeriod, isTicket)), unit: "%", tone: "text-amber-600 bg-amber-50" },
    { icon: Smile, label: "Customer Satisfaction", value: satisfaction == null ? "–" : `${satisfaction}%`, trend: satisfaction == null || satisfactionBefore == null ? 0 : satisfaction - satisfactionBefore, unit: " pts", tone: "text-violet-600 bg-violet-50" },
  ];

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === "live" && !isLive(c)) return false;
      if (filter === "tickets" && c.ticket_no == null) return false;
      if (filter === "voice" && c.channel !== "voice") return false;
      if (filter === "bot" && c.needs_agent) return false;
      if (!q) return true;
      return [nameOf(c), c.buyer_profile?.email, c.subject, c.ticket_no ? `#${c.ticket_no}` : ""].some((v) => v?.toLowerCase().includes(q));
    });
  }, [conversations, filter, query]);

  const exportCsv = () => {
    const agentName = (id: string | null) => agents.find((a) => a.user_id === id)?.name ?? "";
    const rows = [
      ["Ticket", "Customer", "Email", "Subject", "Channel", "Status", "Priority", "Agent", "Language", "Voice seconds", "Rating", "Created", "Last message"],
      ...visible.map((c) => [c.ticket_no ?? "", nameOf(c), c.buyer_profile?.email ?? "", c.subject ?? "", c.channel, c.status, c.priority, agentName(c.admin_id), c.language ?? "", c.voice_seconds, c.rating ?? "", c.created_at, c.last_message_at]),
    ];
    // Leading = + - @ are neutralised so a spreadsheet never runs customer text as a formula
    const cell = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
    const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `support-${filter}-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-lg font-semibold"><Headphones className="h-5 w-5 text-accent" /> Chat &amp; Voice Support</h1>
        <div className="flex items-center gap-2">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period" className={SELECT}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!visible.length}><Download className="mr-1.5 h-4 w-4" /> Export CSV</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ icon: Icon, label, value, trend, unit, tone }) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
            <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-lg", tone)}><Icon className="h-5 w-5" /></span>
            <span>
              <span className="block text-xs text-muted-foreground">{label}</span>
              <span className="block text-xl font-semibold leading-tight">{value}</span>
              <span title={`Compared with the previous ${days} days`} className={cn("flex items-center gap-0.5 text-[11px] font-medium", trend > 0 ? "text-emerald-600" : trend < 0 ? "text-red-600" : "text-muted-foreground")}>
                {trend > 0 ? <ArrowUp className="h-3 w-3" /> : trend < 0 ? <ArrowDown className="h-3 w-3" /> : null}{Math.abs(trend)}{unit}
              </span>
            </span>
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-background lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_270px]">
        {/* Queue */}
        <aside className={cn("flex min-h-0 flex-col border-r border-border", active && "hidden lg:flex")}>
          <div className="space-y-2 border-b border-border p-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search customer, ticket..." className="h-9 pl-8" />
            </div>
            <div className="flex gap-1">
              {FILTERS.map(([key, label]) => (
                <button key={key} type="button" onClick={() => setFilter(key)} className={cn("flex-1 rounded-md px-1 py-1 text-xs font-medium", filter === key ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted")}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {state === "loading" ? (
              <p className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading...</p>
            ) : state === "error" ? (
              <p className="p-6 text-center text-sm text-destructive">Could not load conversations. <button type="button" className="underline" onClick={() => void refresh()}>Retry</button></p>
            ) : visible.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Nothing here yet.</p>
            ) : (
              visible.map((c) => (
                <button key={c.id} type="button" onClick={() => setActiveId(c.id)} className={cn("flex w-full flex-col gap-1 border-b border-border px-3 py-2.5 text-left hover:bg-muted/50", c.id === activeId && "bg-muted")}>
                  <span className="flex items-center gap-2">
                    {!c.is_read && c.needs_agent && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                    <span className={cn("min-w-0 flex-1 truncate text-sm", !c.is_read && c.needs_agent ? "font-semibold" : "font-medium")}>{nameOf(c)}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{formatDistanceToNowStrict(new Date(c.last_message_at))}</span>
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{c.subject || "Support chat"}</span>
                  <span className="flex items-center gap-1.5 text-[11px]">
                    <span className={cn("rounded px-1.5 py-0.5 font-medium", STATUS[c.status]?.cls)}>{STATUS[c.status]?.label ?? c.status}</span>
                    {c.ticket_no != null && <span className="text-muted-foreground">#{c.ticket_no}</span>}
                    {c.channel === "voice" && <Mic className="h-3 w-3 text-emerald-600" aria-label="Voice" />}
                    {c.priority === "high" && <span className="font-medium text-destructive">High</span>}
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Conversation */}
        <section className={cn("flex min-h-0 flex-col", !active && "hidden lg:flex")}>
          {!active ? (
            <p className="m-auto p-6 text-center text-sm text-muted-foreground">Select a conversation to read it and reply.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
                <Button variant="ghost" size="icon" className="h-8 w-8 lg:hidden" onClick={() => setActiveId(null)} aria-label="Back"><ArrowLeft className="h-4 w-4" /></Button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{nameOf(active)}{active.ticket_no != null && <span className="ml-1.5 font-normal text-muted-foreground">Ticket #{active.ticket_no}</span>}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {active.channel === "voice" ? `Voice chat${active.voice_seconds ? ` · ${minutes(active.voice_seconds)}` : ""}` : "Chat"}
                    {langLabel(active.language) && ` · ${langLabel(active.language)}`}
                    {active.rating != null && ` · Rated ${active.rating >= 4 ? "helpful" : "not helpful"}`}
                  </p>
                </div>
                <select value={active.status} onChange={(e) => void patch({ status: e.target.value, needs_agent: e.target.value === "bot" ? active.needs_agent : true })} aria-label="Status" className={SELECT}>
                  {!active.needs_agent && <option value="bot">Bot</option>}
                  <option value="open">Open</option>
                  <option value="pending">Replied</option>
                  <option value="resolved">Resolved</option>
                </select>
                <select value={active.priority} onChange={(e) => void patch({ priority: e.target.value })} aria-label="Priority" className={SELECT}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
                <select value={active.admin_id ?? ""} onChange={(e) => void patch({ admin_id: e.target.value || null })} aria-label="Assigned agent" className={cn(SELECT, "max-w-[9rem]")}>
                  <option value="">Unassigned</option>
                  {agents.map((a) => <option key={a.user_id} value={a.user_id}>{a.name}</option>)}
                </select>
              </div>

              <div ref={listRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-muted/20 p-4">
                {messages.length === 0 && <p className="text-center text-sm text-muted-foreground">No messages yet.</p>}
                {messages.map((m) => {
                  const fromCustomer = !m.is_bot && m.sender_id === active.buyer_id;
                  return (
                    <div key={m.id} className={cn("flex flex-col", fromCustomer ? "items-start" : "items-end")}>
                      <span className="mb-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        {m.is_bot ? <><Bot className="h-3 w-3" /> Bot</> : fromCustomer ? "Customer" : "Agent"}
                        {m.is_voice && <Mic className="h-3 w-3 text-emerald-600" aria-label="Spoken" />}
                        · {format(new Date(m.created_at), "d MMM, h:mm a")}
                      </span>
                      <p className={cn("max-w-[80%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm", fromCustomer ? "bg-background ring-1 ring-border" : m.is_bot ? "bg-slate-200/70 text-slate-800" : "bg-accent text-accent-foreground")}>
                        {m.message}
                      </p>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={sendReply} className="flex gap-2 border-t border-border p-3">
                <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={active.needs_agent ? "Type a reply..." : "Reply to take over from the bot..."} maxLength={5000} />
                <Button type="submit" disabled={!text.trim() || sending}>{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button>
              </form>
            </>
          )}
        </section>

        {/* Customer */}
        <aside className="hidden min-h-0 overflow-y-auto border-l border-border p-4 xl:block">
          {!active ? (
            <p className="text-sm text-muted-foreground">Customer details appear here.</p>
          ) : (
            <div className="space-y-4 text-sm">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Customer Profile</h2>
                <p className="mt-2 font-semibold">{nameOf(active)}</p>
                {active.buyer_profile?.email && <p className="break-all text-muted-foreground">{active.buyer_profile.email}</p>}
                {active.buyer_profile?.phone && <p className="text-muted-foreground">{active.buyer_profile.phone}</p>}
                {active.buyer_profile?.country && <p className="text-muted-foreground">{active.buyer_profile.country}</p>}
                {langLabel(active.language) && <p className="text-muted-foreground">Language: {langLabel(active.language)}</p>}
              </div>
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Order History ({orders.length})</h2>
                {orders.length === 0 ? (
                  <p className="mt-2 text-muted-foreground">No orders yet.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-border">
                    {orders.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                        <span>
                          <span className="block font-medium">{o.order_number}</span>
                          <span className="block text-xs capitalize text-muted-foreground">{o.status} · {format(new Date(o.created_at), "d MMM yyyy")}</span>
                        </span>
                        <span className="font-medium">${Number(o.total_amount).toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Support History</h2>
                <p className="mt-2 text-muted-foreground">{conversations.filter((c) => c.buyer_id === active.buyer_id).length} conversations, {conversations.filter((c) => c.buyer_id === active.buyer_id && c.ticket_no != null).length} tickets</p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
