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

const FEMALE = /female|woman|natural|neural|aria|jenny|sonia|libby|natasha|clara|swara|neerja|pallavi|shruti|tanishaa|aarohi|dhwani|sapna|sobhana|gul|uzma|samantha|karen|moira|tessa|lekha|veena|heera|kalpana|zira|susan|hazel|catherine|paulina|monica|amelie|denise|sylvie|salma|zariyah|google/i;
const MALE = /\bmale\b|\bman\b|david|mark|guy|ryan|william|madhur|prabhat|ravi|hemant|valluvar|mohan|bashkar|manohar|niranjan|gagan|midhun|salman|asad|daniel|rishi|george|james|alvaro|jorge|henri|hamed|naayf/i;

/** Best voice for a locale: same language, a woman's voice first, "natural" voices on top. */
export function pickVoice(locale: string): SpeechSynthesisVoice | null {
  if (!canSpeak) return null;
  const base = locale.split("-")[0]!.toLowerCase();
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base));
  const score = (v: SpeechSynthesisVoice) =>
    (MALE.test(v.name) && !/female/i.test(v.name) ? -10 : 0) +
    (FEMALE.test(v.name) ? 3 : 0) +
    (/natural|neural/i.test(v.name) ? 4 : 0) +
    (v.lang.toLowerCase().replace("_", "-") === locale.toLowerCase() ? 1 : 0);
  return voices.sort((a, b) => score(b) - score(a))[0] ?? null;
}

let speakRun = 0;

export function stopSpeaking() {
  speakRun++;
  if (canSpeak) window.speechSynthesis.cancel();
}

/** Reads `text` aloud; `onEnd` runs when it finishes (or straight away if the device cannot speak it). */
export function speak(text: string, locale: string, onEnd?: () => void) {
  if (!canSpeak || !text.trim()) { onEnd?.(); return; }
  stopSpeaking();
  window.speechSynthesis.resume(); // Chrome can be left paused, which silently queues everything
  const run = speakRun;
  const voice = pickVoice(locale);
  // Chrome cuts long utterances off, so speak sentence by sentence
  const parts = text.replace(/[•*_#]/g, " ").split(/(?<=[.!?।۔。])\s+|\n+/).map((p) => p.trim()).filter(Boolean);
  let left = parts.length;
  let finished = false;
  const finish = () => {
    if (finished || run !== speakRun) return;
    finished = true;
    window.clearTimeout(guard);
    onEnd?.();
  };
  const done = () => { if (--left <= 0) finish(); };
  // Some voices never report that they finished; never leave the call stuck on "Speaking..."
  const guard = window.setTimeout(() => { if (run === speakRun && !finished) { window.speechSynthesis.cancel(); finish(); } }, 3000 + text.length * 90);
  for (const part of parts) {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice?.lang ?? locale;
    if (voice) u.voice = voice;
    u.rate = 1;
    u.pitch = 1.05;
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
export const PAUSE_MS = 900;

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
