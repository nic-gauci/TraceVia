"use client";

import { useState } from "react";
import Link from "next/link";
import AppHeader from "../AppHeader";
import { sampleScreening } from "../lib/sample-screening";
import { describeScreeningCoverage } from "../lib/screening-coverage.js";
import "../result.css";

// A fixed time zone keeps the server render and the browser render identical.
const when = (value: string) => new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Malta" });

/** Mirrors the layout of a saved screening result, using fictional records. */
export default function SampleScreening(){
  const [incomplete,setIncomplete]=useState(false);
  const [exporting,setExporting]=useState(false);
  const [error,setError]=useState("");
  const sample=sampleScreening(incomplete);
  const {completed,total,noMatches,missingSources}=describeScreeningCoverage(sample.sources,incomplete);
  const match=sample.results[0];
  const state=incomplete?"incomplete":"potential";

  async function download(){
    setExporting(true);setError("");
    try{
      const {downloadScreeningReport}=await import("../lib/report");
      downloadScreeningReport(sample);
    }catch{
      setError("The sample could not be downloaded. Please try again.");
    }finally{setExporting(false)}
  }

  return <main className="reportPage samplePage">
    <AppHeader variant="legal"/>
    <div className="sampleBar">
      <p><b>Sample result</b> Fictional records. No screening was run and no credit is used.</p>
      <div className="sampleModes" role="group" aria-label="Sample scenarios">
        <button type="button" aria-pressed={!incomplete} onClick={()=>setIncomplete(false)}>Potential match</button>
        <button type="button" aria-pressed={incomplete} onClick={()=>setIncomplete(true)}>Incomplete check</button>
      </div>
    </div>

    <section className={`resultHero ${state}`}>
      <div className="resultHeroInner">
        <div className="resultIdentity">
          <div className="resultStateLine"><span className="resultEyebrow">SAMPLE SCREENING RESULT</span><span className="resultStateBadge"><i/>{incomplete?"Screening incomplete":"Potential match"}</span></div>
          <h1 id="main-content" tabIndex={-1}>{sample.subject_name}</h1>
          <div className="resultMeta"><span>{sample.case_reference}</span><span>Business or organisation</span><span>Checked {when(sample.checked_at)}</span></div>
        </div>
        <div className="resultActionArea">
          <div className="resultActions"><button type="button" className="export" disabled={exporting} onClick={download}>{exporting?"Preparing PDF…":"Download sample PDF"} <span aria-hidden="true">↓</span></button></div>
          {error&&<div className="reportActionError" role="alert">{error}</div>}
        </div>
        <div className="resultMetrics">
          <article><small>OFFICIAL SOURCES</small><strong>{completed}<span>/{total}</span></strong><p>{incomplete?"Coverage is incomplete":"All required sources checked"}</p></article>
          <article><small>POTENTIAL MATCHES</small><strong>{sample.results.length}</strong><p>{sample.results.length?"Manual comparison required":noMatches}</p></article>
          <article><small>NEXT STEP</small><strong className="wordMetric">{incomplete?"Retry":"Review"}</strong><p>{incomplete?"Complete every official source":"Compare identity details"}</p></article>
        </div>
      </div>
    </section>

    <section className="resultCanvas"><div className="resultContent">
      <section className={`decisionPanel ${state}`}>
        <div className="decisionIcon" aria-hidden="true">!</div>
        <div><h2>{incomplete?"Do not treat this result as clear":"Potential match — manual review required"}</h2><p>{incomplete?`${missingSources} Retry the screening before making a compliance decision.`:"A similar name was found. A reviewer compares identifiers and the linked legal evidence before deciding whether it is the same subject."}</p></div>
        <span className="decisionTag">{incomplete?"INCOMPLETE":"1 TO REVIEW"}</span>
      </section>

      <section className="resultSection sourceSection">
        <div className="resultSectionHead"><div><h2>What was checked</h2></div><p>Each source keeps its own status and checked time.</p></div>
        <div className="sourceReport">{sample.sources.map(source=>{const potential=source.status==="complete"&&source.count>0;return <article className={`${source.status}${potential?" potential":""}`} key={source.key}>
          <div className="sourceCardTop"><span className={`sourceBadge ${source.key.toLowerCase()}`}>{source.key}</span><span className="sourceStatus"><i/>{potential?"Potential match":source.status==="complete"?"Checked":"Unavailable"}</span></div>
          <h3>{source.name}</h3>
          <p>{source.status==="complete"?`${source.count} potential match${source.count===1?"":"es"}`:"Could not be checked"}</p>
          <dl><div><dt>Checked</dt><dd>{when(source.checkedAt)}</dd></div></dl>
        </article>})}</div>
      </section>

      <section className="resultSection findingsSection">
        {match?<>
          <div className="resultSectionHead"><div><span className="panelKicker">OFFICIAL-LIST FINDINGS</span><h2>1 potential match</h2></div><p>Verify the subject’s identity using the source evidence.</p></div>
          <div className="matches"><article className="match">
            <div className="matchTop"><span className={`sourceBadge ${match.sourceClass}`}>{match.source}</span><div><span className="matchNumber">POTENTIAL MATCH 01</span><h3>{match.name}</h3><p>{match.type}</p></div><div className="confidence"><strong>{match.confidence}%</strong><small>NAME SIMILARITY</small></div></div>
            <p className="matchDetail">{match.detail}</p>
            <div className="matchFooter"><span>In a real result, this links to the official publisher record.</span></div>
          </article></div>
        </>:<>
          <div className="resultSectionHead"><div><span className="panelKicker">OFFICIAL-LIST FINDINGS</span><h2>{noMatches}</h2></div><p>{missingSources}</p></div>
          <div className="emptyResult"><span className="emptyResultIcon" aria-hidden="true">!</span><div><h3>Screening needs another check</h3><p>Retry the screening to check the missing official sources. Incomplete checks are saved without using a credit.</p></div></div>
        </>}
      </section>

      <div className="resultNotice"><span aria-hidden="true">i</span><p><strong>Tracevia supports human review; it does not make a legal determination.</strong> Verify potential matches using official evidence and reliable identifiers before taking action.</p></div>

      <section className="sampleCta">
        <div><h2>Run a real screening</h2><p>Create a workspace to check names against EU, UN and Malta sources, record your review and keep the audit trail.</p></div>
        <div><Link className="headerCta" href="/register">Create your workspace</Link><Link href="/login?returnTo=/screening">Log in</Link></div>
      </section>
    </div></section>
  </main>;
}
