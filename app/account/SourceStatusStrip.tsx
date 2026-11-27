import type { useSourceHealth } from "../lib/use-source-health";

type Health=ReturnType<typeof useSourceHealth>;
type Props={sourceHealth:Health["sourceHealth"];healthLoading:boolean;loadSourceHealth:Health["refresh"]};

/** One line of official-source status that opens itself when a source is unavailable or overdue. */
export default function SourceStatusStrip({sourceHealth,healthLoading,loadSourceHealth}:Props){
  const healthTime=(value:string)=>new Date(value).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});
  const healthNames:Record<string,string>={euConsolidated:"EU consolidated list",euOfficialJournal:"EU Official Journal",unConsolidated:"UN consolidated list",maltaArb:"Malta ARB court orders"};
  const healthStates=Object.entries(healthNames).map(([key,label])=>{const source=sourceHealth?.sources?.[key];return {key,label,source,state:!sourceHealth?"checking":source?.healthy?(source.refreshAttention?"attention":"healthy"):"unavailable"}});
  const unavailableSources=healthStates.filter(item=>item.state==="unavailable").map(item=>item.label),overdueSources=healthStates.filter(item=>item.state==="attention").map(item=>item.label);
  const stripState=!sourceHealth?"checking":unavailableSources.length?"unavailable":overdueSources.length?"attention":"healthy";
  const stripText=stripState==="checking"?"Checking official sources…":stripState==="healthy"?`All ${healthStates.length} official sources are up to date`:stripState==="unavailable"?`Unavailable: ${unavailableSources.join(", ")}. Screenings may be incomplete.`:`Refresh overdue: ${overdueSources.join(", ")}`;
  return <details className={`sourceStrip ${stripState}`} id="source-health" open={stripState==="unavailable"||stripState==="attention"}>
    <summary><i aria-hidden="true"/><span className="sourceStripText">{stripText}</span>{sourceHealth?.time&&<span className="sourceStripTime">Checked {healthTime(sourceHealth.time)}</span>}<span className="sourceStripToggle" aria-hidden="true"><span className="sourceStripShow">Details</span><span className="sourceStripHide">Hide details</span></span></summary>
    <div className="sourceStripBody"><div className="sourceStripIntro"><p>A screening is never reported as complete when a required official source fails. Missed refresh checks are warnings, not false failures.</p><button className="healthRefresh" disabled={healthLoading} onClick={loadSourceHealth} title="Check current source status without downloading new data">{healthLoading?"Checking…":"Refresh status"}</button></div><div className="healthGrid">{healthStates.map(({key,label,source,state})=>{return <article key={key} className={state}><div><i/><span>{state==="checking"?"Checking":state==="healthy"?"Up to date":state==="attention"?"Refresh due":"Unavailable"}</span></div><h3>{label}</h3><p>{source?.message||(state==="checking"?"Checking source status…":state==="unavailable"?"The latest source check did not complete.":"Latest refresh confirmed.")}</p><dl><div><dt>Status checked</dt><dd>{source?.checkedAt||sourceHealth?.time?healthTime(source?.checkedAt||sourceHealth!.time):"—"}</dd></div><div><dt>Publisher updated</dt><dd>{source?.lastUpdated?healthTime(source.lastUpdated):"Not reported"}</dd></div>{source?.lastSuccessfulDownload&&<div><dt>Last downloaded</dt><dd>{healthTime(source.lastSuccessfulDownload)}</dd></div>}</dl></article>})}</div></div>
  </details>;
}
