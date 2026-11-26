"use client";
import { activeWorkspaceMembership } from "../lib/workspace-membership";

import { hasUnsavedReview, savedReviewDraft } from "../lib/review-draft.js";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "../lib/supabase";
import { useSourceHealth } from "../lib/use-source-health";
import { downloadScreeningReport } from "../lib/report";
import { downloadPurchaseReceipt } from "../lib/invoice";
import type { SavedScreening } from "../lib/screening";
import RetentionPreview from "../RetentionPreview";
import TeamSettings from "../TeamSettings";
import WorkspaceLoading from "../WorkspaceLoading";
import WorkspaceShell from "../WorkspaceShell";
import { localCalendarDate } from "../lib/calendar-date";
import SiteFooter from "../SiteFooter";
import BillingTab from "./BillingTab";
import type { LedgerEntry, Plan } from "./types";

type Profile={first_name:string;last_name:string;display_name:string;company:string|null;phone:string|null};
type Organisation={id:string;name:string;billing_email:string|null};
type Compliance={retention_months:number};
type AccountTab="overview"|"screenings"|"billing"|"settings";
type ScreeningStatus="all"|SavedScreening["risk_state"];
type ScreeningType="all"|SavedScreening["subject_type"];
type ScreeningSort="newest"|"oldest"|"name"|"matches";
type ReviewStatus="all"|NonNullable<SavedScreening["review_status"]>;
type ReviewOutcome=Exclude<ReviewStatus,"all"|"unreviewed">;
const SCREENINGS_PER_PAGE=20;

