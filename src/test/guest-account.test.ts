import { beforeEach, expect, it, vi } from "vitest";
import { startGuestAccount } from "@/lib/guestAccount";

const signUp = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signUp } } }));
beforeEach(() => signUp.mockReset());

it("creates a guest-marked account with a random password", async () => {
  signUp.mockResolvedValue({ data: { session: {} }, error: null });
  expect(await startGuestAccount("a@example.com")).toEqual({ ok: true });
  const arg = signUp.mock.calls[0]![0];
  expect(arg.options.data.guest).toBe(true);
  expect(arg.password.length).toBeGreaterThan(30);
});

it("never opens an account that already exists", async () => {
  signUp.mockResolvedValue({ data: { session: null }, error: { message: "User already registered" } });
  expect(await startGuestAccount("a@example.com")).toMatchObject({ ok: false, exists: true });
});
