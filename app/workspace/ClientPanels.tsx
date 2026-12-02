"use client";
import { type FormEvent, useState } from "react";
import Link from "next/link";
import { calculateRisk, ownScreenings, partyScreeningLabels, partyScreeningState, relationshipPartyType, riskFactors, riskLevelLabels, riskOverrides, reviewIntervalLabel, type RiskLevel } from "../lib/clients";
import type { Client, ClientItem, ClientTemplate } from "../lib/clients";
import { clientTabLabels, date, display, today, type Dossier } from "./shared";

export function clientActivityLabel(eventType:string){
  const labels:Record<string,string>={
    "client.create":"Created the client file",
    "client.update":"Updated client details",
    "client.stage":"Changed the lifecycle stage",
    "client.item":"Added a client record",
    "client.item_status":"Changed a task or request status",
    "client.link":"Linked a screening",
    "client.document_add":"Uploaded supporting evidence",
    "client.document_download":"Downloaded supporting evidence",
  };
  return labels[eventType]||display(eventType.replace(/^client\./,""));
}

export function ApprovalChecklist({dossier,canApprove,open}:{dossier:Dossier;canApprove:boolean;open:(tab:string)=>void}){
  const {client,items,documents,links,userId}=dossier;
  const currentDate=today();
  const linkedScreenings=links.map(link=>link.screenings).filter(Boolean);
  const latest=[...ownScreenings(links)].sort((left,right)=>right.checked_at.localeCompare(left.checked_at))[0];
  const parties=items.filter(item=>item.kind==="relationship");
  const assessment=items.find(item=>item.kind==="assessment");
  const checks=[
    {label:"Country and relationship purpose",done:Boolean(client.country&&client.details.purpose),tab:"profile"},
    {label:"Future review date",done:Boolean(client.next_review&&client.next_review>currentDate),tab:"profile"},
    {label:"Required onboarding questions",done:client.onboarding_schema?.every(question=>!question.required||Boolean(client.details[question.key]?.trim()))??true,tab:"onboarding"},
    {label:"Current supporting document",done:documents.some(document=>!document.expires_at||document.expires_at>=currentDate),tab:"documents"},
    {label:"All tasks complete",done:!items.some(item=>item.kind==="task"&&item.status==="open"),tab:"tasks"},
    {label:"All internal requests complete",done:!items.some(item=>item.kind==="request"&&item.status==="open"),tab:"documents"},
    {label:"Client’s latest screening complete and reviewed",done:Boolean(latest&&latest.risk_state!=="incomplete"&&["false_positive","closed_no_match"].includes(latest.review_status)),tab:"screenings"},
    {label:parties.length?`Connected people and businesses screened and reviewed (${parties.filter(party=>partyScreeningState(party.id,links).state==="resolved").length} of ${parties.length})`:"Connected people and businesses screened and reviewed (none recorded)",done:parties.every(party=>partyScreeningState(party.id,links).state==="resolved"),tab:"profile"},
    {label:"No linked screenings with unresolved findings",done:!linkedScreenings.some(screening=>["confirmed_match","escalated","more_information_required"].includes(screening.review_status)),tab:"screenings"},
    {label:"Risk assessment recorded",done:Boolean(assessment),tab:"risk"},
    {label:"Approver is an owner or admin other than the assessor",done:Boolean(canApprove&&assessment&&assessment.created_by!==userId),tab:"risk"},
  ];
  return <>
    <p>Review these requirements before approving the client. The person who records the risk assessment cannot approve the same client; a different owner or admin must make that decision.</p>
    <ul className="approvalChecklist">{checks.map(check=><li key={check.label}>
      <span><strong>{check.done?"Complete":"Needed"}</strong> {check.label}</span>
      {!check.done&&<button type="button" onClick={()=>check.tab==="onboarding"?document.querySelector(".workspaceForm")?.scrollIntoView({behavior:"smooth",block:"start"}):open(check.tab)}>Open {clientTabLabels[check.tab].toLowerCase()}</button>}
    </li>)}</ul>
  </>;
}

