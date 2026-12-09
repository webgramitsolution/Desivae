import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// A stand-in for the browser recogniser that lets the test feed it results
type Result = { transcript: string; isFinal: boolean };
class FakeRecognition {
  static last: FakeRecognition;
  lang = ""; interimResults = false; continuous = false; maxAlternatives = 1; aborted = false;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() { FakeRecognition.last = this; }
  start() {}
  abort() { this.aborted = true; }
  emit(results: Result[]) {
    const list = results.map((r) => Object.assign([{ transcript: r.transcript }], { isFinal: r.isFinal }));
    this.onresult?.({ resultIndex: 0, results: list });
  }
}

let voice: typeof import("@/lib/support/voice");
beforeAll(async () => {
  vi.stubGlobal("window", {
    webkitSpeechRecognition: FakeRecognition,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: number) => clearTimeout(id),
  });
  voice = await import("@/lib/support/voice");
});
afterEach(() => vi.useRealTimers());

describe("listen", () => {
  it("answers after a short pause even when the browser never marks the phrase final", () => {
    vi.useFakeTimers();
    const onFinal = vi.fn(), onEnd = vi.fn();
    voice.listen("hi-IN", { onFinal, onEnd });
    FakeRecognition.last.emit([{ transcript: "Mujhe chyawanprash chahie", isFinal: false }]);
    expect(onFinal).not.toHaveBeenCalled();
    vi.advanceTimersByTime(voice.PAUSE_MS);
    expect(onFinal).toHaveBeenCalledWith("Mujhe chyawanprash chahie");
    expect(onEnd).toHaveBeenCalledOnce();
    expect(FakeRecognition.last.aborted).toBe(true);
    FakeRecognition.last.onend?.(); // a late end from the browser must not answer twice
    expect(onFinal).toHaveBeenCalledOnce();
  });

  it("answers straight away on a final phrase", () => {
    vi.useFakeTimers();
    const onFinal = vi.fn();
    voice.listen("en-US", { onFinal });
    FakeRecognition.last.emit([{ transcript: "track my order", isFinal: true }]);
    vi.advanceTimersByTime(200);
    expect(onFinal).toHaveBeenCalledWith("track my order");
  });

  it("keeps what was heard if the recogniser stops first", () => {
    const onFinal = vi.fn();
    voice.listen("en-US", { onFinal });
    FakeRecognition.last.emit([{ transcript: "return policy", isFinal: false }]);
    FakeRecognition.last.onend?.();
    expect(onFinal).toHaveBeenCalledWith("return policy");
  });
});

describe("detectLang", () => {
  it("answers Roman-letter Hindi in Hinglish and switches back for an English sentence", async () => {
    const { detectLang } = await import("@/lib/support/i18n");
    expect(detectLang("Mujhe chyawanprash chahie", "en")).toBe("hinglish");
    expect(detectLang("chyawanprash", "hinglish")).toBe("hinglish");
    expect(detectLang("I am looking for a product", "hinglish")).toBe("en");
    expect(detectLang("मुझे च्यवनप्राश चाहिए", "en")).toBe("hi");
  });
});
