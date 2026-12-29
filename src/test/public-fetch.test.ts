import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { publicRead } from "@/lib/publicFetch";

const REST = "https://api.test/rest/v1/";
const read = (url: string, headers: Record<string, string> = {}, method = "GET") => publicRead(REST, "anon", url, method, new Headers(headers));

describe("publicRead", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("shares one plain download between identical logged-out reads", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response("[1]"));
    vi.stubGlobal("fetch", fetch);
    const [a, b] = await Promise.all([read(`${REST}x?id=1`, { authorization: "Bearer anon", apikey: "anon" })!, read(`${REST}x?id=1`)!]);
    expect([await a.json(), await b.json()]).toEqual([[1], [1]]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![1]).toEqual({ headers: { Accept: "application/json" } });
    await read(`${REST}x?id=1`);
    expect(fetch).toHaveBeenCalledTimes(2); // never answers from an old copy
  });

  it("leaves logged-in reads, writes, counts and other services alone", () => {
    expect(read(`${REST}orders`, { authorization: "Bearer user-token" })).toBeNull();
    expect(read(`${REST}orders`, {}, "POST")).toBeNull();
    expect(read(`${REST}orders`, { prefer: "count=exact" })).toBeNull();
    expect(read("https://api.test/auth/v1/user")).toBeNull();
  });

  it("picks up a request index.html started, once, and asks again if that failed", async () => {
    const fetch = vi.fn(async () => new Response("[2]"));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("__early", { [`${REST}a?select=id,name`]: Promise.resolve(new Response("[1]")), [`${REST}b`]: Promise.reject(new Error("offline")) });
    expect(await (await read(`${REST}a?select=id%2Cname`)!).json()).toEqual([1]);
    expect(await (await read(`${REST}a?select=id%2Cname`)!).json()).toEqual([2]);
    expect(await (await read(`${REST}b`)!).json()).toEqual([2]);
  });

  it("index.html asks for the same category columns as the app", () => {
    const columns = /select\("(id,name,slug[^"]+)"\)/.exec(readFileSync("src/hooks/useMenuCategories.ts", "utf8"))![1];
    expect(readFileSync("index.html", "utf8")).toContain(`categories?select=${columns}&`);
  });
});
