import assert from "node:assert/strict";
import test from "node:test";
import { formatMoney } from "../app/lib/money.ts";

test("amounts are written one way everywhere, matching the homepage prices", () => {
  assert.equal(formatMoney(900), "€9.00");
  assert.equal(formatMoney(12900, "eur"), "€129.00", "Stripe's lowercase currency still shows as euros");
  assert.equal(formatMoney(24900, "EUR"), "€249.00");
  assert.equal(formatMoney(1200, "usd"), "USD 12.00");
  assert.equal(formatMoney(5, ""), "€0.05");
});
