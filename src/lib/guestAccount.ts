import { supabase } from "@/integrations/supabase/client";

/**
 * Signs a visitor up with only an e-mail (random password, user_metadata.guest = true) so ordering needs no login step.
 * "exists": the e-mail already has an account. Its owner must log in; knowing an address never opens an account.
 */
export async function startGuestAccount(email: string, fullName = ""): Promise<{ ok: true } | { ok: false; exists: boolean; message: string }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    // getRandomValues, not randomUUID: older iPhones (before iOS 15.4) do not have the latter
    password: `${Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => n.toString(36)).join("")}Aa1!`,
    options: { data: { guest: true, full_name: fullName } },
  });
  if (!error && data.session) return { ok: true };
  const exists = /already/i.test(error?.message ?? "");
  return { ok: false, exists, message: exists ? "This email already has an account. Please log in with your password." : error?.message || "We could not start guest checkout. Please log in or sign up." };
}
