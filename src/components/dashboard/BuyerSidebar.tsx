import { useState, useEffect, useId } from "react";
import {
  FileText,
  ShoppingCart,
  LogOut,
  LayoutDashboard,
  MessageSquare,
  MapPin, Star, Settings, CircleHelp
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

/** Account sections: the desktop sidebar, and the swipeable tabs on phones (`short`). */
export const menuItems = [
  { icon: LayoutDashboard, label: "Dashboard", short: "Overview", tab: "overview" },
  { icon: ShoppingCart, label: "My Orders", short: "Orders", tab: "orders" },
  { icon: MapPin, label: "My Addresses", short: "Addresses", tab: "addresses" },
  { icon: Star, label: "My Reviews", short: "Reviews", tab: "reviews" },
  { icon: FileText, label: "My Invoices", short: "Invoices", tab: "invoices" },
  { icon: Settings, label: "Account Settings", short: "Settings", tab: "profile" },
  { icon: CircleHelp, label: "Support", short: "Help", tab: "support" },
  { icon: MessageSquare, label: "Support Chat", short: "Chat", tab: "chat" },
];

interface BuyerSidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function BuyerSidebar({ activeTab, onTabChange }: BuyerSidebarProps) {
  const { user, profile, signOut } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  // Unique per copy: phones mount this sidebar twice (hidden desktop + menu), and a reused channel name throws.
  const channelId = useId();

  useEffect(() => {
    if (!user) return;

    const fetchUnread = async () => {
      const { count } = await supabase
        .from("chat_conversations")
        .select("*", { count: 'exact', head: true })
        .eq("buyer_id", user.id)
        .eq("is_read", false);
      setUnreadCount(count || 0);
    };

    fetchUnread();

    const channel = supabase
      .channel(`buyer-sidebar-chat-${channelId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_conversations", filter: `buyer_id=eq.${user.id}` }, () => {
        fetchUnread();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const name = profile?.full_name || "My Account";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join("").toUpperCase();

  return (
    <aside aria-label="My account" className="flex h-full min-h-0 w-full flex-col border-r border-border bg-white shadow-sm text-foreground">
      {/* Navigation */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-4">
        <div>
          <div className="flex items-center gap-3 p-3 pb-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#26382f] font-semibold text-white">{initials}</span>
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-muted-foreground">{user?.email}</p></div>
          </div>
          <ul className="space-y-1">
            {menuItems.map((item) => {
              const isActive = "tab" in item && activeTab === item.tab;
              const baseClass = cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-left",
                isActive
                  ? "bg-[#e4e8df] font-semibold text-[#26382f] hover:bg-[#e4e8df] hover:text-[#26382f]"
                  : "text-foreground hover:bg-[#f7f5ef] hover:text-[#26382f]"
              );
              const inner = (
                <>
                  <div className="relative">
                    <item.icon className="h-5 w-5 flex-shrink-0" />
                    {item.tab === 'chat' && unreadCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#26382f] text-[10px] font-bold text-white">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-medium">{item.label}</span>
                </>
              );
              return (
                <li key={item.tab}>
                  <Button variant="ghost" aria-current={isActive ? "page" : undefined} onClick={() => onTabChange(item.tab)} className={cn(baseClass, "h-auto justify-start")}>
                    {inner}
                  </Button>
                </li>
              );
            })}
          </ul>

        </div>
      </div>

      {/* Logout */}
      <div className="shrink-0 border-t border-border p-4">
        <Button
          variant="ghost"
          onClick={signOut}
          className="w-full justify-start gap-3 text-[#26382f] hover:bg-[#f7f5ef] hover:text-[#26382f]"
        >
          <LogOut className="h-5 w-5 flex-shrink-0" />
          <span className="text-sm font-medium">Logout</span>
        </Button>
      </div>
    </aside>
  );
}
