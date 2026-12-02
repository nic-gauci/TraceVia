import assert from "node:assert/strict";
import test from "node:test";
import { fullDatabase } from "./helpers/database.mjs";

// KYC: screenings of a client's owners, directors and connected businesses belong in the client
// file, and the client cannot be approved until each of them has a complete, resolved screening.

const ASSESSOR = "00000000-0000-4000-8000-000000000011", APPROVER = "00000000-0000-4000-8000-000000000012";

async function setup() {
  const db = await fullDatabase();
  for (const [id, n] of [[ASSESSOR, 1], [APPROVER, 2]]) await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, `party${n}@example.invalid`]);
  const org = (await db.query("select organisation_id from public.organisation_members where user_id=$1", [ASSESSOR])).rows[0].organisation_id;
  await db.query("delete from public.organisation_members where user_id=$1", [APPROVER]);
  await db.query("insert into public.organisation_members(organisation_id,user_id,role) values($1,$2,'admin')", [org, APPROVER]);

  let client = null;
  const mutate = async (actor, action, data, clientId = client?.id) => {
    const { rows } = await db.query("select public.client_workspace_mutate($1,$2,$3,$4,$5::jsonb,$6) as c", [actor, org, clientId ?? null, action, JSON.stringify(data), client && clientId === client.id ? client.version : null]);
    if (!clientId || clientId === client?.id) client = rows[0].c;
    return rows[0].c;
  };
  const screening = async (subjectType, reviewStatus, minutesAgo, riskState = "review") =>
    (await db.query("insert into public.screenings(case_reference,organisation_id,subject_name,subject_type,risk_state,checked_at,review_status) values('QA-'||gen_random_uuid(),$1,'Synthetic subject',$2,$3,now()-make_interval(mins=>$4),$5) returning id", [org, subjectType, riskState, minutesAgo, reviewStatus])).rows[0].id;
  const relationship = async (title, relationshipName, partyType) => {
    await mutate(ASSESSOR, "item", { kind: "relationship", title, payload: { relationship: relationshipName, ...(partyType ? { party_type: partyType } : {}) } });
    return (await db.query("select id from public.client_items where client_id=$1 and kind='relationship' and title=$2", [client.id, title])).rows[0].id;
  };
  const approve = () => mutate(APPROVER, "stage", { stage: "approved", notes: "Synthetic approval after the review." });

  // A business client with everything approval needs except connected-party screenings.
  await mutate(ASSESSOR, "create", { name: "Synthetic Trading Ltd", subject_type: "business", country: "Malta", next_review: "2030-01-01", details: { purpose: "Synthetic test only" } });
  await mutate(ASSESSOR, "document", { name: "qa.pdf", path: "qa/doc", category: "Test", mime_type: "application/pdf", size: 100, sha256: "a".repeat(64) });
  await mutate(ASSESSOR, "item", { kind: "assessment", title: "Assessment", payload: { score: 30, notes: "Synthetic assessment for the test." } });
  await mutate(ASSESSOR, "link", { screening_id: await screening("business", "false_positive", 60) });
  return { db, org, mutate, screening, relationship, approve, client: () => client };
}

test("without relationships, approval works as before", async () => {
  const { approve } = await setup();
  assert.equal((await approve()).stage, "approved");
});

test("each recorded owner or director needs a complete, resolved screening before approval", async () => {
  const { mutate, screening, relationship, approve } = await setup();
  const owner = await relationship("Synthetic Owner", "Beneficial owner", "person");
  await assert.rejects(approve(), /Screen every connected person and business/, "an unscreened owner blocks approval");

  const pending = await screening("person", "unreviewed", 30);
  await mutate(ASSESSOR, "link", { screening_id: pending, party_item_id: owner });
  await assert.rejects(approve(), /Screen every connected person and business/, "an unreviewed owner screening blocks approval");

  await mutate(ASSESSOR, "link", { screening_id: await screening("person", "false_positive", 20, "incomplete"), party_item_id: owner });
  await assert.rejects(approve(), /Screen every connected person and business/, "an incomplete owner screening blocks approval");

  await mutate(ASSESSOR, "link", { screening_id: await screening("person", "closed_no_match", 10), party_item_id: owner });
  assert.equal((await approve()).stage, "approved");
});

