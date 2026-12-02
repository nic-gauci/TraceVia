"use client";
import { activeWorkspaceMembership } from "../lib/workspace-membership";

import { FormEvent, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { hasUnsavedReview, savedReviewDraft } from "../lib/review-draft.js";
import { describeScreeningCoverage } from "../lib/screening-coverage.js";
import WorkspaceShell from "../WorkspaceShell";
import { getSupabaseBrowserClient } from "../lib/supabase";
import { downloadScreeningReport } from "../lib/report";
import { useSourceHealth } from "../lib/use-source-health";
import type { SavedScreening } from "../lib/screening";
import { relatedPartyFromSearch, type Client } from "../lib/clients";
import type { AdverseMediaResult } from "../lib/adverse-media";
import AdverseMediaPanel from "./AdverseMediaPanel";
import OfficialFindings from "./OfficialFindings";
import ResultReview from "./ResultReview";
import ScreeningForm from "./ScreeningForm";
import SourceCoverage from "./SourceCoverage";
import { reviewValidationMessage, type ReviewDisposition, type Result, type SourceStatus, type WebSearch } from "./types";
import "../result.css";

const sourceHealthNames:Record<string,string>={
  euConsolidated:"EU consolidated list",
  euOfficialJournal:"EU Official Journal",
  unConsolidated:"UN consolidated list",
  maltaArb:"Malta court orders",
};


export default function ScreeningPage(){
  const [subjectType,setSubjectType]=useState<"person"|"business">("person");
  const [screenedType,setScreenedType]=useState<"person"|"business">("person");
  const [query,setQuery]=useState("");
  const [customerReference,setCustomerReference]=useState("");
  const [screeningPurpose,setScreeningPurpose]=useState("");
  const [dateOfBirth,setDateOfBirth]=useState("");
  const [nationality,setNationality]=useState("");
  const [identificationNumber,setIdentificationNumber]=useState("");
  const [country,setCountry]=useState("");
  const [screened,setScreened]=useState("");
  const [results,setResults]=useState<Result[]>([]);
  const [sources,setSources]=useState<SourceStatus[]>([]);
  const [webSearches,setWebSearches]=useState<WebSearch[]>([]);
  const [webExpanded,setWebExpanded]=useState(false);
  const [adverseMedia,setAdverseMedia]=useState<AdverseMediaResult | {status:"loading"}>({status:"disabled"});
  const [loading,setLoading]=useState(false);
  const [openingSaved,setOpeningSaved]=useState(false);
  const [searched,setSearched]=useState(false);
  const [error,setError]=useState("");
  const [caseRef,setCaseRef]=useState("");
  const [checkedAt,setCheckedAt]=useState("");
  const [screeningId,setScreeningId]=useState("");
  const [currentRecord,setCurrentRecord]=useState<SavedScreening|null>(null);
  const [reportError,setReportError]=useState("");
  const [reportLoading,setReportLoading]=useState(false);
  const [role,setRole]=useState<string|null>(null);
  const [user,setUser]=useState<User|null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [credits,setCredits]=useState<number|null>(null);
  const {sourceHealth:health}=useSourceHealth();
  const sourceHealth=!health?"checking":health.status==="ok"?"available":health.status==="attention"?"attention":"degraded";
  const unavailableSources=Object.entries(health?.sources||{}).filter(([,source])=>!source.healthy).map(([key])=>sourceHealthNames[key]||key);
  const [canReview,setCanReview]=useState(false);
  const [reviewOpen,setReviewOpen]=useState(false);
  const [reviewStatus,setReviewStatus]=useState<ReviewDisposition>("under_review");
  const [reviewNotes,setReviewNotes]=useState("");
  const [reviewIdentifiers,setReviewIdentifiers]=useState("");
  const [reviewDueAt,setReviewDueAt]=useState("");
  const [reviewBusy,setReviewBusy]=useState(false);
  const [reviewNotice,setReviewNotice]=useState("");
  const [linkedClient,setLinkedClient]=useState<Client|null>(null);
  const [clientLinkNotice,setClientLinkNotice]=useState("");
  const [relatedParty,setRelatedParty]=useState<{role:string;itemId:string}|null>(null);

  function openSaved(record:SavedScreening){
    const draft=savedReviewDraft(record);
    setSubjectType(record.subject_type);setReviewStatus(draft.status as ReviewDisposition);setReviewNotes(draft.notes);setReviewIdentifiers(draft.identifiers);setReviewDueAt(draft.dueDate);setReviewNotice("");setReviewOpen(false);
    setAdverseMedia({status:"loading"});
    setScreeningId(record.id);setCurrentRecord(record);setReportError("");setScreened(record.subject_name);setQuery(record.subject_name);setScreenedType(record.subject_type);setResults(record.results||[]);setSources(record.sources||[]);setWebSearches(record.web_searches||[]);setWebExpanded(false);setCheckedAt(record.checked_at);setCaseRef(record.case_reference);setCustomerReference(record.customer_reference||"");setScreeningPurpose(record.screening_purpose||"");setSearched(true);
  }

  useEffect(()=>{
    const supabase=getSupabaseBrowserClient();
    let active=true;
    supabase.auth.getUser().then(async({data})=>{
      if(!active)return;
      if(!data.user){
        window.location.replace(`/login?returnTo=${encodeURIComponent(window.location.pathname+window.location.search)}`);
        return;
      }
      setUser(data.user);setAuthReady(true);
      if(data.user){const {data:membership}=await activeWorkspaceMembership(supabase,data.user.id);if(active&&membership){setRole(membership.role);setCanReview(["owner","admin","reviewer"].includes(membership.role));const {data:ledger}=await supabase.from("credit_ledger").select("amount").eq("organisation_id",membership.organisation_id);setCredits((ledger||[]).reduce((sum,row)=>sum+Number(row.amount),0))}}
      const requested=new URLSearchParams(window.location.search).get("screening");
      const requestedClient=new URLSearchParams(window.location.search).get("client");
      if(data.user&&requestedClient&&!requested){
        try{
          const {data:{session}}=await supabase.auth.getSession();
          const response=await fetch(`/api/clients?client=${encodeURIComponent(requestedClient)}`,{headers:{Authorization:`Bearer ${session?.access_token||""}`}});
          const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Client could not be loaded.");
          if(!active)return;const client=payload.client as Client;setLinkedClient(client);
          // A client's owner, director or connected business, opened from the client file: prefill the party, not the client.
          const party=relatedPartyFromSearch(new URLSearchParams(window.location.search));
          if(party){setQuery(party.name);setSubjectType(party.subjectType);setCustomerReference(client.reference);setScreeningPurpose(`${party.role} of ${client.name}`.slice(0,500));setRelatedParty({role:party.role,itemId:party.itemId})}
          else{setQuery(client.name);setSubjectType(client.subject_type);setCustomerReference(client.reference);setScreeningPurpose(client.details.purpose||"");setDateOfBirth(client.details.date_of_birth||"");setNationality(client.details.nationality||"");setCountry(client.country);setIdentificationNumber(client.details.registration_number||"")}
        }catch(caught){if(active)setError(caught instanceof Error?caught.message:"Client could not be loaded.")}
      }
      if(data.user&&requested){
        setLoading(true);setOpeningSaved(true);
        const {data:record,error:recordError}=await supabase.from("screenings").select("*").eq("id",requested).maybeSingle();
        if(!active)return;
        if(recordError||!record)setError("That saved screening could not be opened.");
        else openSaved(record as SavedScreening);
        setLoading(false);setOpeningSaved(false);
      }
    }).catch(()=>{if(active){setError("Your account could not be loaded. Check your connection and refresh the page.");setLoading(false);setOpeningSaved(false)}});
    return()=>{active=false};
  },[]);

  // Every handler that sets a new screeningId also sets adverse media to
  // loading in the same update, so the effect only fetches.
  useEffect(()=>{
    if(!screeningId)return;
    const controller=new AbortController();

    async function loadAdverseMedia(){
      try{
        const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
        if(controller.signal.aborted)return;
        if(!session){setAdverseMedia({status:"unavailable"});return;}
        const response=await fetch("/api/screen/adverse-media",{
          method:"POST",
          headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},
          body:JSON.stringify({screeningId}),
          signal:controller.signal,
        });
        const result:AdverseMediaResult=response.ok||response.status===429?await response.json():{status:"unavailable"};
        if(!controller.signal.aborted)setAdverseMedia(result);
      }catch{
        if(!controller.signal.aborted)setAdverseMedia({status:"unavailable"});
      }
    }

    void loadAdverseMedia();
    return()=>controller.abort();
  },[screeningId]);

  async function screen(e:FormEvent){
    e.preventDefault();
    const clean=query.trim();
    if(!clean)return;
    if(!user){window.location.assign("/login?returnTo=/screening");return}
    if(!canReview){setError("Your workspace access is read only. Ask an owner or admin for a reviewer role to run screenings.");return}
    setLoading(true);setError("");
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session?.access_token){window.location.assign("/login?returnTo=/screening");return}
      const identifiers=subjectType==="person"?{dateOfBirth,nationality,identificationNumber}:{country,registrationNumber:identificationNumber};
      const response=await fetch("/api/screen",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({query:clean,subjectType,customerReference,screeningPurpose,identifiers})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Screening could not be completed.");
      const stamp=data.checkedAt||new Date().toISOString();
      const nextResults=(data.matches||[]) as Result[],nextSources=(data.sources||[]) as SourceStatus[],nextWebSearches=(data.webSearches||[]) as WebSearch[];
      const record:SavedScreening={id:data.screeningId,case_reference:data.caseReference,subject_name:clean,subject_type:subjectType,status:"completed",risk_state:data.complete?"review":"incomplete",credits_charged:data.creditsCharged,match_count:nextResults.length,source_count:nextSources.length,results:nextResults,sources:nextSources,web_searches:nextWebSearches,checked_at:stamp,completed_at:stamp,created_at:stamp,customer_reference:customerReference||null,screening_purpose:screeningPurpose||null,input_identifiers:identifiers};
      setClientLinkNotice("");setReviewNotes("");setReviewIdentifiers("");setReviewStatus("under_review");setReviewDueAt("");setReviewNotice("");
      if(linkedClient){
        try{
          const linked=await fetch("/api/clients",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({action:"link",clientId:linkedClient.id,version:linkedClient.version,data:{screening_id:data.screeningId,...(relatedParty?{party_item_id:relatedParty.itemId}:{})}})});
          if(!linked.ok)throw new Error("Link failed");setClientLinkNotice(relatedParty?`Screening saved and added to the client file (${relatedParty.role}).`:"Screening saved and linked to the client file.");
        }catch{setClientLinkNotice("Screening saved successfully, but could not be linked. Open the client file and attach it from Screening history.")}
      }
      setScreeningId(data.screeningId);setCurrentRecord(record);setReportError("");setScreened(clean);setScreenedType(subjectType);setResults(nextResults);setSources(nextSources);setWebSearches(nextWebSearches);setWebExpanded(false);setCheckedAt(stamp);setCaseRef(data.caseReference);setSearched(true);
      setAdverseMedia({status:"loading"});
      setCredits(value=>value===null?value:Math.max(0,value-data.creditsCharged));
      window.history.replaceState({},"",`/screening?screening=${encodeURIComponent(data.screeningId)}`);
      window.scrollTo({top:0,behavior:"smooth"});
    }catch(err){setError(err instanceof Error?err.message:"Screening could not be completed.")}
    finally{setLoading(false)}
  }

  function startAnotherScreening(discardConfirmed=false){
    if(reviewBusy||reportLoading)return;
    if(reviewDirty&&!discardConfirmed&&!window.confirm("Discard the unsaved review changes and start another screening?"))return;
    setSearched(false);
    setScreeningId("");
    setAdverseMedia({status:"disabled"});
    setSubjectType("person");
    setQuery("");
    setCustomerReference("");
    setScreeningPurpose("");
    setDateOfBirth("");
    setNationality("");
    setIdentificationNumber("");
    setCountry("");
    setError("");
    setReportError("");
    setReviewOpen(false);
    setCurrentRecord(null);
    setReviewStatus("under_review");setReviewNotes("");setReviewIdentifiers("");setReviewDueAt("");setReviewNotice("");
    setLinkedClient(null);setRelatedParty(null);
    setClientLinkNotice("");
    window.history.replaceState({},"","/screening");
    window.scrollTo({top:0,behavior:"smooth"});
  }

  const reviewDirty=hasUnsavedReview(currentRecord,{status:reviewStatus,notes:reviewNotes,identifiers:reviewIdentifiers,dueDate:reviewDueAt});
  useEffect(()=>{
    if(!reviewDirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return()=>window.removeEventListener("beforeunload",warn);
  },[reviewDirty]);

  function retryScreening(){
    if(!currentRecord||reviewBusy||reportLoading)return;
    if(reviewDirty&&!window.confirm("Discard the unsaved review changes and prepare a new screening?"))return;
    const record=currentRecord,identifiers=record.input_identifiers||{};
    startAnotherScreening(true);
    setSubjectType(record.subject_type);setQuery(record.subject_name);
    setCustomerReference(record.customer_reference||"");setScreeningPurpose(record.screening_purpose||"");
    setDateOfBirth(identifiers.dateOfBirth||"");setNationality(identifiers.nationality||"");setCountry(identifiers.country||"");
    setIdentificationNumber(record.subject_type==="person"?identifiers.identificationNumber||"":identifiers.registrationNumber||"");
  }

  const {incomplete,completed,total:officialSourceTotal,noMatches,missingSources}=describeScreeningCoverage(sources,currentRecord?.risk_state==="incomplete");
  const resultState=incomplete?"incomplete":results.length?"potential":"review";
  const resultTitle=incomplete?"Screening incomplete":results.length?"Potential match":"No official-list matches";

  async function exportReport(){
    if(reviewDirty||reviewBusy){setReportError("Save your review changes before downloading the updated report.");setReviewOpen(true);return}
    if(!screeningId||!currentRecord){setReportError("This screening is not ready to download yet.");return}
    setReportLoading(true);setReportError("");
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session?.access_token)throw new Error("Your session has expired. Log in again before downloading the report.");
      const response=await fetch("/api/reports",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session?.access_token||""}`},body:JSON.stringify({screeningId})});
      const payload=await response.json().catch(()=>({error:"The report service returned an invalid response."}));
      if(!response.ok)throw new Error(payload.error||"The report audit event could not be saved. Please try again.");
      downloadScreeningReport(currentRecord);
    }catch(caught){setReportError(caught instanceof Error?caught.message:"The report could not be downloaded. Please try again.")}
    finally{setReportLoading(false)}
  }

  async function saveResultReview(){
    if(!currentRecord||reviewBusy||reportLoading)return;
    const validationMessage=reviewValidationMessage(reviewNotes,reviewIdentifiers);
    if(validationMessage!=="Ready to save to the audit trail."){setReviewNotice(validationMessage);return}
    setReviewBusy(true);setReviewNotice("");
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session?.access_token)throw new Error("Your session has expired. Log in again before saving the review.");
      const response=await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({screeningId:currentRecord.id,reviewStatus,reviewNotes,reviewIdentifiers,reviewDueAt:reviewDueAt?new Date(`${reviewDueAt}T17:00:00`).toISOString():null})});
      const payload=await response.json().catch(()=>({error:"The review service returned an invalid response."}));
      if(!response.ok)throw new Error(payload.error||"The review decision could not be saved.");
      if(!payload.review)throw new Error("The saved review could not be confirmed. Please reload this screening before trying again.");
      setCurrentRecord(record=>record?{...record,...payload.review}:record);setReviewNotice("Review decision saved to the audit trail.");setReviewOpen(false);
    }catch(caught){setReviewNotice(caught instanceof Error?caught.message:"The review decision could not be saved.")}
    finally{setReviewBusy(false)}
  }

  if(!authReady||!user)return <main className="accountPage"><div className="accountLoading" role="status">Opening screening…</div></main>;

  if(!searched)return <WorkspaceShell section="screening" role={role}>
    <main className="screeningWorkArea">
      <header className="softwarePageTitle"><h1 id="main-content" tabIndex={-1}>New screening</h1><p>Check a person or business against EU and UN sanctions lists and Malta court orders.</p></header>
    {sourceHealth==="degraded"&&<p className="searchError" role="status">
      {unavailableSources.length?`Unavailable: ${unavailableSources.join(", ")}. A screening may be incomplete.`:"Source status could not be verified. Check coverage before relying on the result."}
    </p>}
    <ScreeningForm {...{subjectType,setSubjectType,query,setQuery,customerReference,setCustomerReference,screeningPurpose,setScreeningPurpose,dateOfBirth,setDateOfBirth,nationality,setNationality,identificationNumber,setIdentificationNumber,country,setCountry,linkedClient,relatedParty,loading,openingSaved,authReady,user,canReview,credits,error,sourceHealth,screen}}/>
    </main>
  </WorkspaceShell>;

  return <WorkspaceShell section="screening" role={role}><main className="reportPage">
    <section className={`resultHero ${resultState}`}>
      <div className="resultHeroInner">
        <div className="resultIdentity"><div className="resultStateLine"><span className="resultEyebrow">SCREENING RESULT</span><span className="resultStateBadge"><i/>{resultTitle}</span></div><h1 id="main-content" tabIndex={-1}>{screened}</h1><div className="resultMeta"><span>{caseRef}</span><span>{screenedType==="person"?"Person":"Business or organisation"}</span><span>Checked {new Date(checkedAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</span></div></div>
        <div className="resultActionArea"><div className="resultActions"><button className="anotherScreening" disabled={!canReview||reviewBusy||reportLoading} onClick={()=>startAnotherScreening()}>Run another screening</button><button className="export" disabled={reportLoading||reviewBusy||reviewDirty} onClick={exportReport}>{reportLoading?"Preparing PDF…":"Download PDF"} <span>↓</span></button></div>{reviewDirty&&<p className="reportDraftNotice" role="status">Unsaved review changes. <button type="button" onClick={()=>{setReviewOpen(true);document.getElementById("screening-review-editor")?.scrollIntoView({behavior:"smooth",block:"center"})}}>Save review before downloading</button></p>}{reportError&&<div className="reportActionError" role="alert">{reportError}</div>}</div>
        <div className="resultMetrics"><article><small>OFFICIAL SOURCES</small><strong>{completed}<span>/{officialSourceTotal}</span></strong><p>{incomplete?"Coverage is incomplete":"All required sources checked"}</p></article><article><small>POTENTIAL MATCHES</small><strong>{results.length}</strong><p>{results.length?"Manual comparison required":noMatches}</p></article><article><small>NEXT STEP</small><strong className="wordMetric">{incomplete?"Retry":results.length?"Review":"Web review"}</strong><p>{incomplete?"Complete every official source":results.length?"Compare identity details":"Complete adverse-media checks"}</p></article></div>
      </div>
    </section>
    <section className="resultCanvas"><div className="resultContent">
      {clientLinkNotice&&<div className="dashboardNotice" role="status">{clientLinkNotice} <a href={`/workspace?client=${linkedClient?.id}&tab=screenings`}>Open client file →</a></div>}
      {error&&<div className="searchError">{error}</div>}
      {incomplete&&currentRecord?.credits_charged===0&&<p className="dashboardNotice">Saved to history. No credit was used.</p>}
      <section className={`decisionPanel ${resultState}`}><div className="decisionIcon">{incomplete?"!":results.length?"!":"✓"}</div><div><h2>{incomplete?"Do not treat this result as clear":results.length?"Potential match — manual review required":"Official lists checked — continue review"}</h2><p>{incomplete?`${missingSources || "Official source coverage is incomplete."} Retry the screening before making a compliance decision.`:results.length?"A similar name was found. Compare dates of birth, nationality, identification details and the linked legal evidence before deciding whether it is the same subject.":"No matching names were found on the available official lists. Complete the web-intelligence review before closing the case."}</p>{incomplete&&<button type="button" className="retryScreening" disabled={!canReview||reviewBusy||reportLoading} onClick={retryScreening}>Prepare retry</button>}</div><span className="decisionTag">{incomplete?"INCOMPLETE":results.length?`${results.length} TO REVIEW`:"WEB REVIEW"}</span></section>


      {canReview&&<ResultReview {...{currentRecord,reviewOpen,setReviewOpen,reviewStatus,setReviewStatus,reviewNotes,setReviewNotes,reviewIdentifiers,setReviewIdentifiers,reviewDueAt,setReviewDueAt,reviewBusy,reportLoading,reviewDirty,reviewNotice,setReviewNotice,saveResultReview}}/>}

      <SourceCoverage sources={sources}/>

      <OfficialFindings {...{results,screened,screeningId,incomplete,noMatches,missingSources}}/>

      {webSearches.length>0&&<AdverseMediaPanel adverseMedia={adverseMedia} webSearches={webSearches} expanded={webExpanded} onToggle={()=>setWebExpanded(open=>!open)}/>}
      <div className="resultNotice"><span>i</span><p><strong>Tracevia supports human review; it does not make a legal determination.</strong> Verify potential matches using official evidence and reliable identifiers before taking action.</p></div>
    </div>
    </section>
  </main></WorkspaceShell>;
}
