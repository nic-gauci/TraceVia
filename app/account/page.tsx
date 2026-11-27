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
import WorkspaceLoading from "../WorkspaceLoading";
import WorkspaceShell from "../WorkspaceShell";
import { localCalendarDate } from "../lib/calendar-date";
import SiteFooter from "../SiteFooter";
import BillingTab from "./BillingTab";
import { SCREENINGS_PER_PAGE, type AccountTab, type Compliance, type LedgerEntry, type Organisation, type Plan, type Profile, type ReviewOutcome, type ReviewStatus, type ScreeningSort, type ScreeningStatus, type ScreeningType } from "./types";
import HistoryPanel from "./HistoryPanel";
import SettingsTab from "./SettingsTab";
import SourceStatusStrip from "./SourceStatusStrip";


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
    window.history.replaceState({...window.history.state,traceviaHistory:filters},"");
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
      const previousFilters=window.history.state?.traceviaHistory??window.history.state?.clearcheckHistory;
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
  function showMatchesToReview(){resetScreeningFilters();setScreeningStatus("review");setReviewStatus("unreviewed");selectTab("screenings")}
  function resetScreeningFilters(){setScreeningSearch("");setScreeningStatus("all");setScreeningType("all");setScreeningSort("newest");setReviewStatus("all");setScreeningPage(0)}

  const history=<HistoryPanel {...{activeTab,screenings,screeningTotal,historyLoading,screeningPage,setScreeningPage,screeningSearch,setScreeningSearch,screeningStatus,setScreeningStatus,screeningType,setScreeningType,screeningSort,setScreeningSort,reviewStatus,setReviewStatus,resetScreeningFilters,reviewingId,reviewDraftStatus,setReviewDraftStatus,reviewDraftNotes,setReviewDraftNotes,reviewDraftIdentifiers,setReviewDraftIdentifiers,reviewDraftDueAt,setReviewDraftDueAt,reviewDirty,beginReview,cancelReview,saveReview,download,busy,canReview,selectTab,setError}}/>;

  const sourceHealthPanel=<SourceStatusStrip sourceHealth={sourceHealth} healthLoading={healthLoading} loadSourceHealth={loadSourceHealth}/>;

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
      {activeTab==="settings"&&<SettingsTab {...{user,profile,organisation,role,compliance,busy,canManageBilling,saveAccount,saveRetention,requestPrivacyAction}}/>}
      {activeTab==="billing"&&!canManageBilling&&<p className="dashboardNotice">Only workspace owners and admins can open billing.</p>}
      {activeTab==="billing"&&canManageBilling&&<BillingTab plans={plans} purchases={purchases} busy={busy} canManageBilling={canManageBilling} purchasePlan={purchasePlan} onCheckout={startCheckout} onOpenPortal={openBillingPortal} onDownloadReceipt={downloadReceipt}/>}
    </section>
    <SiteFooter/>
  </main></WorkspaceShell>;
}
