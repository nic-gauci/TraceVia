export const clientStages = ["onboarding", "in_review", "approved", "rejected", "archived"] as const;
export type ClientStage = typeof clientStages[number];
export type Client = {
  id:string; organisation_id:string; name:string; subject_type:"person"|"business";
  reference:string; country:string; email:string; stage:ClientStage; next_review:string|null;
  details:Record<string,string>; version:number; created_at:string; updated_at:string;
  onboarding_schema?:TemplateQuestion[]; template_reference?:{name:string;version:number};
};
export type TemplateQuestion={key:string;label:string;type:"text"|"date"|"textarea";required:boolean};
export type ClientTemplate={id:string;name:string;version:number;questions:TemplateQuestion[];tasks:{title:string;kind:"task"|"request";due_days:number}[]};
export type ClientItem = {
  id:string; client_id:string; organisation_id:string; kind:"task"|"request"|"note"|"relationship"|"assessment";
  title:string; status:"open"|"complete"; due_at:string|null; assigned_to:string|null;
  payload:Record<string,unknown>; created_at:string; created_by:string;
};
export type ClientDocument = {id:string; client_id:string; name:string; category:string; expires_at:string|null; size:number; created_at:string};
export const riskFactors = ["Geography", "Product / service", "Delivery channel", "Ownership / activity"] as const;

export type RiskLevel = "low"|"medium"|"high"|"very_high";
const riskLevelOrder:RiskLevel[] = ["low","medium","high","very_high"];
export const riskLevelLabels:Record<RiskLevel,string> = {low:"Low",medium:"Medium",high:"High",very_high:"Very high"};
export const dueDiligenceLabels:Record<RiskLevel,string> = {
  low:"Standard due diligence",
  medium:"Standard due diligence",
  high:"Enhanced due diligence",
  very_high:"Enhanced due diligence and approval by an owner or admin",
};
/** Months until the next periodic review for each rating. */
export const reviewIntervalMonths:Record<RiskLevel,number> = {low:60,medium:36,high:12,very_high:6};
export const riskModelVersion = "tracevia-risk-model-v2";

/**
 * Mandatory overrides. Each sets the lowest rating the client can receive, so an override can
 * raise a rating but never lower it.
 */
export const riskOverrides = [
  {key:"pep",minimum:"very_high",label:"Politically exposed person: the client, a beneficial owner, a family member or a close associate"},
  {key:"fatf_call_for_action",minimum:"very_high",label:"Linked to a FATF call-for-action (blacklisted) jurisdiction"},
  {key:"law_enforcement",minimum:"very_high",label:"Subject of a law-enforcement request or a known investigation"},
  {key:"high_risk_country",minimum:"high",label:"Linked to a FATF increased-monitoring (grey list) country or an EU high-risk third country"},
  {key:"cash_intensive",minimum:"high",label:"Cash-intensive business above the policy threshold"},
  {key:"no_ownership_register",minimum:"high",label:"Ownership runs through a jurisdiction with no beneficial-ownership register"},
  {key:"verified_adverse_media",minimum:"high",label:"Adverse media verified by a reviewer, such as a criminal conviction or regulatory finding"},
] as const satisfies readonly {key:string;minimum:RiskLevel;label:string}[];
export type RiskOverrideKey = typeof riskOverrides[number]["key"];

/** Bands on the 0–100 score: the framework's 1–5 composite bands (≤2.0, ≤3.0, ≤4.0, above) times 20. */
export function scoreLevel(score:number):RiskLevel{return score<=40?"low":score<=60?"medium":score<=80?"high":"very_high"}

/** Today's date in Malta as YYYY-MM-DD, so server and browser agree on the assessment date. */
export function maltaCalendarDate(date=new Date()){
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Malta",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
}

/** Adds whole months to a YYYY-MM-DD date, ending on the month's last day when it is shorter (31 Aug + 6 months = 28 Feb). */
export function addMonths(date:string,months:number){
  const [year,month,day]=date.split("-").map(Number);
  const target=new Date(Date.UTC(year,month-1+months,1));
  const lastDay=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
  target.setUTCDate(Math.min(day,lastDay));
  return target.toISOString().slice(0,10);
}

/** A screening linked to a client file, as the client workspace loads it. */
export type LinkedScreening = {id:string;case_reference:string;risk_state:string;review_status:string;checked_at:string;match_count:number;reviewed_at?:string|null};

