export type Plan={id:string;name:string;billing_mode:string;price_cents:number;credits:number|null;interval_name:string|null;description:string};
export type LedgerEntry={amount:number;entry_type:string;external_reference:string|null;created_at:string;plan_id:string|null;amount_paid_cents:number|null;currency:string|null;payment_status:string|null};
