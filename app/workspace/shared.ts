import { localCalendarDate } from "../lib/calendar-date";
import type { Client, ClientDocument, ClientItem } from "../lib/clients";

export type Screening={id:string;subject_name:string;subject_type:string;case_reference:string;risk_state:string;review_status:string;checked_at:string;match_count:number;reviewed_at?:string|null};
export type Snapshot={clients:Client[];total:number;page:number;tasks:(ClientItem&{clients:{name:string}})[];due:Client[];expired:(ClientDocument&{clients:{name:string}})[];role:string;userId:string};
export type Dossier={client:Client;items:ClientItem[];documents:ClientDocument[];links:{screening_id:string;party_item_id?:string|null;screenings:Screening}[];events:{id:number;event_type:string;actor_user_id:string|null;created_at:string;metadata:{stage?:string;version?:number}}[];available:Screening[];role:string;userId:string};
export const display=(value:string)=>value.replaceAll("_"," ");
export const clientTabLabels:Record<string,string>={profile:"Client details",onboarding:"Review & decision",screenings:"Screenings",documents:"Documents",risk:"Risk assessment",tasks:"Tasks",activity:"Notes & activity"};
export const date=(value:string|null)=>value?new Date(value.length===10?`${value}T12:00:00`:value).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}):"Not set";
export const today=()=>localCalendarDate();
