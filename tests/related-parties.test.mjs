import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { relatedPartyFromSearch, relatedPartyScreeningHref, relationshipPartyType, validateItem } from "../app/lib/clients.ts";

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

test("the screening link carries the party, its role and the client's reference, and reads back the same", () => {
  const client = { id: "cl-1", name: "Valletta Marine Supplies Ltd", reference: "VMS-001" };
  const owner = { kind: "relationship", title: "Maria Borg & Co", payload: { relationship: "Beneficial owner", party_type: "person", ownership: 60 } };
  const href = relatedPartyScreeningHref(client, owner);
  assert.ok(href.startsWith("/screening?"));
  assert.ok(!new URLSearchParams(href.split("?")[1]).has("client"), "a party screening must not link to the client file");
  const party = relatedPartyFromSearch(new URLSearchParams(href.split("?")[1]));
  assert.deepEqual(party, { name: "Maria Borg & Co", subjectType: "person", reference: "VMS-001", purpose: "Beneficial owner of Valletta Marine Supplies Ltd", clientName: "Valletta Marine Supplies Ltd", role: "Beneficial owner" });
});

test("hand-edited or partial links are ignored or cleaned", () => {
  assert.equal(relatedPartyFromSearch(new URLSearchParams("")), null);
  assert.equal(relatedPartyFromSearch(new URLSearchParams("party=%20")), null);
  const odd = relatedPartyFromSearch(new URLSearchParams(`party=${"x".repeat(300)}&partyType=robot&reference=${"r".repeat(200)}`));
  assert.equal(odd.subjectType, "person");
  assert.equal(odd.name.length, 120, "names are capped at the screening limit");
  assert.equal(odd.reference.length, 120);
  assert.equal(odd.purpose, "");
});

test("the client file offers Screen on each relationship and the screening page reads the link", async () => {
  const [workspace, panels, screening] = await Promise.all(["../app/workspace/page.tsx", "../app/workspace/ClientPanels.tsx", "../app/screening/page.tsx"].map(path => readFile(new URL(path, import.meta.url), "utf8")));
  assert.match(workspace, /relatedPartyScreeningHref\(client,/);
  assert.match(panels, /name="party_type"/);
  assert.match(screening, /relatedPartyFromSearch\(/);
});