export function Empty({title,text}:{title:string;text:string}){return <div className="workspaceEmpty"><h3>{title}</h3><p>{text}</p></div>}
export function ClientTable({clients,open,filtered=false,emptyTitle="No client files yet",emptyText="Choose New client above to add a person or business. Their screenings, documents and decisions will stay together here."}:{clients:Client[];open:(id:string)=>void;filtered?:boolean;emptyTitle?:string;emptyText?:string}){return clients.length?<div className="workspaceTableWrap"><table className="clientTable"><thead><tr><th>Client</th><th>Type</th><th>Stage</th><th>Next review</th><th/></tr></thead><tbody>{clients.map(c=><tr key={c.id}><td><button className="clientName" onClick={()=>open(c.id)}>{c.name}</button><small>{c.reference||"No reference"}</small></td><td>{c.subject_type==="person"?"Individual":"Business"}</td><td><span className={`workspaceBadge ${c.stage}`}>{display(c.stage)}</span></td><td className={c.next_review&&c.next_review<today()?"workspaceOverdue":""}>{date(c.next_review)}</td><td><button onClick={()=>open(c.id)}>Open file</button></td></tr>)}</tbody></table></div>:<Empty title={filtered?"No matching clients":emptyTitle} text={filtered?"Try another name or clear the search to see all clients.":emptyText}/>}
export function ClientForm({client,disabled,onSave,onboarding=false,templates=[]}:{client?:Client;disabled:boolean;onSave:(data:unknown)=>Promise<boolean>;onboarding?:boolean;templates?:ClientTemplate[]}){
  const [formType,setFormType]=useState(client?.subject_type||"person");
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const f=new FormData(event.currentTarget),data=Object.fromEntries(f);const details={...(client?.details||{})};for(const key of Object.keys(data)){if(key.startsWith("detail_")){details[key.slice(7)]=String(data[key]);delete data[key]}}await onSave({...data,details})}
  return <section className="workspaceCard"><h2>{client?onboarding?"Onboarding information":"Client details":"Create a client file"}</h2><form className="workspaceForm" onSubmit={submit}><fieldset disabled={disabled}>
    {!client&&<label className="full">Onboarding template<select name="template_id" defaultValue=""><option value="">Blank client file</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}</select><small><Link href="/workspace?view=configuration">Manage onboarding templates</Link></small></label>}
    {client?.template_reference&&<p className="full">Template: {client.template_reference.name} · version {client.template_reference.version}</p>}
    <label>Full legal name<input name="name" defaultValue={client?.name} maxLength={120} required/></label><label>Client type<select name="subject_type" value={formType} onChange={e=>setFormType(e.target.value as "person"|"business")}><option value="person">Individual</option><option value="business">Business / organisation</option></select></label><label>Internal reference<input name="reference" defaultValue={client?.reference} maxLength={120}/></label><label>Country<input name="country" defaultValue={client?.country} maxLength={120}/></label><label>Email · optional<input name="email" type="email" defaultValue={client?.email} maxLength={254}/></label><label>Next review date · optional<input name="next_review" type="date" defaultValue={client?.next_review??""}/><small>Leave blank to keep this client out of the review queue until a date is set.</small></label>
    {client&&<>{formType==="person"&&<><label>Date of birth<input type="date" name="detail_date_of_birth" defaultValue={client.details.date_of_birth}/></label><label>Nationality<input name="detail_nationality" defaultValue={client.details.nationality} maxLength={120}/></label></>}{formType==="business"&&<label>Registration number<input name="detail_registration_number" defaultValue={client.details.registration_number} maxLength={120}/></label>}<label>Occupation / business activity<input name="detail_occupation" defaultValue={client.details.occupation} maxLength={2000}/></label><label className="full">Address<textarea name="detail_address" defaultValue={client.details.address} maxLength={2000} rows={2}/></label><label className="full">Purpose of the relationship<textarea name="detail_purpose" defaultValue={client.details.purpose} maxLength={2000} rows={2}/></label>{onboarding&&<><label className="full">Source of funds<textarea name="detail_source_of_funds" defaultValue={client.details.source_of_funds} maxLength={2000} rows={3}/></label><label className="full">Ownership and control summary<textarea name="detail_ownership_summary" defaultValue={client.details.ownership_summary} maxLength={2000} rows={3}/></label></>}</>}
    {client?.onboarding_schema?.map(question=><label key={question.key} className="full">{question.label}{question.required?" · Required for approval":" · Optional"}{question.type==="textarea"?<textarea name={`detail_${question.key}`} defaultValue={client.details[question.key]} maxLength={2000} rows={3}/>:<input type={question.type} name={`detail_${question.key}`} defaultValue={client.details[question.key]} maxLength={2000}/>}</label>)}
    <button className="workspacePrimary">{client?"Save client details":"Create client"}</button>
  </fieldset></form></section>;
}
const partyBadge={not_screened:"in_review",incomplete:"in_review",needs_review:"in_review",finding:"rejected",resolved:"approved"} as const;
/** A connected party's screening status, a link to its latest report, and the Screen action. */
function PartyScreening({item,href,status}:{item:ClientItem;href?:string;status?:ReturnType<typeof partyScreeningState>}){
  const again=status&&status.state!=="not_screened";
  return <div className="partyScreening">
    {status&&<span className={`workspaceBadge ${partyBadge[status.state]}`}>{partyScreeningLabels[status.state]}</span>}
    {status?.latest&&<Link href={`/screening?screening=${status.latest.id}`}>Latest report · {date(status.latest.checked_at)}</Link>}
    {href&&<Link className="clientItemAction" href={href} aria-label={`${again?"Screen again":"Screen"} ${item.title}`}>{again?"Screen again":"Screen"}</Link>}
  </div>;
}
export function ItemList({items,onStatus,busy=false,emptyText="No records added yet.",screenHref,partyStatus}:{items:ClientItem[];onStatus?:(item:ClientItem)=>Promise<boolean>;busy?:boolean;emptyText?:string;screenHref?:(item:ClientItem)=>string;partyStatus?:(item:ClientItem)=>ReturnType<typeof partyScreeningState>}){return items.length?<div className="clientItems">{items.map(item=><article key={item.id}><div><h3>{item.title.startsWith("Lifecycle decision: ")?`Client decision: ${display(item.title.slice(20))}`:item.title}</h3>{["task","request"].includes(item.kind)&&<span className="workspaceBadge">{item.status}</span>}</div><p>{String(item.payload.notes||"")}</p>{item.kind==="relationship"&&<p>{String(item.payload.relationship)} · {relationshipPartyType(item)==="business"?"Business":"Person"}{item.payload.ownership!==undefined?` · ${item.payload.ownership}% ownership`:""}</p>}<small>Recorded {date(item.created_at)}{item.due_at?` · Due ${date(item.due_at)}`:""}</small>{onStatus&&<button disabled={busy} onClick={()=>onStatus(item)}>{item.status==="open"?"Mark complete":"Reopen"}</button>}{item.kind==="relationship"&&(screenHref||partyStatus)&&<PartyScreening item={item} href={screenHref?.(item)} status={partyStatus?.(item)}/>}</article>)}</div>:<p className="clientListEmpty">{emptyText}</p>}
export function ActivityForm({kind,busy,members,save}:{kind:string;busy:boolean;members:{user_id:string;display_name:string}[];save:(data:unknown)=>Promise<boolean>}){
  return <form className="workspaceForm" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await save({...Object.fromEntries(new FormData(form)),kind}))form.reset()}}><fieldset disabled={busy}><legend>{kind==="relationship"?"Add a relationship":`Add ${kind==="request"?"an internal request":`a ${kind}`}`}</legend><label className="full">{kind==="relationship"?"Person or business name":"Title"}<input name="title" maxLength={200} required/></label>{kind==="relationship"&&<><label>Type<select name="party_type"><option value="person">Person</option><option value="business">Business</option></select></label><label>Relationship<select name="relationship"><option>Beneficial owner</option><option>Director</option><option>Shareholder</option><option>Authorised representative</option><option>Related organisation</option></select></label><label>Ownership percentage · optional<input name="ownership" type="number" min="0" max="100" step="0.01"/></label></>}{["task","request"].includes(kind)&&<><label>Assign to<select name="assigned_to"><option value="">Unassigned</option>{members.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label><label>Due date<input type="date" name="due_at"/></label></>}<label className="full">Notes<textarea name="notes" rows={3} maxLength={4000}/></label><button disabled={busy}>{kind==="request"?"Create internal request":kind==="task"?"Add task":kind==="note"?"Save note":"Add relationship"}</button></fieldset></form>
}
export function RiskForm({busy,save}:{busy:boolean;save:(data:unknown)=>Promise<boolean>}){
  const [scores,setScores]=useState<number[]>([]),[weights,setWeights]=useState([25,25,25,25]),[overrides,setOverrides]=useState<string[]>([]);
  let assessment:ReturnType<typeof calculateRisk>|null=null;try{if(scores.length===4&&Array.from(scores).every(Number.isFinite))assessment=calculateRisk(scores,weights,overrides)}catch{}
  const reasons=assessment?[...riskOverrides.filter(o=>assessment!.overrides.includes(o.key)).map(o=>o.label.split(":")[0]),...(assessment.factorsAtMaximum.length?[`${assessment.factorsAtMaximum.join(", ")} scored 5`]:[])]:[];
  const toggle=(key:string,on:boolean)=>setOverrides(current=>on?[...current,key]:current.filter(k=>k!==key));
  return <form className="workspaceForm" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);if(await save({kind:"assessment",title:"Risk assessment",scores,weights,overrides,policyReference:f.get("policyReference"),notes:f.get("notes")})){form.reset();setScores([]);setOverrides([])}}}><fieldset disabled={busy}><label className="full">Policy / methodology reference<input name="policyReference" required maxLength={200} placeholder="Your organisation’s policy and version"/></label><p className="full">Score each factor using your policy: 0 is the lowest assessed risk and 5 the highest. Leave a factor blank until assessed. Weights must total 100%.</p><div className="riskInputs full">{riskFactors.map((factor,i)=><div key={factor}><b>{factor}</b><label>Score (0–5)<input type="number" min="0" max="5" required aria-label={`${factor} score`} value={Number.isFinite(scores[i])?scores[i]:""} onChange={e=>{const next=[...scores];next[i]=e.target.value===""?NaN:Number(e.target.value);setScores(next)}}/></label><label>Weight (%)<input type="number" min="1" max="100" required aria-label={`${factor} weight`} value={weights[i]} onChange={e=>setWeights(weights.map((n,j)=>j===i?Number(e.target.value):n))}/></label></div>)}</div><fieldset className="riskOverrides full"><legend>Mandatory overrides</legend><p>Tick every condition that applies. Each one sets a minimum rating, so it can raise the result but never lower it.</p>{riskOverrides.map(o=><label key={o.key}><input type="checkbox" checked={overrides.includes(o.key)} onChange={e=>toggle(o.key,e.target.checked)}/><span>{o.label} <small>At least {riskLevelLabels[o.minimum as RiskLevel].toLowerCase()}</small></span></label>)}</fieldset><p className="full riskPreview" role="status">{assessment?<>Working score: {assessment.score}/100 · <b>{riskLevelLabels[assessment.level]}</b>{reasons.length?` (raised from ${riskLevelLabels[assessment.scoreLevel].toLowerCase()} by: ${reasons.join("; ")})`:""} · {assessment.dueDiligence} · Review every {reviewIntervalLabel(assessment.reviewIntervalMonths)}, by {date(assessment.nextReviewDue)}<br/><small>Score bands: low ≤40, medium 41–60, high 61–80, very high ≥81.</small></>:"Complete all four scores and ensure weights total 100%."}</p><label className="full">Evidence and rationale<textarea name="notes" minLength={20} maxLength={4000} required rows={4}/></label><button className="workspacePrimary" disabled={busy||!assessment}>Record assessment</button></fieldset></form>
}