/** The newest linked screening by check time, or null when none is linked. */
export function latestScreening<T extends {checked_at:string}>(screenings:T[]):T|null{
  return [...screenings].sort((a,b)=>Date.parse(b.checked_at)-Date.parse(a.checked_at))[0]??null;
}

/** What an assessment records about the screening on file when it was made. */
export function screeningEvidence(screening:LinkedScreening|null){
  return screening?{id:screening.id,caseReference:screening.case_reference,riskState:screening.risk_state,reviewStatus:screening.review_status,checkedAt:screening.checked_at,matchCount:screening.match_count}:null;
}

/** Review outcomes that call for a new risk assessment when they are recorded after the latest one. */
export const reassessmentOutcomes = ["confirmed_match","escalated"] as const;
export function screeningsNeedingReassessment<T extends LinkedScreening>(screenings:T[],latestAssessmentAt:string|null):T[]{
  const assessedAt=latestAssessmentAt?Date.parse(latestAssessmentAt):NaN;
  return screenings.filter(screening=>(reassessmentOutcomes as readonly string[]).includes(screening.review_status)&&(Number.isNaN(assessedAt)||Date.parse(screening.reviewed_at||screening.checked_at)>assessedAt));
}

export function reviewIntervalLabel(months:number){return months%12===0?`${months/12} year${months===12?"":"s"}`:`${months} months`}

export function calculateRisk(scores:number[], weights:number[], overrides:unknown=[], assessedOn=maltaCalendarDate()){
  if(!Array.isArray(scores)||!Array.isArray(weights)||scores.length!==4||weights.length!==4||scores.some(n=>!Number.isInteger(n)||n<0||n>5)||weights.some(n=>!Number.isInteger(n)||n<1||n>100)||weights.reduce((a,b)=>a+b,0)!==100)throw new Error("Provide four scores from 0–5 and positive weights totalling 100%.");
  if(!Array.isArray(overrides)||overrides.some(key=>!riskOverrides.some(override=>override.key===key))||new Set(overrides).size!==overrides.length)throw new Error("Choose overrides from the list.");
  const score=Math.round(scores.reduce((sum,n,i)=>sum+n*weights[i]/5,0));
  const fromScore=scoreLevel(score);
  const applied=riskOverrides.filter(override=>(overrides as string[]).includes(override.key));
  // A 5 on any single factor keeps the client at least High, whatever the weighted score.
  const factorsAtMaximum=riskFactors.filter((_,i)=>scores[i]===5);
  const floors:RiskLevel[]=[fromScore,...applied.map(override=>override.minimum),...(factorsAtMaximum.length?["high" as const]:[])];
  const level=floors.reduce((highest,next)=>riskLevelOrder.indexOf(next)>riskLevelOrder.indexOf(highest)?next:highest);
  const months=reviewIntervalMonths[level];
  return {
    score,scoreLevel:fromScore,level,overrides:applied.map(override=>override.key),factorsAtMaximum:[...factorsAtMaximum],
    dueDiligence:dueDiligenceLabels[level],reviewIntervalMonths:months,assessedOn,nextReviewDue:addMonths(assessedOn,months),
    scores,weights,modelVersion:riskModelVersion,
  };
}
export function textValue(value:unknown,label:string,max:number,required=false){
  if(value!==undefined&&value!==null&&typeof value!=="string")throw new Error(`${label} must be text.`);
  const result=String(value??"").trim();
  if((required&&!result)||result.length>max)throw new Error(`${label} is required and must be ${max} characters or fewer.`);
  return result;
}
export function dateValue(value:unknown){
  const result=textValue(value,"Date",10);
  if(!result)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(result)||Number.isNaN(Date.parse(result))||new Date(result).toISOString().slice(0,10)!==result)throw new Error("Choose a valid date.");
  return result;
}
export function uuid(value:unknown){if(typeof value!=="string"||!/^\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b$/i.test(value))throw new Error("Invalid record reference.");return value}
export function validateClient(value:Record<string,unknown>){
  if(!["person","business"].includes(String(value.subject_type)))throw new Error("Choose person or business.");
  const details:Record<string,string>={};
  const source=value.details&&typeof value.details==="object"?value.details as Record<string,unknown>:{};
  for(const key of ["date_of_birth","nationality","registration_number","address","purpose","source_of_funds","occupation","ownership_summary"])details[key]=textValue(source[key],key,2000);
  const custom=Object.keys(source).filter(key=>/^custom_[a-z0-9_]{1,40}$/.test(key));if(custom.length>20)throw new Error("Too many custom answers.");for(const key of custom)details[key]=textValue(source[key],"Custom answer",2000);
  if(details.date_of_birth)dateValue(details.date_of_birth);
  const email=textValue(value.email,"Email",254);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error("Enter a valid email address.");
  return {name:textValue(value.name,"Client name",120,true),subject_type:value.subject_type,reference:textValue(value.reference,"Reference",120),country:textValue(value.country,"Country",120),email,next_review:dateValue(value.next_review),details};
}
export function validateTemplate(input:Record<string,unknown>){
  const name=textValue(input.name,"Template name",120,true);
  if(!Array.isArray(input.questions)||!Array.isArray(input.tasks)||input.questions.length>20||input.tasks.length>20)throw new Error("Use up to 20 questions and tasks.");
  const questions=input.questions.map(q=>{if(!q||!/^custom_[a-z0-9_]{1,40}$/.test(q.key)||!["text","date","textarea"].includes(q.type)||typeof q.required!=="boolean")throw new Error("Invalid question.");return {key:q.key,label:textValue(q.label,"Question label",200,true),type:q.type,required:q.required}});
  if(new Set(questions.map(q=>q.key)).size!==questions.length)throw new Error("Question references must be unique.");
  const tasks=input.tasks.map(t=>{if(!t||!["task","request"].includes(t.kind)||!Number.isInteger(t.due_days)||t.due_days<0||t.due_days>365)throw new Error("Task deadlines must be 0–365 days after creation.");return {title:textValue(t.title,"Task title",200,true),kind:t.kind,due_days:t.due_days}});
  return {name,questions,tasks};
}
export function validateItem(value:Record<string,unknown>){
  const kind=String(value.kind);if(!["task","request","note","relationship","assessment"].includes(kind))throw new Error("Invalid client activity.");
  const payload:Record<string,unknown>={notes:textValue(value.notes,"Notes",4000,kind==="assessment")};
  if(kind==="assessment"){
    if(String(payload.notes).length<20)throw new Error("Explain the assessment in at least 20 characters.");
    Object.assign(payload,calculateRisk(value.scores as number[],value.weights as number[],value.overrides??[]));
    payload.policyReference=textValue(value.policyReference,"Policy reference",200,true);
    payload.screeningResultSeparate=true;
  }
  if(kind==="relationship"){
    payload.relationship=textValue(value.relationship,"Relationship",100,true);
    if(value.ownership!==""&&value.ownership!==undefined){const n=Number(value.ownership);if(!Number.isFinite(n)||n<0||n>100)throw new Error("Ownership must be between 0 and 100%.");payload.ownership=n}
    if(value.party_type!==undefined&&value.party_type!==""){if(!["person","business"].includes(String(value.party_type)))throw new Error("Choose whether the party is a person or a business.");payload.party_type=value.party_type}
  }
  return {kind,title:textValue(value.title,"Title",200,true),due_at:dateValue(value.due_at),assigned_to:value.assigned_to?uuid(value.assigned_to):null,payload};
}

