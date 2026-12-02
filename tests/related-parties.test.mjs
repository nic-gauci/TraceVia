import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ownScreenings, partyScreeningState, relatedPartyFromSearch, relatedPartyScreeningHref, relationshipPartyType, validateItem } from "../app/lib/clients.ts";

// KYC: a client's beneficial owners, directors and other connected parties are screened too.
// A relationship on the client file opens a screening prefilled with that party, not the client.

test("a relationship records whether the party is a person or a business", () => {
  assert.equal(validateItem({ kind: "relationship", title: "Maria Borg", relationship: "Beneficial owner", party_type: "person" }).payload.party_type, "person");
  assert.equal(validateItem({ kind: "relationship", title: "Harbour Holdings Ltd", relationship: "Shareholder", party_type: "business" }).payload.party_type, "business");
  assert.throws(() => validateItem({ kind: "relationship", title: "X Ltd", relationship: "Shareholder", party_type: "trust" }), /person or a business/);
  assert.equal(validateItem({ kind: "task", title: "Check", party_type: "business" }).payload.party_type, undefined, "only relationships carry a party type");
});

test("relationships saved before the type existed are read as businesses only when they are related organisations", () => {
  const item = (relationship, party_type) => ({ kind: "relationship", title: "Party", payload: { relationship, ...(party_type ? { party_type } : {}) } });
  assert.equal(relationshipPartyType(item("Director")), "person");
  assert.equal(relationshipPartyType(item("Beneficial owner")), "person");
  assert.equal(relationshipPartyType(item("Related organisation")), "business");
  assert.equal(relationshipPartyType(item("Shareholder", "business")), "business");
});

test("the screening link carries the client, the relationship and the party, and reads back the same", () => {
  const owner = { id: "11111111-1111-4111-8111-111111111111", kind: "relationship", title: "Maria Borg & Co", payload: { relationship: "Beneficial owner", party_type: "person", ownership: 60 } };
  const href = relatedPartyScreeningHref({ id: "cl-1" }, owner);
  const params = new URLSearchParams(href.split("?")[1]);
  assert.ok(href.startsWith("/screening?"));
  assert.equal(params.get("client"), "cl-1", "the result is linked to the client file");
  assert.deepEqual(relatedPartyFromSearch(params), { itemId: owner.id, name: "Maria Borg & Co", subjectType: "person", role: "Beneficial owner" });
});

test("hand-edited or partial links are ignored or cleaned", () => {
  assert.equal(relatedPartyFromSearch(new URLSearchParams("")), null);
  assert.equal(relatedPartyFromSearch(new URLSearchParams("party=%20&partyItem=x")), null);
  assert.equal(relatedPartyFromSearch(new URLSearchParams("party=Someone")), null, "no relationship, no party screening");
  const odd = relatedPartyFromSearch(new URLSearchParams(`party=${"x".repeat(300)}&partyItem=${"i".repeat(80)}&partyType=robot`));
  assert.equal(odd.subjectType, "person");
  assert.equal(odd.name.length, 120, "names are capped at the screening limit");
  assert.equal(odd.itemId.length, 36);
  assert.equal(odd.role, "Related party");
});

test("each connected party's screening state follows the approval rules", () => {
  const s = (id, checked_at, risk_state, review_status) => ({ screening_id: id, party_item_id: "owner", screenings: { id, checked_at, risk_state, review_status } });
  const client = { screening_id: "c", party_item_id: null, screenings: { id: "c", checked_at: "2026-12-02", risk_state: "review", review_status: "unreviewed" } };
  assert.equal(partyScreeningState("owner", [client]).state, "not_screened");
  assert.equal(partyScreeningState("owner", [client, s("a", "2026-12-01", "review", "unreviewed")]).state, "needs_review");
  assert.equal(partyScreeningState("owner", [s("a", "2026-12-01", "incomplete", "unreviewed")]).state, "incomplete");
  assert.equal(partyScreeningState("owner", [s("a", "2026-12-01", "review", "unreviewed"), s("b", "2026-12-02", "clear", "closed_no_match")]).state, "resolved");
  const later = partyScreeningState("owner", [s("a", "2026-12-01", "review", "confirmed_match"), s("b", "2026-12-02", "clear", "closed_no_match")]);
  assert.equal(later.state, "finding", "an unresolved finding is not hidden by a later clean screening");
  assert.equal(later.latest.id, "b");
  assert.deepEqual(ownScreenings([client, s("a", "2026-12-01", "review", "unreviewed")]).map(x => x.id), ["c"]);
});

test("the client file offers Screen on each relationship and the screening page reads the link", async () => {
  const [workspace, panels, screening] = await Promise.all(["../app/workspace/page.tsx", "../app/workspace/ClientPanels.tsx", "../app/screening/page.tsx"].map(path => readFile(new URL(path, import.meta.url), "utf8")));
  assert.match(workspace, /relatedPartyScreeningHref\(client,/);
  assert.match(panels, /name="party_type"/);
  assert.match(screening, /relatedPartyFromSearch\(/);
});
