import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { User } from "@supabase/supabase-js";
import type { Client } from "../lib/clients";
import type { SourceAvailability } from "./types";

type Setter<T>=Dispatch<SetStateAction<T>>;
type Props={
  subjectType:"person"|"business";setSubjectType:Setter<"person"|"business">;query:string;setQuery:Setter<string>;
  customerReference:string;setCustomerReference:Setter<string>;screeningPurpose:string;setScreeningPurpose:Setter<string>;
  dateOfBirth:string;setDateOfBirth:Setter<string>;nationality:string;setNationality:Setter<string>;
  identificationNumber:string;setIdentificationNumber:Setter<string>;country:string;setCountry:Setter<string>;
  linkedClient:Client|null;relatedParty?:{clientName:string;role:string}|null;loading:boolean;openingSaved:boolean;authReady:boolean;user:User|null;canReview:boolean;credits:number|null;error:string;
  sourceHealth:SourceAvailability;screen:(event:FormEvent)=>Promise<void>;
};

/** The new-screening card: subject type, name, optional case details and the run button. */
export default function ScreeningForm({subjectType,setSubjectType,query,setQuery,customerReference,setCustomerReference,screeningPurpose,setScreeningPurpose,dateOfBirth,setDateOfBirth,nationality,setNationality,identificationNumber,setIdentificationNumber,country,setCountry,linkedClient,relatedParty=null,loading,openingSaved,authReady,user,canReview,credits,error,sourceHealth,screen}:Props){
  return <div className="screenCard" id="screen">
      <div className="screenCardHead"><div><h2>Screen a person or business</h2></div><span className={`liveBadge ${sourceHealth}`}><i/> {sourceHealth==="checking"?"Checking sources":sourceHealth==="available"?"Official sources available":sourceHealth==="attention"?"Refresh check due":"Source issue detected"}</span></div>
      <div className="typeTabs" role="tablist" aria-label="Subject type"><button type="button" role="tab" aria-selected={subjectType==="person"} className={subjectType==="person"?"active":""} onClick={()=>setSubjectType("person")}><span aria-hidden="true">●</span> Person</button><button type="button" role="tab" aria-selected={subjectType==="business"} className={subjectType==="business"?"active":""} onClick={()=>setSubjectType("business")}><span aria-hidden="true">◆</span> Business</button></div>
      <form className="kycSearch" onSubmit={screen}>
        {linkedClient&&<p className="nameOnlyWarning">Screening for client: <a href={`/workspace?client=${linkedClient.id}`}>{linkedClient.name} ↗</a></p>}
        {relatedParty&&<p className="nameOnlyWarning">{relatedParty.role} of {relatedParty.clientName}. The result is saved to screening history under the client&rsquo;s reference. It is not added to the client file.</p>}
        <label>{subjectType==="person"?"Full legal name":"Registered business name"}<div><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} aria-label={subjectType==="person"?"Full legal name":"Registered business name"} placeholder={subjectType==="person"?"e.g. Alina Juc":"e.g. Example Holdings Ltd"}/></div></label>
        <details className="caseDetails" open={linkedClient||relatedParty?true:undefined}><summary className="disclosureControl">
          <span className="caseDisclosureIcon" aria-hidden="true"/>
          <span className="caseDisclosureClosed">Add case details</span>
          <span className="caseDisclosureOpen">Hide case details</span>
          <span className="caseDisclosureHint">Optional</span>
        </summary><div className="screeningContext"><label>Customer / case reference <span>Optional</span><input value={customerReference} maxLength={120} onChange={event=>setCustomerReference(event.target.value)} placeholder="Your internal reference"/></label><label>Screening purpose <span>Optional</span><input value={screeningPurpose} maxLength={500} onChange={event=>setScreeningPurpose(event.target.value)} placeholder="Onboarding, periodic review…"/></label><label>{subjectType==="person"?"Date of birth":"Country of incorporation"} <span>Optional</span><input type={subjectType==="person"?"date":"text"} value={subjectType==="person"?dateOfBirth:country} onChange={event=>subjectType==="person"?setDateOfBirth(event.target.value):setCountry(event.target.value)}/></label>{subjectType==="person"&&<label>Nationality <span>Optional</span><input value={nationality} onChange={event=>setNationality(event.target.value)}/></label>}<label>{subjectType==="person"?"Identification number":"Registration number"} <span>Optional</span><input value={identificationNumber} onChange={event=>setIdentificationNumber(event.target.value)}/></label></div></details>
        <p className="nameOnlyWarning">Automated matching is name-led. Identifiers are recorded to support the required human comparison.</p><button type="submit" disabled={loading||!authReady||!canReview||credits===0}>{loading?(openingSaved?"Opening saved screening…":"Checking official sources…"):authReady&&user&&!canReview?"Read-only access":credits===0?"No credits remaining":"Run screening · up to 1 credit"}<span>→</span></button>
      </form>
      <div className="screenCardMeta"><span><b>PRIVATE BETA</b> Complete checks use one credit. Incomplete checks are saved free.</span><span>{credits===null?"Usually 20–40 seconds":`${credits} credit${credits===1?"":"s"} remaining`}</span></div>
      {loading&&<div className="screenProgress"><i/><span>{openingSaved?"Opening the saved result. Official sources are not re-run and no credit is used.":"Checking EU, UN and Malta sources. Your result will be saved automatically."}</span></div>}
      {error&&<div className="searchError">{error}</div>}
    </div>;
}