export default function AccountPage(){
  const [user,setUser]=useState<User|null>(null);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [organisation,setOrganisation]=useState<Organisation|null>(null);
  const [role,setRole]=useState("");
  const [screenings,setScreenings]=useState<SavedScreening[]>([]);
  const [plans,setPlans]=useState<Plan[]>([]);
  const [compliance,setCompliance]=useState<Compliance|null>(null);
  const [credits,setCredits]=useState(0);
  const [purchases,setPurchases]=useState<LedgerEntry[]>([]);
  const [activeTab,setActiveTab]=useState<AccountTab>("overview");
  const [matchesToReview,setMatchesToReview]=useState<number|null>(null);
  const [reviewsDue,setReviewsDue]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState("");
  const [screeningSearch,setScreeningSearch]=useState("");
  const [screeningStatus,setScreeningStatus]=useState<ScreeningStatus>("all");
  const [screeningType,setScreeningType]=useState<ScreeningType>("all");
  const [screeningSort,setScreeningSort]=useState<ScreeningSort>("newest");
  const [reviewStatus,setReviewStatus]=useState<ReviewStatus>("all");
  const [screeningPage,setScreeningPage]=useState(0);
  const [screeningTotal,setScreeningTotal]=useState(0);
  const [historyLoading,setHistoryLoading]=useState(true);
  const historyRequest=useRef(0);
  const [reviewingId,setReviewingId]=useState("");
  const [reviewDraftStatus,setReviewDraftStatus]=useState<ReviewOutcome>("under_review");
  const [reviewDraftNotes,setReviewDraftNotes]=useState("");
  const [reviewDraftIdentifiers,setReviewDraftIdentifiers]=useState("");
  const [reviewDraftDueAt,setReviewDraftDueAt]=useState("");
  const {sourceHealth,healthLoading,refresh:loadSourceHealth}=useSourceHealth();

  const reviewingRecord=screenings.find(record=>record.id===reviewingId);
  const reviewDirty=hasUnsavedReview(reviewingRecord,{status:reviewDraftStatus,notes:reviewDraftNotes,identifiers:reviewDraftIdentifiers,dueDate:reviewDraftDueAt});
  useEffect(()=>{
    if(!reviewDirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return()=>window.removeEventListener("beforeunload",warn);
  },[reviewDirty]);

  // Workspace bootstrap runs once; subsequent history refreshes have their own effect.
  useEffect(()=>{void loadWorkspace().catch(()=>{setError("Your workspace could not be loaded. Check your connection and try again.");setLoading(false)})},[]);
  useEffect(()=>{const syncTab=()=>{const requested=new URLSearchParams(window.location.search).get("tab");setActiveTab(requested&&["overview","screenings","billing","settings"].includes(requested)?requested as AccountTab:"overview")};window.addEventListener("popstate",syncTab);return()=>window.removeEventListener("popstate",syncTab)},[]);
  useEffect(()=>{
    if(!organisation)return;
    const timer=window.setTimeout(()=>void loadScreenings(organisation.id),screeningSearch.trim()?300:0);
    return()=>window.clearTimeout(timer);
  // The primitive dependencies below intentionally drive the debounced server query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[organisation?.id,activeTab,screeningSearch,screeningStatus,screeningType,screeningSort,reviewStatus,screeningPage]);

  useEffect(()=>{
    if(!organisation||activeTab!=="screenings")return;
    const filters={organisationId:organisation.id,screeningSearch,screeningStatus,screeningType,screeningSort,reviewStatus,screeningPage};
    window.history.replaceState({...window.history.state,clearcheckHistory:filters},"");
  },[organisation,activeTab,screeningSearch,screeningStatus,screeningType,screeningSort,reviewStatus,screeningPage]);

  async function loadScreenings(organisationId:string){
    const request=++historyRequest.current;
    setHistoryLoading(true);
    const filtering=activeTab==="screenings";
    const {data,error:historyError}=await getSupabaseBrowserClient().rpc("search_screenings",{
      p_organisation_id:organisationId,p_search:filtering?screeningSearch.trim()||null:null,
      p_risk_state:filtering&&screeningStatus!=="all"?screeningStatus:null,p_subject_type:filtering&&screeningType!=="all"?screeningType:null,
      p_review_status:filtering&&reviewStatus!=="all"?reviewStatus:null,p_sort:filtering?screeningSort:"newest",
      p_offset:filtering?screeningPage*SCREENINGS_PER_PAGE:0,p_limit:filtering?SCREENINGS_PER_PAGE:5,
    });
    if(request!==historyRequest.current)return;
    if(historyError){setError(historyError.message);setScreenings([]);setScreeningTotal(0)}
    else{const rows=(data||[]) as Array<SavedScreening&{total_count:number|string}>;setScreenings(rows);setScreeningTotal(rows.length?Number(rows[0].total_count):0)}
    setHistoryLoading(false);
  }

  async function loadWorkspace(){
    const supabase=getSupabaseBrowserClient();
    const {data:{session}}=await supabase.auth.getSession();
    const requested=new URLSearchParams(window.location.search).get("tab");
    if(requested&&["overview","screenings","billing","settings"].includes(requested))setActiveTab(requested as AccountTab);
    const current=session?.user;
    if(!current){window.location.replace(`/login?returnTo=${encodeURIComponent(window.location.pathname+window.location.search)}`);return}
    setUser(current);
    const billingParams=new URLSearchParams(window.location.search);
    if(billingParams.get("billing")==="cancelled"){
      setNotice("Checkout was cancelled. No payment was taken.");
      window.history.replaceState({},"","/account");
    }
    const [{data:profileRow},{data:membership,error:membershipError},{data:planRows}]=await Promise.all([
      supabase.from("profiles").select("first_name,last_name,display_name,company,phone").eq("id",current.id).maybeSingle(),
      activeWorkspaceMembership(supabase,current.id),
      supabase.from("plans").select("id,name,billing_mode,price_cents,credits,interval_name,description").order("sort_order"),
    ]);
    if(membershipError)throw new Error("Workspace membership could not be loaded.");
    setProfile(profileRow as Profile|null);setPlans((planRows||[]) as Plan[]);
    if(membership){
      setRole(membership.role);
      const orgId=membership.organisation_id;
      const previousFilters=window.history.state?.clearcheckHistory;
      if(requested==="screenings"&&previousFilters?.organisationId===orgId){
        setScreeningSearch(previousFilters.screeningSearch||"");
        setScreeningStatus(previousFilters.screeningStatus||"all");
        setScreeningType(previousFilters.screeningType||"all");
        setScreeningSort(previousFilters.screeningSort||"newest");
        setReviewStatus(previousFilters.reviewStatus||"all");
        setScreeningPage(previousFilters.screeningPage||0);
      }
      const [{data:org,error:organisationError},ledgerResult,{count:unreviewedMatches},{data:settings},{count:dueCount}]=await Promise.all([
        supabase.from("organisations").select("id,name,billing_email").eq("id",orgId).single(),
        supabase.from("credit_ledger").select("amount,entry_type,external_reference,created_at,plan_id,amount_paid_cents,currency,payment_status").eq("organisation_id",orgId).order("created_at",{ascending:false}),
        supabase.from("screenings").select("id",{count:"exact",head:true}).eq("organisation_id",orgId).eq("risk_state","review").eq("review_status","unreviewed"),
        supabase.from("compliance_settings").select("retention_months").eq("organisation_id",orgId).maybeSingle(),
        supabase.from("clients").select("id",{count:"exact",head:true}).eq("organisation_id",orgId).not("stage","in","(archived,rejected)").lte("next_review",localCalendarDate()),
      ]);
      if(organisationError)throw new Error("The organisation could not be loaded.");
      let ledger=ledgerResult.data;
      let ledgerError=ledgerResult.error;
      if(ledgerResult.error&&(ledgerResult.error.code==="42703"||ledgerResult.error.code==="PGRST204")){
        const legacyLedger=await supabase.from("credit_ledger").select("amount,entry_type,external_reference,created_at").eq("organisation_id",orgId).order("created_at",{ascending:false});
        ledgerError=legacyLedger.error;
        ledger=legacyLedger.data?.map(row=>({...row,plan_id:null,amount_paid_cents:null,currency:null,payment_status:null}))||null;
      }
      if(ledgerError)throw new Error("The credit balance could not be loaded.");
      const entries=(ledger||[]) as LedgerEntry[];
      setOrganisation(org as Organisation);setCredits(entries.reduce((sum,row)=>sum+Number(row.amount),0));setPurchases(entries.filter(row=>["purchase","bundle","subscription"].includes(row.entry_type)));setMatchesToReview(unreviewedMatches??null);setReviewsDue(dueCount);setCompliance(settings as Compliance|null);
    }
    setLoading(false);
  }

  function selectTab(tab:AccountTab){
    setActiveTab(tab);
    setScreeningPage(0);
    window.history.replaceState({},"",tab==="overview"?"/account":`/account?tab=${tab}`);
    window.scrollTo({top:0,behavior:"smooth"});
  }

  async function saveAccount(event:FormEvent<HTMLFormElement>,section:"profile"|"organisation"){
    event.preventDefault();
    if(!user||!organisation||(section==="organisation"&&!canManageBilling))return;
    setBusy(section);setError("");setNotice("");
    const form=new FormData(event.currentTarget);
    const supabase=getSupabaseBrowserClient();
    try{
      if(section==="profile"){
        const first=String(form.get("first")||"").trim();
        const last=String(form.get("last")||"").trim();
        const phone=String(form.get("phone")||"").trim();
        if(!first||!last)throw new Error("Enter your first and last name.");
        const {error}=await supabase.from("profiles").update({first_name:first,last_name:last,display_name:`${first} ${last}`,phone:phone||null}).eq("id",user.id);
        if(error)throw new Error(error.message);
        setProfile(previous=>({...previous,first_name:first,last_name:last,display_name:`${first} ${last}`,phone:phone||null,company:previous?.company||null}));
      }else{
        const name=String(form.get("organisation")||"").trim();
        if(!name)throw new Error("Enter the organisation name.");
        const {error}=await supabase.from("organisations").update({name}).eq("id",organisation.id);
        if(error)throw new Error(error.message);
        setOrganisation({...organisation,name});
      }
      setNotice(section==="profile"?"Profile saved.":"Organisation settings saved.");
    }catch(caught){
      setError(caught instanceof Error?caught.message:"Settings could not be saved.");
    }finally{
      setBusy("");
    }
  }

  async function saveRetention(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!organisation)return;setBusy("retention");setError("");setNotice("");
    const form=new FormData(event.currentTarget),months=Number(form.get("months"));
    const {error:updateError}=await getSupabaseBrowserClient().from("compliance_settings").update({retention_months:months,updated_by:user?.id}).eq("organisation_id",organisation.id);
    if(updateError)setError(updateError.message);else{setNotice("Retention preferences saved. No deletion was scheduled.");setCompliance(value=>value?{...value,retention_months:months}:value)}
    setBusy("");
  }

  async function requestPrivacyAction(requestType:"access"|"correction"|"deletion"){
    const labels={access:"a copy of your account data",correction:"correction of personal data",deletion:"account-data deletion"};
    if(!organisation||!user||!window.confirm(`Submit a formal request for ${labels[requestType]}? Screening records may need to be retained where law requires.`))return;
    setBusy(requestType);setError("");setNotice("");
    const {error:requestError}=await getSupabaseBrowserClient().from("data_deletion_requests").insert({organisation_id:organisation.id,requested_by:user.id,request_type:requestType,reason:"Requested from Tracevia account settings"});
    if(requestError)setError(requestError.message);else setNotice(`Your ${requestType} request has been recorded for privacy review.`);setBusy("");
  }

  async function download(record:SavedScreening){
    if(record.id===reviewingId&&(reviewDirty||busy===`review-${record.id}`)){setError("Save your review changes before downloading the updated report.");return}
    setBusy(record.id);setError("");
    try{
      const supabase=getSupabaseBrowserClient();
      const [{data:{session}},{data:fullRecord,error:recordError}]=await Promise.all([
        supabase.auth.getSession(),
        supabase.from("screenings").select("*").eq("id",record.id).single(),
      ]);
      if(!session?.access_token)throw new Error("Your session has expired. Log in again before downloading a report.");
      if(recordError||!fullRecord)throw new Error("The saved screening could not be loaded for the report.");
      const response=await fetch("/api/reports",{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},
        body:JSON.stringify({screeningId:record.id}),
      });
      if(!response.ok)throw new Error("The report audit event could not be recorded. Please try again.");
      downloadScreeningReport(fullRecord as SavedScreening);
    }catch(caught){
      setError(caught instanceof Error?caught.message:"The report could not be downloaded. Please try again.");
    }finally{
      setBusy("");
    }
  }

  function cancelReview(){
    if(busy===`review-${reviewingId}`)return;
    if(reviewDirty&&!window.confirm("Discard the unsaved review changes?"))return;
    setReviewingId("");
  }

  async function beginReview(record:SavedScreening,discardConfirmed=false){
    if(reviewDirty&&!discardConfirmed&&!window.confirm("Discard the unsaved review changes and open this review?"))return;
    const draft=savedReviewDraft(record);
    setReviewingId(record.id);setReviewDraftStatus(draft.status as ReviewOutcome);setReviewDraftNotes(draft.notes);setReviewDraftIdentifiers(draft.identifiers);setReviewDraftDueAt(draft.dueDate);setError("");
  }

  async function saveReview(record:SavedScreening){
    if(busy===record.id||busy===`review-${record.id}`)return;
    if(reviewDraftIdentifiers.trim().length<3){setError("Add the identifiers checked, or explain why none were available.");return}
    if(reviewDraftNotes.trim().length<20){setError(`Add at least ${20-reviewDraftNotes.trim().length} more character${20-reviewDraftNotes.trim().length===1?"":"s"} to the reviewer notes.`);return}
    setBusy(`review-${record.id}`);setError("");setNotice("");
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session?.access_token)throw new Error("Your session has expired. Log in again before saving the review.");
      const response=await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({screeningId:record.id,reviewStatus:reviewDraftStatus,reviewNotes:reviewDraftNotes,reviewIdentifiers:reviewDraftIdentifiers,reviewDueAt:reviewDraftDueAt?new Date(`${reviewDraftDueAt}T17:00:00`).toISOString():null})});
      const payload=await response.json().catch(()=>({error:"The review service returned an invalid response."}));
      if(!response.ok)throw new Error(payload.error||"The review decision could not be saved.");
      if(!payload.review)throw new Error("The saved review could not be confirmed. Reload this screening before trying again.");
      setNotice("Review decision saved and added to the audit trail.");if(organisation)await loadScreenings(organisation.id);await beginReview({...record,...payload.review},true);
    }catch(caught){setError(caught instanceof Error?caught.message:"The review decision could not be saved.")}
    finally{setBusy("")}
  }

  async function startCheckout(planId:string){
    setBusy(planId);setError("");
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session?.access_token)throw new Error("Your session has expired. Log in again before opening checkout.");
      const response=await fetch("/api/billing/checkout",{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},
        body:JSON.stringify({planId}),
      });
      const payload=await response.json().catch(()=>null);
      if(!response.ok)throw new Error(`${payload?.error||"Billing could not be opened."}${payload?.incidentId?` Reference ${payload.incidentId}`:""}`);
      if(typeof payload?.url!=="string")throw new Error("Checkout did not return a payment link. Try again.");
      window.location.assign(payload.url);
    }catch(caught){
      setError(caught instanceof Error?caught.message:"Checkout could not be opened. Check your connection and try again.");
    }finally{
      setBusy("");
    }
  }

  async function openBillingPortal(){
    setBusy("portal");setError("");
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session?.access_token)throw new Error("Your session has expired. Log in again before opening billing.");
      const response=await fetch("/api/billing/portal",{
        method:"POST",
        headers:{Authorization:`Bearer ${session.access_token}`},
      });
      const payload=await response.json().catch(()=>null);
      if(!response.ok)throw new Error(payload?.error||"The billing portal could not be opened.");
      if(typeof payload?.url!=="string")throw new Error("Billing did not return a portal link. Try again.");
      window.location.assign(payload.url);
    }catch(caught){
      setError(caught instanceof Error?caught.message:"Billing could not be opened. Check your connection and try again.");
    }finally{
      setBusy("");
    }
  }

  function downloadReceipt(purchase:LedgerEntry,plan:Plan|undefined){
    downloadPurchaseReceipt({
      planName:plan?.name||"Credit purchase",
      credits:purchase.amount,
      amountCents:purchase.amount_paid_cents??null,
      currency:purchase.currency||"EUR",
      status:purchase.payment_status||"Paid",
      purchasedAt:purchase.created_at,
      reference:purchase.external_reference,
      organisationName:organisation?.name||"Tracevia customer",
      billingEmail:organisation?.billing_email||user?.email||"",
    });
  }

  if(loading||!user)return <WorkspaceLoading section={activeTab==="overview"?"overview":activeTab==="screenings"?"history":activeTab}/>;
  if(!organisation)return <WorkspaceShell section="overview"><main className="dashboardPage"><section className="workspaceSetupError"><span>WORKSPACE SETUP REQUIRED</span><h1 id="main-content" tabIndex={-1}>{error?"Your workspace could not be loaded":"No active organisation workspace was found"}</h1><p>{error||"Registration may still be completing, or your membership may have been removed. Try again after confirming your email. If the problem continues, use the support contact provided by your Tracevia administrator."}</p><div><button type="button" onClick={()=>window.location.reload()}>Try again</button><Link href="/">Return to Tracevia</Link></div></section></main></WorkspaceShell>;
  const name=profile?.display_name||user.user_metadata?.full_name||user.email?.split("@")[0]||"Tracevia user";
  const canManageBilling=role==="owner"||role==="admin";
  const canReview=canManageBilling||role==="reviewer";
  const purchasePlan=(purchase:LedgerEntry)=>plans.find(plan=>plan.id===purchase.plan_id)||plans.find(plan=>plan.credits===purchase.amount&&((purchase.entry_type==="subscription"&&plan.billing_mode==="monthly")||(purchase.entry_type==="bundle"&&plan.billing_mode==="bundle")||(purchase.entry_type==="purchase"&&plan.billing_mode==="single")));
  const filtersActive=Boolean(screeningSearch.trim())||screeningStatus!=="all"||screeningType!=="all"||screeningSort!=="newest"||reviewStatus!=="all";
  const reviewLabels:Record<NonNullable<SavedScreening["review_status"]>,string>={unreviewed:"Not reviewed",under_review:"Under review",closed_no_match:"Legacy—no match",false_positive:"False positive",confirmed_match:"Confirmed match",more_information_required:"More information required",escalated:"Escalated"};
  function showMatchesToReview(){resetScreeningFilters();setScreeningStatus("review");setReviewStatus("unreviewed");selectTab("screenings")}
  function resetScreeningFilters(){setScreeningSearch("");setScreeningStatus("all");setScreeningType("all");setScreeningSort("newest");setReviewStatus("all");setScreeningPage(0)}

  const history=<section className="dashboardPanel historyPanel"><div className="panelHeading"><div><h2>{activeTab==="overview"?"Recent checks":"Review and find previous checks"}</h2></div>{historyLoading&&<span className="tableLoading">Updating…</span>}</div>
    {activeTab==="screenings"&&<div className="screeningTools"><div className="filterPresets" aria-label="Saved filter presets"><button type="button" onClick={()=>{resetScreeningFilters();setReviewStatus("unreviewed")}}>Unreviewed matches</button><button type="button" onClick={()=>{resetScreeningFilters();setScreeningStatus("incomplete")}}>Incomplete screenings</button><button type="button" onClick={()=>{resetScreeningFilters();setReviewStatus("escalated")}}>Escalated</button></div><label className="screeningSearch"><span>Search screenings</span><div><b aria-hidden="true">⌕</b><input type="search" value={screeningSearch} onChange={event=>{setScreeningSearch(event.target.value);setScreeningPage(0)}} placeholder="Search name or case reference…"/></div></label><label><span>Source result</span><select value={screeningStatus} onChange={event=>{setScreeningStatus(event.target.value as ScreeningStatus);setScreeningPage(0)}}><option value="all">All source results</option><option value="review">Review required</option><option value="incomplete">Incomplete</option><option value="clear">Clear</option></select></label><label><span>Review outcome</span><select value={reviewStatus} onChange={event=>{setReviewStatus(event.target.value as ReviewStatus);setScreeningPage(0)}}><option value="all">All review outcomes</option><option value="unreviewed">Not reviewed</option><option value="under_review">Under review</option><option value="more_information_required">More information required</option><option value="false_positive">False positive</option><option value="confirmed_match">Confirmed match</option><option value="escalated">Escalated</option></select></label><label><span>Subject type</span><select value={screeningType} onChange={event=>{setScreeningType(event.target.value as ScreeningType);setScreeningPage(0)}}><option value="all">People &amp; businesses</option><option value="person">People</option><option value="business">Businesses</option></select></label><label><span>Sort by</span><select value={screeningSort} onChange={event=>{setScreeningSort(event.target.value as ScreeningSort);setScreeningPage(0)}}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option><option value="matches">Most matches</option></select></label><div className="screeningToolSummary"><span><strong>{screeningTotal}</strong> matching screenings</span>{filtersActive&&<button type="button" onClick={resetScreeningFilters}>Clear filters</button>}</div></div>}
    {screenings.length?<div className="historyTable"><div className="historyRow historyLabels"><span>Subject</span><span>Source result</span><span>Review outcome</span><span>Date</span><span>Matches</span><span>Actions</span></div>{screenings.map(record=><div className="historyRecord" key={record.id}>
      <div className="historyRow"><span><a className="caseNameLink" href={`/screening?screening=${record.id}`}>{record.subject_name}</a><small>{record.subject_type==="person"?"Person":"Business"} · {record.case_reference}</small></span><span><i className={`statusDot ${record.risk_state}`}/>{record.risk_state}</span><span><span className={`reviewChip ${record.review_status||"unreviewed"}`}>{reviewLabels[record.review_status||"unreviewed"]}</span></span><span>{new Date(record.checked_at).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</span><span>{record.match_count===0&&record.risk_state==="incomplete"?<>0<small>Partial check</small></>:record.match_count}</span><span><details className="historyActionMenu" name="screening-actions"><summary className="disclosureControl" aria-label={`Actions for ${record.subject_name}`}><span className="historyActionIcon" aria-hidden="true">•••</span>Actions</summary><div>{canReview&&<button onClick={()=>reviewingId===record.id?cancelReview():beginReview(record)}>{reviewingId===record.id?"Cancel":"Review"}</button>}<button disabled={busy===record.id||(reviewingId===record.id&&(reviewDirty||busy===`review-${record.id}`))} onClick={()=>download(record)}>{busy===record.id?"Preparing…":"Download PDF"}</button></div></details></span></div>
      {reviewingId===record.id&&<div className="reviewEditor"><div className="reviewEditorHeading"><div><span>HUMAN REVIEW DECISION</span><h3>{record.subject_name}</h3></div>{record.reviewed_at&&<small>Last reviewed by {record.reviewed_by_display_name||"a workspace reviewer"} on {new Date(record.reviewed_at).toLocaleString("en-GB")}</small>}</div><fieldset className="reviewFields" disabled={busy===record.id||busy===`review-${record.id}`}><legend className="srOnly">Review decision details</legend><label>Outcome<select value={reviewDraftStatus} onChange={event=>setReviewDraftStatus(event.target.value as ReviewOutcome)}><option value="under_review">Under review</option><option value="more_information_required">More information required</option><option value="false_positive">False positive</option><option value="confirmed_match">Confirmed match</option><option value="escalated">Escalated</option></select></label><label>Review due date <span>Optional</span><input type="date" value={reviewDraftDueAt} onChange={event=>setReviewDraftDueAt(event.target.value)}/></label><label>Identifiers checked<textarea maxLength={2000} rows={3} required value={reviewDraftIdentifiers} onChange={event=>{setReviewDraftIdentifiers(event.target.value);setError("")}} placeholder="DOB, nationality, ID number, registration number, address—or explain why none were available…"/></label><label>Reviewer notes<textarea maxLength={4000} minLength={20} required rows={4} value={reviewDraftNotes} onChange={event=>{setReviewDraftNotes(event.target.value);setError("")}} placeholder="Record the evidence considered and the reason for this decision…"/></label></fieldset>{reviewDirty&&<p className="resultReviewNotice" role="status">Unsaved review changes. Save this review before downloading the updated PDF.</p>}<aside><b>Human judgement required.</b> The automated result never changes. Record the identifiers and evidence that support your human disposition.</aside><div className="reviewActions"><small className={reviewDraftIdentifiers.trim().length>=3&&reviewDraftNotes.trim().length>=20?"reviewReady":"reviewRequired"}>{reviewDraftIdentifiers.trim().length<3?"Add identifiers checked, or explain why none were available.":reviewDraftNotes.trim().length<20?`${20-reviewDraftNotes.trim().length} more note character${20-reviewDraftNotes.trim().length===19?"":"s"} required.`:"Ready to save · Every decision is audit logged."}</small><button disabled={busy===`review-${record.id}`} onClick={()=>saveReview(record)}>{busy===`review-${record.id}`?"Saving…":"Save review decision"}</button></div></div>}
    </div>)}</div>:historyLoading?<div className="emptyHistory"><p>Loading screening history…</p></div>:screeningTotal===0&&filtersActive?<div className="emptyHistory filteredEmpty"><span>⌕</span><h3>No screenings match</h3><p>Try a different name, case reference or filter.</p><button type="button" onClick={resetScreeningFilters}>Clear all filters</button></div>:<div className="emptyHistory"><span>⌕</span><h3>No saved screenings yet</h3><p>Saved checks, including incomplete attempts, appear here automatically.</p><Link href="/screening">Run your first screening</Link></div>}
    {activeTab==="screenings"&&screeningTotal>SCREENINGS_PER_PAGE&&<div className="historyPagination"><button disabled={screeningPage===0||historyLoading} onClick={()=>setScreeningPage(page=>Math.max(0,page-1))}>← Previous</button><span>Page {screeningPage+1} of {Math.ceil(screeningTotal/SCREENINGS_PER_PAGE)}</span><button disabled={(screeningPage+1)*SCREENINGS_PER_PAGE>=screeningTotal||historyLoading} onClick={()=>setScreeningPage(page=>page+1)}>Next →</button></div>}
    {activeTab==="overview"&&screeningTotal>5&&<button className="viewAllButton" onClick={()=>selectTab("screenings")}>View all {screeningTotal} screenings</button>}
  </section>;

  const healthTime=(value:string)=>new Date(value).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});
  const healthNames:Record<string,string>={euConsolidated:"EU consolidated list",euOfficialJournal:"EU Official Journal",unConsolidated:"UN consolidated list",maltaArb:"Malta ARB court orders"};
  const healthStates=Object.entries(healthNames).map(([key,label])=>{const source=sourceHealth?.sources?.[key];return {key,label,source,state:!sourceHealth?"checking":source?.healthy?(source.refreshAttention?"attention":"healthy"):"unavailable"}});
  const unavailableSources=healthStates.filter(item=>item.state==="unavailable").map(item=>item.label),overdueSources=healthStates.filter(item=>item.state==="attention").map(item=>item.label);
  const stripState=!sourceHealth?"checking":unavailableSources.length?"unavailable":overdueSources.length?"attention":"healthy";
  const stripText=stripState==="checking"?"Checking official sources…":stripState==="healthy"?`All ${healthStates.length} official sources are up to date`:stripState==="unavailable"?`Unavailable: ${unavailableSources.join(", ")}. Screenings may be incomplete.`:`Refresh overdue: ${overdueSources.join(", ")}`;
  const sourceHealthPanel=<details className={`sourceStrip ${stripState}`} id="source-health" open={stripState==="unavailable"||stripState==="attention"}>
    <summary><i aria-hidden="true"/><span className="sourceStripText">{stripText}</span>{sourceHealth?.time&&<span className="sourceStripTime">Checked {healthTime(sourceHealth.time)}</span>}<span className="sourceStripToggle" aria-hidden="true"><span className="sourceStripShow">Details</span><span className="sourceStripHide">Hide details</span></span></summary>
    <div className="sourceStripBody"><div className="sourceStripIntro"><p>A screening is never reported as complete when a required official source fails. Missed refresh checks are warnings, not false failures.</p><button className="healthRefresh" disabled={healthLoading} onClick={loadSourceHealth} title="Check current source status without downloading new data">{healthLoading?"Checking…":"Refresh status"}</button></div><div className="healthGrid">{healthStates.map(({key,label,source,state})=>{return <article key={key} className={state}><div><i/><span>{state==="checking"?"Checking":state==="healthy"?"Up to date":state==="attention"?"Refresh due":"Unavailable"}</span></div><h3>{label}</h3><p>{source?.message||(state==="checking"?"Checking source status…":state==="unavailable"?"The latest source check did not complete.":"Latest refresh confirmed.")}</p><dl><div><dt>Status checked</dt><dd>{source?.checkedAt||sourceHealth?.time?healthTime(source?.checkedAt||sourceHealth!.time):"—"}</dd></div><div><dt>Publisher updated</dt><dd>{source?.lastUpdated?healthTime(source.lastUpdated):"Not reported"}</dd></div>{source?.lastSuccessfulDownload&&<div><dt>Last downloaded</dt><dd>{healthTime(source.lastSuccessfulDownload)}</dd></div>}</dl></article>})}</div></div>
  </details>;

  const section=activeTab==="screenings"?"history":activeTab;
  const title={overview:`Good to see you, ${String(name).split(" ")[0]}.`,screenings:"Screening history",settings:"Settings",billing:"Billing"}[activeTab];

  return <WorkspaceShell section={section} role={role}><main className="dashboardPage">
    <header className="softwarePageTitle accountPageTitle"><div><h1 id="main-content" tabIndex={-1}>{title}</h1><p>{organisation.name} · {role||"member"}</p></div>{activeTab==="overview"&&<Link className="headerCta" href="/screening">New screening</Link>}</header>
    <section className="dashboardShell">
      {(notice||error)&&<div className={`dashboardNotice ${error?"error":""}`} role={error?"alert":"status"}>{error||notice}</div>}
      {activeTab==="overview"&&<>{sourceHealthPanel}<div className="dashboardStats">
        <article><small>Matches to review</small><strong>{matchesToReview??"—"}</strong><button type="button" onClick={showMatchesToReview}>Review matches</button></article>
        <article><small>Client reviews due</small><strong>{reviewsDue??"—"}</strong><Link href="/workspace?view=monitoring">Open client reviews</Link></article>
        <article><small>Available credits</small><strong>{credits}</strong>{canManageBilling?<button type="button" onClick={()=>selectTab("billing")}>Buy credits</button>:<span>1 credit per complete check</span>}</article>
        <article><small>Saved screenings</small><strong>{historyLoading&&!screenings.length?"—":screeningTotal}</strong><button type="button" onClick={()=>selectTab("screenings")}>View history</button></article>
      </div>{history}</>}
      {activeTab==="screenings"&&history}
      {activeTab==="settings"&&<div className="dashboardTwoCol tabSection">
        <section className="dashboardPanel" id="profile-settings">
          <div className="panelHeading"><h2>Profile</h2><span className="memberBadge">{role}</span></div>
          <form className="settingsForm" onSubmit={event=>saveAccount(event,"profile")}>
            <div><label>First name<input name="first" defaultValue={profile?.first_name||""} required/></label><label>Last name<input name="last" defaultValue={profile?.last_name||""} required/></label></div>
            <label>Phone number<input name="phone" defaultValue={profile?.phone||""} placeholder="Optional"/></label>
            <button disabled={Boolean(busy)}>{busy==="profile"?"Saving…":"Save profile"}</button>
            <Link href="/account/change-password">Change password</Link>
          </form>
        </section>
        <section className="dashboardPanel" id="organisation-settings">
          <div className="panelHeading"><h2>Organisation</h2></div>
          <form className="settingsForm" onSubmit={event=>saveAccount(event,"organisation")}>
            <label>Organisation name<input name="organisation" defaultValue={organisation.name} required readOnly={!canManageBilling}/></label>
            {canManageBilling?<button disabled={Boolean(busy)}>{busy==="organisation"?"Saving…":"Save organisation"}</button>:<small>Only owners and admins can rename the organisation.</small>}
          </form>
          <div className="settingsResources"><Link href="/workspace?view=configuration">Onboarding templates</Link><Link href="/workspace?view=integrations">Sources and integration availability</Link></div>
        </section>
        <section className="dashboardPanel"><div className="panelHeading"><div><h2>Retention &amp; privacy rights</h2><p>This beta records retention preferences. Saving them does not schedule or run deletion. To ask for action on existing records, submit a deletion request.</p></div></div>{canManageBilling?<form className="settingsForm" onSubmit={saveRetention}><label>Retention period<select name="months" defaultValue={compliance?.retention_months||60}><option value="60">5 years</option><option value="72">6 years</option><option value="84">7 years</option><option value="120">10 years</option></select></label><button disabled={busy==="retention"}>{busy==="retention"?"Saving…":"Save retention"}</button></form>:<p className="settingsPermission">Retention controls are restricted to workspace owners and admins.</p>}<div className="privacyActions"><button disabled={Boolean(busy)} onClick={()=>requestPrivacyAction("access")}>Request data copy</button><button disabled={Boolean(busy)} onClick={()=>requestPrivacyAction("correction")}>Request correction</button><button className="dangerLink" disabled={Boolean(busy)} onClick={()=>requestPrivacyAction("deletion")}>Request deletion</button></div></section>
        {canManageBilling&&<RetentionPreview/>}
        <TeamSettings userId={user.id} role={role}/>
      </div>}
      {activeTab==="billing"&&!canManageBilling&&<p className="dashboardNotice">Only workspace owners and admins can open billing.</p>}
      {activeTab==="billing"&&canManageBilling&&<BillingTab plans={plans} purchases={purchases} busy={busy} canManageBilling={canManageBilling} purchasePlan={purchasePlan} onCheckout={startCheckout} onOpenPortal={openBillingPortal} onDownloadReceipt={downloadReceipt}/>}
    </section>
    <SiteFooter/>
  </main></WorkspaceShell>;
}
