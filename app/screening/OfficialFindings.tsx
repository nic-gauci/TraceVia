import CopyMatchedName from "../CopyMatchedName";
import { displayScreeningMatch } from "../lib/display-screening-match.js";
import { matchedEvidenceHref } from "../lib/evidence-link";
import type { Result } from "./types";

type Props={results:Result[];screened:string;screeningId:string;incomplete:boolean;noMatches:string;missingSources:string};

/** Potential matches from the official lists (collapsed by default), or the empty and incomplete states. */
export default function OfficialFindings({results,screened,screeningId,incomplete,noMatches,missingSources}:Props){
  return <section className="resultSection findingsSection">
        {results.length>0?<details className="findingsDisclosure" key={screeningId}>
          <summary>
            <span><small className="panelKicker">OFFICIAL-LIST FINDINGS</small>
              <strong>{results.length} potential match{results.length===1?"":"es"}</strong>
              <span className="findingsHint">Verify the subject’s identity using the source evidence.</span>
            </span>
            <span className="resultDisclosureAction"><span className="findingsShow">Show matches</span><span className="findingsHide">Hide matches</span></span>
          </summary>
          <div className="matches">{results.map((raw,i)=>{const r=displayScreeningMatch(raw);const evidenceName=r.name.includes(";")?screened:r.name;const evidenceHref=matchedEvidenceHref({...r,name:evidenceName});return <article className="match" key={`${r.source}-${i}`}><div className="matchTop"><span className={`sourceBadge ${r.sourceClass}`}>{r.source}</span><div><span className="matchNumber">POTENTIAL MATCH {String(i+1).padStart(2,"0")}</span><h3>{r.name}</h3><p>{r.type}{r.matchReason?` · ${r.matchReason} name match`:""}</p></div><div className="confidence"><strong>{r.confidence}%</strong><small>NAME SIMILARITY</small></div></div><p className="matchDetail">{r.detail}</p>{r.confidence===0&&<p className="matchDetail">This publisher result has a recorded name score of 0%. Check whether the searched name appears among the subjects in the original document.</p>}{Boolean(r.aliases?.length||r.dateOfBirth||r.nationalities?.length||r.identificationNumbers?.length)&&<div className="identifierGrid">{Boolean(r.aliases?.length)&&<div><small>ALIASES</small><strong>{r.aliases?.join(", ")}</strong></div>}{r.dateOfBirth&&<div><small>DATE OF BIRTH</small><strong>{r.dateOfBirth}</strong></div>}{Boolean(r.nationalities?.length)&&<div><small>NATIONALITY</small><strong>{r.nationalities?.join(", ")}</strong></div>}{Boolean(r.identificationNumbers?.length)&&<div><small>IDENTIFICATION</small><strong>{r.identificationNumbers?.join(", ")}</strong></div>}</div>}<div className="chips">{r.meta.map((m,j)=><span key={`${m}-${j}`}>{m}</span>)}</div><div className="matchFooter"><span>{r.legalBasis||"Official publisher evidence"}</span>{evidenceHref&&<a href={evidenceHref} target="_blank" rel="noreferrer" title={`Find ${evidenceName} in the official evidence`}>Open source document <span>↗</span></a>}<CopyMatchedName name={evidenceName}/></div></article>})}</div>
        </details>:<>
          <div className="resultSectionHead"><div><span className="panelKicker">OFFICIAL-LIST FINDINGS</span><h2>{noMatches}</h2></div><p>{incomplete?missingSources||"Coverage is incomplete.":"Alternative spellings may still require review."}</p></div>
          <div className="emptyResult"><span className="emptyResultIcon">{incomplete?"!":"✓"}</span><div><h3>{incomplete?"Screening needs another check":"Continue with web review"}</h3><p>{incomplete?"Retry the screening to check the missing official sources.":"Continue with the web-intelligence review and consider alternative spellings where appropriate."}</p></div></div>
        </>}
      </section>;
}
