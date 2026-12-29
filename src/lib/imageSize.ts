/** Shopify CDN photos are full size (up to 700 KB); ask for a copy of the given width. Other hosts are left alone. */
export const sizedImage = <T extends string | null | undefined>(url: T, width = 600): T | string =>
  url && url.startsWith("https://cdn.shopify.com/") && !/[?&]width=/.test(url) ? `${url}${url.includes("?") ? "&" : "?"}width=${width}` : url;
