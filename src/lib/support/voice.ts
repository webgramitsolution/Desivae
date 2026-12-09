// Speech in and out for the support widget, using what the browser provides (no service, no keys).
// To move to a voice engine on the VPS later, replace `speak` and `stopSpeaking` only.

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

const SR: (new () => Recognition) | undefined =
  typeof window === "undefined"
    ? undefined
    : ((window as unknown as Record<string, unknown>)["SpeechRecognition"] ??
        (window as unknown as Record<string, unknown>)["webkitSpeechRecognition"]) as (new () => Recognition) | undefined;

export const canListen = !!SR;
export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

// Voices load late in Chrome; asking once early makes them ready by the first reply
if (canSpeak) window.speechSynthesis.getVoices();

const FEMALE = /female|woman|aria|jenny|sonia|libby|natasha|clara|swara|neerja|pallavi|shruti|tanishaa|aarohi|dhwani|sapna|sobhana|gul|uzma|samantha|karen|moira|tessa|lekha|veena|heera|kalpana|zira|susan|hazel|catherine|paulina|monica|amelie|denise|sylvie|salma|zariyah|ava|emma|michelle|ana\b|elvira|dalia/i;
const MALE = /\bmale\b|\bman\b|david|mark|guy|ryan|william|madhur|prabhat|ravi|hemant|valluvar|mohan|bashkar|manohar|niranjan|gagan|midhun|salman|asad|daniel|rishi|george|james|alvaro|jorge|henri|hamed|naayf|andrew|brian|christopher|eric|roger|steffan/i;

// Online voices (Chrome's "Google ..." voices) do not play on some computers. Once one fails to start,
// only voices installed on the device are used for the rest of the visit.
let onlineVoicesFail = false;

/**
 * Best voice for a locale: same language, a woman's voice, natural-sounding voices (Edge "Online (Natural)",
 * Safari "Premium/Enhanced") first, then voices installed on the device, which start without a network.
 */
export function pickVoice(locale: string): SpeechSynthesisVoice | null {
  if (!canSpeak) return null;
  const base = locale.split("-")[0]!.toLowerCase();
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base));
  const usable = onlineVoicesFail && voices.some((v) => v.localService) ? voices.filter((v) => v.localService) : voices;
  const score = (v: SpeechSynthesisVoice) =>
    (MALE.test(v.name) && !/female/i.test(v.name) ? -10 : 0) +
    (FEMALE.test(v.name) ? 3 : 0) +
    (/natural|neural|premium|enhanced/i.test(v.name) ? 6 : 0) +
    (v.localService ? 4 : 0) +
    (v.lang.toLowerCase().replace("_", "-") === locale.toLowerCase() ? 1 : 0);
  return usable.sort((a, b) => score(b) - score(a))[0] ?? null;
}

let speakRun = 0;

export function stopSpeaking() {
  speakRun++;
  if (canSpeak) window.speechSynthesis.cancel();
}

/** How long a voice may take to start before another one is tried. */
export const START_MS = 2000;

/**
 * Reads `text` aloud; `onEnd` runs when it finishes. `onFail` runs (before `onEnd`) when no voice on
 * this device could say it, so the page can show the reply instead.
 */
export function speak(text: string, locale: string, onEnd?: () => void, onFail?: () => void) {
  if (!canSpeak || !text.trim()) { onEnd?.(); return; }
  stopSpeaking();
  window.speechSynthesis.resume(); // Chrome can be left paused, which silently queues everything
  const run = speakRun;
  const voice = pickVoice(locale);
  if (!voice) { onFail?.(); onEnd?.(); return; }
  // Chrome cuts long utterances off, so speak sentence by sentence
  const parts = text.replace(/[•*_#]/g, " ").split(/(?<=[.!?।۔。])\s+|\n+/).map((p) => p.trim()).filter(Boolean);
  let left = parts.length;
  let started = false;
  let finished = false;
  const finish = (failed = false) => {
    if (finished || run !== speakRun) return;
    finished = true;
    window.clearTimeout(guard);
    window.clearTimeout(startGuard);
    if (failed) onFail?.();
    onEnd?.();
  };
  const done = () => { if (--left <= 0) finish(); };
  // Some voices never report that they finished; never leave the call stuck on "Speaking..."
  const guard = window.setTimeout(() => { if (run === speakRun && !finished) { window.speechSynthesis.cancel(); finish(); } }, 4000 + text.length * 90);
  // An online voice that does not start is dropped for this visit and the reply is said with an installed one
  const startGuard = window.setTimeout(() => {
    if (run !== speakRun || started || finished) return;
    if (!voice.localService && !onlineVoicesFail) {
      onlineVoicesFail = true;
      const next = pickVoice(locale);
      if (next && next.localService) { speak(text, locale, onEnd, onFail); return; }
    }
    window.speechSynthesis.cancel();
    finish(true);
  }, START_MS);
  for (const part of parts) {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice.lang;
    u.voice = voice;
    u.rate = 1;
    u.pitch = 1.05;
    u.onstart = () => { started = true; };
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  }
}

export interface ListenHandlers {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  /** `error` is the browser's code, e.g. "not-allowed", "no-speech", "language-not-supported". */
  onError?: (error: string) => void;
  onEnd?: () => void;
}

/** Pause after the customer stops talking before the phrase counts as finished. */
export const PAUSE_MS = 750;

/**
 * Listens for one phrase. Returns a function that stops listening.
 * The phrase ends as soon as the browser marks it final or the customer pauses: phone browsers often
 * never mark it final, so waiting for that (or for the recogniser to stop) left the call on "Listening...".
 */
export function listen(locale: string, h: ListenHandlers): () => void {
  if (!SR) { h.onError?.("unsupported"); h.onEnd?.(); return () => {}; }
  const rec = new SR();
  rec.lang = locale;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = "";
  let interimText = "";
  let over = false;
  let timer = 0;
  const stop = () => {
    over = true;
    window.clearTimeout(timer);
    rec.onend = null; rec.onresult = null; rec.onerror = null;
    try { rec.abort(); } catch { /* already stopped */ }
  };
  const finish = () => {
    if (over) return;
    stop();
    const text = `${finalText} ${interimText}`.trim();
    if (text) h.onFinal(text);
    h.onEnd?.();
  };
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i]!;
      if (r.isFinal) finalText += r[0]!.transcript;
      else interim += r[0]!.transcript;
    }
    interimText = interim;
    const heard = `${finalText} ${interim}`.trim();
    if (heard) h.onInterim?.(heard);
    window.clearTimeout(timer);
    timer = window.setTimeout(finish, interim ? PAUSE_MS : 150);
  };
  rec.onerror = (e) => h.onError?.(e.error);
  rec.onend = finish;
  try { rec.start(); } catch { h.onError?.("busy"); h.onEnd?.(); }
  return () => { if (!over) stop(); };
}
