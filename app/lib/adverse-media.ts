export type WebArticle = { title: string; url: string; publisher: string; date?: string; matchedName?: string };
export type AdverseMediaResult =
  | { status: "disabled" | "unavailable" | "limited" }
  | { status: "complete"; articles: WebArticle[] };

// Articles usually name a company without its legal form ("Pilatus Bank", not "Pilatus Bank
// plc"). Requiring the suffix dropped most real mentions, so a business is also searched and
// matched without one. Up to two trailing forms are removed ("Example Holdings Co. Ltd").
const legalSuffix = /[\s,]+(?:ltd|limited|plc|p\.\s?l\.\s?c|llc|l\.l\.c|llp|lp|inc|incorporated|corp|corporation|co|company|ag|gmbh|sa|s\.a|spa|s\.p\.a|srl|s\.r\.l|sarl|sas|bv|b\.v|nv|n\.v|oy|ab|as|a\/s|pte|pty)\.?$/i;
export function withoutLegalSuffix(name: string): string | null {
  let base = name.trim();
  for (let i = 0; i < 2; i++) {
    const next = base.replace(legalSuffix, "").replace(/[\s,&]+$/, "").trim();
    if (next === base) break;
    base = next;
  }
  if (base === name.trim()) return null;
  // A one-word remainder ("Global" from "Global Ltd") would match unrelated articles, so at least two words must remain.
  return base.split(/\s+/).filter(Boolean).length >= 2 ? base : null;
}

export async function searchAdverseMedia(name: string, apiKey: string, subjectType: "person" | "business" = "person"): Promise<WebArticle[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  const phrase = name.replace(/["\u0000-\u001f]/g, " ").trim();
  if (!phrase) return [];
  const words=phrase.split(/\s+/);
  const shortName=subjectType==="person"?(words.length>2?`${words[0]} ${words[words.length-1]}`:null):withoutLegalSuffix(phrase);
  const names=shortName?[phrase,shortName]:[phrase];
  const nameQuery=names.length>1?`(${names.map(value=>`"${value}"`).join(" OR ")})`:`"${phrase}"`;
  url.search = new URLSearchParams({
    q: `${nameQuery} (fraud OR "money laundering" OR "financial crime" OR corruption OR sanctions OR investigation OR court)`,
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
  if (!response.ok) throw new Error(`Web search provider unavailable (HTTP ${response.status}).`);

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
  const matchedName=(text:unknown)=>typeof text==="string"?names.find(value=>` ${normalise(text)} `.includes(` ${normalise(value)} `)):undefined;
  const articles = new Map<string, WebArticle>();
  for (const result of payload.web?.results ?? []) {
    if (typeof result?.title !== "string" || !result.title.trim() || typeof result.url !== "string") continue;
    const mentioned=matchedName(result.title)||matchedName(result.description);
    if(!mentioned)continue;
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
      ...(mentioned!==phrase?{matchedName:mentioned}:{}),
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