test("a confirmed finding on an owner blocks approval even when a later owner screening is clean", async () => {
  const { mutate, screening, relationship, approve } = await setup();
  const owner = await relationship("Synthetic Owner", "Director", "person");
  await mutate(ASSESSOR, "link", { screening_id: await screening("person", "confirmed_match", 30), party_item_id: owner });
  await mutate(ASSESSOR, "link", { screening_id: await screening("person", "false_positive", 10), party_item_id: owner });
  await assert.rejects(approve(), /Resolve outstanding findings/);
});

test("a clean owner screening cannot stand in for the client's own unreviewed screening", async () => {
  const { mutate, screening, relationship, approve } = await setup();
  await mutate(ASSESSOR, "link", { screening_id: await screening("business", "unreviewed", 40) });
  const owner = await relationship("Synthetic Owner", "Beneficial owner", "person");
  await mutate(ASSESSOR, "link", { screening_id: await screening("person", "false_positive", 5), party_item_id: owner });
  await assert.rejects(approve(), /Link a complete screening with a resolved human review/);
});

test("a party screening must match the party's type and belong to this client's relationships", async () => {
  const { db, org, mutate, screening, relationship, client } = await setup();
  const shareholder = await relationship("Synthetic Holdings Ltd", "Shareholder", "business");
  await assert.rejects(mutate(ASSESSOR, "link", { screening_id: await screening("person", "unreviewed", 5), party_item_id: shareholder }), /connected party's type/);
  await mutate(ASSESSOR, "link", { screening_id: await screening("business", "unreviewed", 5), party_item_id: shareholder });

  const legacy = await relationship("Synthetic Group Ltd", "Related organisation");
  await mutate(ASSESSOR, "link", { screening_id: await screening("business", "unreviewed", 5), party_item_id: legacy });

  const note = (await db.query("select id from public.client_items where client_id=$1 and kind='assessment'", [client().id])).rows[0].id;
  await assert.rejects(mutate(ASSESSOR, "link", { screening_id: await screening("person", "unreviewed", 5), party_item_id: note }), /connected person or business recorded on this client/);

  const otherClient = (await db.query("insert into public.clients(organisation_id,name,subject_type) values($1,'Other client','person') returning id", [org])).rows[0].id;
  const foreign = (await db.query("insert into public.client_items(client_id,organisation_id,kind,title,payload) values($1,$2,'relationship','Other owner','{\"relationship\":\"Director\"}') returning id", [otherClient, org])).rows[0].id;
  await assert.rejects(mutate(ASSESSOR, "link", { screening_id: await screening("person", "unreviewed", 5), party_item_id: foreign }), /connected person or business recorded on this client/);

  const linked = (await db.query("select count(*)::int n from public.client_screenings where client_id=$1 and party_item_id is not null", [client().id])).rows[0].n;
  assert.equal(linked, 2);
});

test("adding a relationship to an approved client sends it back for review, and an owner's review change reopens it", async () => {
  const { db, mutate, screening, relationship, approve, client } = await setup();
  const owner = await relationship("Synthetic Owner", "Beneficial owner", "person");
  const ownerScreening = await screening("person", "false_positive", 5);
  await mutate(ASSESSOR, "link", { screening_id: ownerScreening, party_item_id: owner });
  await approve();
  await db.query("update public.screenings set review_status='escalated' where id=$1", [ownerScreening]);
  assert.equal((await db.query("select stage from public.clients where id=$1", [client().id])).rows[0].stage, "in_review");
});
