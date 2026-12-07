import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import { initWebVitals } from "./lib/webVitals";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    desivaeDeferredInstallPrompt?: BeforeInstallPromptEvent;
  }
}

// Global fallback: if any <img> fails to load, swap to placeholder to prevent broken icons
const PLACEHOLDER = "/placeholder.svg";
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    window.desivaeDeferredInstallPrompt = event as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event("desivae-beforeinstallprompt"));
  });

  window.addEventListener(
    "error",
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target && target.tagName === "IMG") {
        const img = target as HTMLImageElement;
        // Brand/logo images opt out of the placeholder swap and retry once instead,
        // so a transient network hiccup never leaves a permanent placeholder.
        if (img.dataset['keepSrc'] === "true") {
          if (img.dataset['retried'] !== "true") {
            img.dataset['retried'] = "true";
            const url = img.src.split("?")[0];
            img.src = `${url}?retry=${Date.now()}`;
          }
          return;
        }
        if (!img.src.endsWith(PLACEHOLDER)) {
          img.src = PLACEHOLDER;
        }
      }
    },
    true
  );
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Application root is unavailable");

createRoot(rootElement).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Kick off Core Web Vitals reporting after the app mounts (non-blocking).
if (typeof window !== "undefined") {
  if ("requestIdleCallback" in window) {
    (window as any).requestIdleCallback(() => initWebVitals());
  } else {
    setTimeout(initWebVitals, 0);
  }
}

// Register minimal service worker for PWA installability (production only).
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener("load", async () => {
      try {
        // Sanity-check SW file is reachable (catches 404/422/HTML fallbacks on custom domains)
        const head = await fetch("/sw.js", { method: "GET", cache: "no-store" });
        const ct = head.headers.get("content-type") || "";
        if (!head.ok || !/javascript|ecmascript/i.test(ct)) {
          console.warn("[PWA] /sw.js not served as JS", { status: head.status, contentType: ct });
          return;
        }
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        console.info("[PWA] SW registered", { scope: reg.scope });
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) {
          window.location.reload();
        }
      } catch (err) {
        console.warn("[PWA] SW registration failed", err);
      }
    });
  }
}

