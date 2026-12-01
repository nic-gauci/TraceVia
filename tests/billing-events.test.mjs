import assert from "node:assert/strict";
import test from "node:test";
import { normalizeStripeEvent, stripeProcessingReference } from "../app/lib/billing-events.ts";

// The launch gate asks for successful, cancelled, failed, duplicated, asynchronous and renewal cases.
// Each Stripe event is reduced to "grant credits or not" plus a processing reference; the database
// keeps one row per reference, so two events that share a reference count as one.

const meta = { organisation_id: "org", plan_id: "bundle_20", price_id: "price_bundle" };
const subMeta = { organisation_id: "org", plan_id: "monthly_100", price_id: "price_monthly" };
const subscription = async () => ({ id: "sub_1", status: "active", current_period_end: 1767225600, metadata: subMeta });
const noSubscriptionRead = async () => { throw new Error("no subscription read expected"); };
const session = (overrides = {}) => ({ id: "cs_1", customer: "cus_1", amount_total: 12900, currency: "eur", metadata: meta, ...overrides });
const invoice = (id, overrides = {}) => ({ id, customer: "cus_1", amount_paid: 24900, currency: "eur", parent: { subscription_details: { subscription: "sub_1" } }, ...overrides });

async function decide(id, type, object, readSubscription = noSubscriptionRead) {
  const event = { id, type, data: { object } };
  const data = await normalizeStripeEvent(event, readSubscription);
  return { data, reference: stripeProcessingReference(event, data) };
}

test("a one-time card payment grants credits once, under the checkout reference the success page also uses", async () => {
  const first = await decide("evt_1", "checkout.session.completed", session({ payment_status: "paid" }));
  const redelivered = await decide("evt_1_retry", "checkout.session.completed", session({ payment_status: "paid" }));
  assert.equal(first.data.grantCredits, true);
  assert.equal(first.data.amountPaidCents, 12900);
  assert.equal(first.data.currency, "EUR");
  assert.equal(first.reference, "checkout:cs_1");
  assert.equal(redelivered.reference, first.reference, "a duplicate delivery must not grant twice");
});

test("a cancelled or expired checkout grants nothing", async () => {
  const expired = await decide("evt_exp", "checkout.session.expired", session({ status: "expired", payment_status: "unpaid" }));
  assert.equal(expired.data.grantCredits, false);
  assert.equal(expired.reference, "event:evt_exp");
});

test("a delayed payment (SEPA, bank transfer) grants only when it succeeds, and the pending event cannot block it", async () => {
  const pending = await decide("evt_pending", "checkout.session.completed", session({ payment_status: "unpaid" }));
  const succeeded = await decide("evt_ok", "checkout.session.async_payment_succeeded", session({ payment_status: "paid" }));
  const failed = await decide("evt_bad", "checkout.session.async_payment_failed", session({ id: "cs_2", payment_status: "unpaid" }));
  assert.equal(pending.data.grantCredits, false);
  assert.equal(succeeded.data.grantCredits, true);
  assert.equal(failed.data.grantCredits, false);
  assert.notEqual(pending.reference, succeeded.reference);
  assert.equal(succeeded.reference, "checkout:cs_1");
  assert.equal(failed.reference, "event:evt_bad");
});

test("a subscription checkout grants nothing itself; the first invoice grants the credits", async () => {
  const checkout = await decide("evt_sc", "checkout.session.completed", session({ subscription: "sub_1", payment_status: "paid", metadata: subMeta }));
  assert.equal(checkout.data.grantCredits, false);
  const first = await decide("evt_in1", "invoice.paid", invoice("in_1"), subscription);
  assert.equal(first.data.grantCredits, true);
  assert.equal(first.data.organisationId, "org");
  assert.equal(first.data.planId, "monthly_100");
  assert.equal(first.data.status, "active");
  assert.equal(first.data.currentPeriodEnd, "2026-01-01T00:00:00.000Z");
  assert.equal(first.reference, "invoice:in_1", "matches the success page's invoice:<latest_invoice> reference");
});

test("each monthly renewal grants again under its own invoice reference", async () => {
  const first = await decide("evt_in1", "invoice.paid", invoice("in_1"), subscription);
  const renewal = await decide("evt_in2", "invoice.paid", invoice("in_2"), subscription);
  const redelivered = await decide("evt_in2_retry", "invoice.paid", invoice("in_2"), subscription);
  assert.equal(renewal.data.grantCredits, true);
  assert.notEqual(renewal.reference, first.reference);
  assert.equal(redelivered.reference, renewal.reference);
});

test("a failed renewal that Stripe later collects still grants the credits", async () => {
  const failed = await decide("evt_fail", "invoice.payment_failed", invoice("in_3", { amount_paid: 0 }), async () => ({ id: "sub_1", status: "past_due", metadata: subMeta }));
  const paid = await decide("evt_paid", "invoice.paid", invoice("in_3"), subscription);
  assert.equal(failed.data.grantCredits, false);
  assert.equal(failed.data.status, "past_due");
  assert.equal(paid.data.grantCredits, true);
  assert.notEqual(failed.reference, paid.reference, "the failed attempt must not claim the invoice's reference");
});

test("invoice events that are not invoice.paid never claim the invoice's reference", async () => {
  for (const type of ["invoice.payment_succeeded", "invoice.finalized", "invoice.payment_action_required", "invoice.upcoming"]) {
    const other = await decide(`evt_${type}`, type, invoice("in_4"), subscription);
    assert.equal(other.data.grantCredits, false, type);
    assert.equal(other.reference, `event:evt_${type}`, type);
  }
});

test("older invoices that carry the subscription at the top level are read the same way", async () => {
  const legacy = await decide("evt_old", "invoice.paid", invoice("in_5", { parent: undefined, subscription: "sub_1" }), subscription);
  assert.equal(legacy.data.grantCredits, true);
  assert.equal(legacy.data.subscriptionId, "sub_1");
});

test("cancelling a subscription records its status and grants nothing", async () => {
  const cancelled = await decide("evt_del", "customer.subscription.deleted", { id: "sub_1", customer: "cus_1", status: "canceled", metadata: subMeta });
  assert.equal(cancelled.data.grantCredits, false);
  assert.equal(cancelled.data.status, "canceled");
  assert.equal(cancelled.data.subscriptionId, "sub_1");
  assert.equal(cancelled.reference, "event:evt_del");
});

test("the webhook accepts only Stripe-signed, recent payloads", async () => {
  const { createHmac } = await import("node:crypto");
  const { verifyStripeSignature } = await import("../app/lib/stripe.ts");
  const secret = "whsec_test_secret", payload = JSON.stringify({ id: "evt_1", type: "invoice.paid" });
  const sign = (t, body = payload, key = secret) => `t=${t},v1=${createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}`;
  const now = Math.floor(Date.now() / 1000);
  assert.equal(await verifyStripeSignature(payload, sign(now), secret), true);
  assert.equal(await verifyStripeSignature(payload, `${sign(now)},v1=${"0".repeat(64)}`, secret), true, "Stripe may send several v1 signatures while a secret rolls");
  assert.equal(await verifyStripeSignature(payload.replace("invoice.paid", "invoice.voided"), sign(now), secret), false, "a changed body fails");
  assert.equal(await verifyStripeSignature(payload, sign(now, payload, "whsec_other"), secret), false, "another endpoint's secret fails");
  assert.equal(await verifyStripeSignature(payload, sign(now - 301), secret), false, "a replay older than five minutes fails");
  assert.equal(await verifyStripeSignature(payload, `t=${now}`, secret), false);
  assert.equal(await verifyStripeSignature(payload, "", secret), false);
});
