import type { SavedScreening } from "../lib/screening";

export type Plan={id:string;name:string;billing_mode:string;price_cents:number;credits:number|null;interval_name:string|null;description:string};
export type LedgerEntry={amount:number;entry_type:string;external_reference:string|null;created_at:string;plan_id:string|null;amount_paid_cents:number|null;currency:string|null;payment_status:string|null};
export type Profile={first_name:string;last_name:string;display_name:string;company:string|null;phone:string|null};
export type Organisation={id:string;name:string;billing_email:string|null};
export type Compliance={retention_months:number};
export type AccountTab="overview"|"screenings"|"billing"|"settings";
export type ScreeningStatus="all"|SavedScreening["risk_state"];
export type ScreeningType="all"|SavedScreening["subject_type"];
export type ScreeningSort="newest"|"oldest"|"name"|"matches";
export type ReviewStatus="all"|NonNullable<SavedScreening["review_status"]>;
export type ReviewOutcome=Exclude<ReviewStatus,"all"|"unreviewed">;
export const SCREENINGS_PER_PAGE=20;