/** Person or business for a relationship; entries saved before the type existed count as people unless they are related organisations. */
export function relationshipPartyType(item:{payload:Record<string,unknown>}):"person"|"business"{
  const saved=item.payload.party_type;
  if(saved==="person"||saved==="business")return saved;
  return item.payload.relationship==="Related organisation"?"business":"person";
}

/**
 * Link from a client's relationship to a screening of that party (KYC: owners, directors and
 * connected businesses are screened too). It carries the client's reference and a purpose such
 * as "Beneficial owner of …", and deliberately no client id: the result goes to screening history,
 * not into the client file, so it cannot stand in for the client's own latest screening.
 */
export function relatedPartyScreeningHref(client:{name:string;reference:string|null},item:{title:string;payload:Record<string,unknown>}){
  const params=new URLSearchParams({party:item.title,partyType:relationshipPartyType(item),partyRole:String(item.payload.relationship||"Related party"),partyOf:client.name});
  if(client.reference)params.set("reference",client.reference);
  return `/screening?${params}`;
}

/** Reads relatedPartyScreeningHref's parameters back, capped to the screening form's limits. */
export function relatedPartyFromSearch(params:URLSearchParams){
  const text=(key:string,max:number)=>(params.get(key)||"").trim().slice(0,max);
  const name=text("party",120);
  if(!name)return null;
  const role=text("partyRole",100),clientName=text("partyOf",200);
  return {name,subjectType:params.get("partyType")==="business"?"business" as const:"person" as const,reference:text("reference",120),purpose:role&&clientName?`${role} of ${clientName}`.slice(0,500):"",clientName,role};
}
