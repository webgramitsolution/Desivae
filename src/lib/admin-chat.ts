import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type SupportProfile = Pick<Tables<"profiles">, "user_id" | "full_name" | "email" | "phone" | "country" | "company_name">;
export type SupportConversation = Tables<"chat_conversations"> & { buyer_profile: SupportProfile | null };

// buyer_id stores the auth user ID, not the profile record ID.
export async function loadAdminConversations(): Promise<SupportConversation[]> {
  const { data: conversations, error } = await supabase
    .from("chat_conversations")
    .select("*")
    .order("last_message_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  if (!conversations?.length) return [];

  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("user_id, full_name, email, phone, country, company_name")
    .in("user_id", [...new Set(conversations.map(c => c.buyer_id))]);
  if (profileError) throw profileError;

  const profilesByUser = new Map((profiles ?? []).map(p => [p.user_id, p]));
  return conversations.map(c => ({ ...c, buyer_profile: profilesByUser.get(c.buyer_id) ?? null }));
}

/** Admins who can be given a ticket. */
export async function loadSupportAgents(): Promise<{ user_id: string; name: string }[]> {
  const { data: roles, error } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (error) throw error;
  const ids = [...new Set((roles ?? []).map(r => r.user_id))];
  if (!ids.length) return [];
  const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, email").in("user_id", ids);
  const byUser = new Map((profiles ?? []).map(p => [p.user_id, p]));
  return ids.map(id => ({ user_id: id, name: byUser.get(id)?.full_name || byUser.get(id)?.email || "Admin" }));
}
