import type { AdverseMediaResult } from "../lib/adverse-media";
import type { WebSearch } from "../lib/screening";

type Props = {
  adverseMedia: AdverseMediaResult | { status: "loading" };
  webSearches: WebSearch[];
  expanded: boolean;
  onToggle: () => void;
};

/** Automatic web results (when enabled) plus the manual search links for a screening. */
export default function AdverseMediaPanel({ adverseMedia, webSearches, expanded, onToggle }: Props) {
  return <section className="resultSection webSection"><div className={`webChecks ${expanded?"expanded":""}`}><button type="button" className="webToggle" aria-expanded={expanded} aria-controls="web-intelligence-panel" onClick={onToggle}><span><small className="panelKicker">HUMAN REVIEW</small><strong>Adverse media</strong><em>{adverseMedia.status==="complete"?(adverseMedia.articles.length?`${adverseMedia.articles.length} web result${adverseMedia.articles.length===1?"":"s"} to review`:"No name mentions in returned results"):"Focused web searches for adverse-media indicators"}</em></span><span className="resultDisclosureAction">{expanded?"Hide searches":"Review searches"}</span></button>{expanded&&<div className="webPanel" id="web-intelligence-panel">
          <div className="adverseMedia">
            <div role="status">
              {adverseMedia.status==="disabled"&&<p>Automatic web search is disabled. Use the manual searches below.</p>}
              {adverseMedia.status==="loading"&&<p>Searching for articles…</p>}
              {adverseMedia.status==="limited"&&<p>Automatic web search has reached its usage limit for now. Try again later, or use the manual searches below.</p>}
              {adverseMedia.status==="unavailable"&&<p>Web search unavailable. Use the manual searches below.</p>}
              {adverseMedia.status==="complete"&&!adverseMedia.articles.length&&<p>Automatic search completed. No returned titles or search excerpts mentioned the searched name or its supported variants. This does not confirm that adverse media is absent. Continue with the manual searches below.</p>}
            </div>
            {adverseMedia.status==="complete"&&adverseMedia.articles.length>0&&<>
              <h3>Possible name mentions</h3><p>These are fresh web results. They are not part of the saved official-source snapshot or PDF.</p>
              <p>Full names and, for people with middle names, first-and-last-name variants are searched. Open each original page and compare identifiers; a name mention is not a verified identity match.</p>
              <ul>{adverseMedia.articles.map(article=><li key={article.url}>
                <a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a>
                <small>{article.matchedName&&<>Possible shorter-name mention: {article.matchedName} · </>}{article.publisher}{article.date&&<> · Page date <time dateTime={article.date}>{article.date}</time></>}</small>
              </li>)}</ul>
            </>}
            <h3>Manual searches</h3>
          </div>
          <div className="webLinkGrid">{webSearches.map(w=><a href={w.href} target="_blank" rel="noopener noreferrer" key={w.term}><span>↗</span><div><strong>{w.label}</strong><small>{w.query}</small></div><b>Open external search</b></a>)}</div><p className="webNote">External results are dynamic, may concern another person with the same name and are not proof of wrongdoing. Retain relevant evidence separately.</p></div>}</div></section>;
}
