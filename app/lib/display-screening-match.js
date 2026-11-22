// Display publisher formatting as text without changing the stored evidence.
/** @param {unknown} value */
export function publisherText(value) {
  return String(value??"").replace(/<br\s*\/?\s*>/gi,"; ").replace(/<[^>]*>/g,"").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#0?39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/\s+/g," ").trim();
}
/** @param {import("./screening").ScreeningMatch} match */
export function displayScreeningMatch(match) {
  return {...match,name:publisherText(match.name),type:publisherText(match.type),detail:publisherText(match.detail),meta:(match.meta||[]).map(publisherText),aliases:match.aliases?.map(publisherText),identificationNumbers:match.identificationNumbers?.map(publisherText),nationalities:match.nationalities?.map(publisherText),legalBasis:match.legalBasis?publisherText(match.legalBasis):undefined};
}
