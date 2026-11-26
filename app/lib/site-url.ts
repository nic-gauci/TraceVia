/** Public origin used for metadata, canonical links, robots and the sitemap. */
export const defaultSiteUrl = "https://clearcheck-malta.nicgauci.chatgpt.site";

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Uses APP_URL when it is a valid HTTPS (or local) origin; never throws. */
export function siteUrl(configured: string | undefined = process.env.APP_URL): string {
  try {
    const url = new URL(configured || defaultSiteUrl);
    if (url.protocol === "https:" || localHosts.has(url.hostname)) return url.origin;
  } catch {
    // Invalid configuration falls back to the hosted origin.
  }
  return defaultSiteUrl;
}

/** Public, indexable pages. Signed-in and one-time flow pages are excluded. */
export const publicPages = ["/", "/sample", "/providers", "/security", "/privacy", "/terms", "/cookies", "/login", "/register"] as const;

export const privatePathPrefixes = ["/account", "/workspace", "/screening", "/api/", "/checkout/", "/join", "/reset-password", "/check-email"] as const;
