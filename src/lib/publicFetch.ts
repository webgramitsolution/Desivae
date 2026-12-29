type EarlyWindow = { __early?: Record<string, Promise<Response>> };

const sameUrl = (url: string) => decodeURIComponent(url);
const pending = new Map<string, Promise<Response>>();

/**
 * Fast path for reads of public store data (GET /rest/v1/...); null means "send it the normal way".
 * - A request index.html already started before the app loaded is picked up, once.
 * - A logged-out read goes out without custom headers. The API treats it the same, and the browser then skips
 *   its extra CORS check, which cost a second round trip for every query.
 * - Identical reads made at the same moment share one download.
 */
export function publicRead(restUrl: string, anonKey: string, url: string, method: string, headers: Headers, signal?: AbortSignal | null): Promise<Response> | null {
  if (method !== "GET" || !url.startsWith(restUrl) || headers.has("prefer") || headers.has("range")) return null;

  const early = (globalThis as EarlyWindow).__early;
  const started = early?.[sameUrl(url)];
  if (early && started) {
    delete early[sameUrl(url)];
    return started.then((r) => (r.ok ? r.clone() : fetch(url)), () => fetch(url));
  }

  const auth = headers.get("authorization");
  if (signal || (auth && auth !== `Bearer ${anonKey}`)) return null;
  const accept = headers.get("accept") ?? "application/json";
  const key = `${accept} ${url}`;
  let request = pending.get(key);
  if (!request) {
    request = fetch(url, { headers: { Accept: accept } }).finally(() => pending.delete(key));
    pending.set(key, request);
  }
  return request.then((r) => r.clone());
}
