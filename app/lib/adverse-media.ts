export type WebArticle = { title: string; url: string; publisher: string; date?: string };
export type AdverseMediaResult =
  | { status: "disabled" | "unavailable" }
  | { status: "complete"; articles: WebArticle[] };

export async function searchAdverseMedia(name: string, apiKey: string): Promise<WebArticle[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  const phrase = name.replace(/["\u0000-\u001f]/g, " ").trim();
  if (!phrase) return [];
  url.search = new URLSearchParams({
    q: `"${phrase}" (fraud OR "money laundering" OR "financial crime")`,
    count: "10",
    result_filter: "web",
    spellcheck: "false",
    text_decorations: "false",
  }).toString();

  const response = await fetch(url, {
    headers: { Accept: "application/json", "X-Subscription-Token": apiKey },
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Web search provider unavailable.");

  const payload = await response.json() as {
    web?: { results?: Array<{ title?: string; description?: string; url?: string; page_age?: string }> };
    type?: string;
  };
  if (payload?.type !== "search") throw new Error("Unexpected web search response.");

  // Providers can relax a quoted query and return broad topic pages. Only surface
  // candidates whose returned title or excerpt actually mentions the saved name.
  // This is relevance filtering, never identity verification or a clear result.
  const normalise=(text:string)=>text.replace(/<[^>]*>/g," ").replace(/&amp;/gi,"&")
    .normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const subject=normalise(phrase);
  if(!subject)return [];
  const mentionsSubject=(text:unknown)=>typeof text==="string"&&` ${normalise(text)} `.includes(` ${subject} `);
  const articles = new Map<string, WebArticle>();
  for (const result of payload.web?.results ?? []) {
    if (typeof result?.title !== "string" || !result.title.trim() || typeof result.url !== "string") continue;
    if (!mentionsSubject(result.title) && !mentionsSubject(result.description)) continue;
    let link: URL;
    try {
      link = new URL(result.url);
    } catch {
      continue;
    }
    if (!["https:", "http:"].includes(link.protocol) || link.username || link.password) continue;
    link.hash = "";
    const href = link.href;
    if (articles.has(href)) continue;

    articles.set(href, {
      title: result.title.trim(),
      url: href,
      publisher: link.hostname.replace(/^www\./, ""),
      date: typeof result.page_age === "string" && /^\d{4}-\d{2}-\d{2}/.test(result.page_age)
        ? result.page_age.slice(0, 10)
        : undefined,
    });
  }
  return [...articles.values()];
}
