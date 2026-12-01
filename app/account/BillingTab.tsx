import { formatMoney } from "../lib/money";
import type { LedgerEntry, Plan } from "./types";

/** Stripe reports statuses in lowercase ("paid"); show them capitalised. */
const paymentStatus=(status:string|null|undefined)=>{const value=status||"Paid";return value.charAt(0).toUpperCase()+value.slice(1)};

type Props = {
  plans: Plan[];
  purchases: LedgerEntry[];
  busy: string;
  canManageBilling: boolean;
  purchasePlan: (purchase: LedgerEntry) => Plan | undefined;
  onCheckout: (planId: string) => void;
  onOpenPortal: () => void;
  onDownloadReceipt: (purchase: LedgerEntry, plan: Plan | undefined) => void;
};

/** Plans, test-mode checkout and purchase history for owners and admins. */
export default function BillingTab({ plans, purchases, busy, canManageBilling, purchasePlan, onCheckout, onOpenPortal, onDownloadReceipt }: Props) {
  return <div className="tabSection">
    <section className="dashboardPanel billingPanel"><div className="panelHeading"><div><h2>Choose how you screen</h2><p>Secure checkout and payment documents are handled by Stripe.</p></div>{canManageBilling?<button className="portalButton" disabled={busy==="portal"} onClick={onOpenPortal}>Manage billing</button>:<span className="billingPermission">Only workspace owners and admins can purchase or manage plans.</span>}</div><div className="billingTerms">Test mode during private beta · Complete checks use one credit. Incomplete checks are saved without a charge · Credits do not currently expire · Subscription cancellation and hosted tax documents are managed in Stripe.</div><p className="testModeBadge">Private beta · Checkout test mode</p><div className="planGrid">{plans.filter(plan=>plan.billing_mode!=="beta").map(plan=><article key={plan.id}><span>{plan.billing_mode.toUpperCase()}</span><h3>{plan.name}</h3><strong>{formatMoney(plan.price_cents)}{plan.interval_name==="month"?<small>/month</small>:null}</strong><p>{plan.description}</p><button disabled={Boolean(busy)||!canManageBilling} onClick={()=>onCheckout(plan.id)}>{canManageBilling?(busy===plan.id?"Opening checkout…":plan.interval_name==="month"?"Start test subscription":`Test purchase · ${plan.credits} credit${plan.credits===1?"":"s"}`):"Owner or admin required"}</button></article>)}</div></section>
        <section className="dashboardPanel purchasePanel" id="purchase-history"><div className="panelHeading"><div><h2>Payments &amp; credits</h2><p>Completed purchases for this organisation.</p></div></div>{purchases.length?<div className="purchaseTable"><div className="purchaseRow purchaseLabels"><span>Plan</span><span>Date</span><span>Credits</span><span>Amount</span><span>Status</span><span>Receipt</span></div>{purchases.map(purchase=>{const plan=purchasePlan(purchase),amount=purchase.amount_paid_cents,currency=purchase.currency||"EUR";return <div className="purchaseRow" key={purchase.external_reference||purchase.created_at}><span><b>{plan?.name||"Credit purchase"}</b></span><span>{new Date(purchase.created_at).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</span><span>+{purchase.amount}</span><span>{amount==null?"Not recorded":formatMoney(amount,currency)}</span><span><i className="statusDot"/>{paymentStatus(purchase.payment_status)}</span><span><button className="invoiceButton" onClick={()=>onDownloadReceipt(purchase,plan)} aria-label={`Download receipt for ${plan?.name||"credit purchase"}`}>Download receipt <b>↓</b></button></span></div>})}</div>:<div className="emptyPurchases"><h3>No purchases yet</h3><p>Your completed payments will appear here automatically.</p></div>}</section>
  </div>;
}
