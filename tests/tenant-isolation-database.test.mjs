import assert from "node:assert/strict";
import test from "node:test";
import { fullDatabase } from "./helpers/database.mjs";

// Launch gate: two-tenant isolation. Two workspaces, every migration applied, then each table read
// and written as a signed-in member of the other workspace, the way the browser's Supabase client
// would. Tables that hold an organisation_id are found automatically, so new ones are covered.

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A_OWNER = id(1), A_ADMIN = id(2), A_REVIEWER = id(3), B_OWNER = id(4), OUTSIDER = id(5);

async function seeded() {
  const db = await fullDatabase();
  for (const [user, n] of [[A_OWNER, 1], [A_ADMIN, 2], [A_REVIEWER, 3], [B_OWNER, 4], [OUTSIDER, 5]])
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [user, `user${n}@example.invalid`]);
  const orgOf = async user => (await db.query("select organisation_id from public.organisation_members where user_id=$1 and role='owner'", [user])).rows[0].organisation_id;
  const A = await orgOf(A_OWNER), B = await orgOf(B_OWNER);
  await db.query("delete from public.organisation_members where user_id = any($1)", [[A_ADMIN, A_REVIEWER]]);
  await db.query("insert into public.organisation_members(organisation_id,user_id,role) values($1,$2,'admin'),($1,$3,'reviewer')", [A, A_ADMIN, A_REVIEWER]);

  for (const [org, user, tag] of [[A, A_OWNER, "a"], [B, B_OWNER, "b"]]) {
    const screening = (await db.query("insert into public.screenings(case_reference,organisation_id,created_by,subject_name,subject_type,risk_state,checked_at) values($1,$2,$3,'Synthetic subject','person','review',now()) returning id", [`QA-${tag}`, org, user])).rows[0].id;
    await db.query("insert into public.reports(screening_id,organisation_id,generated_by) values($1,$2,$3)", [screening, org, user]);
    await db.query("insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type) values($1,$2,'qa.event','organisation')", [org, user]);
    await db.query("insert into public.credit_ledger(organisation_id,user_id,amount,entry_type,external_reference) values($1,$2,5,'purchase',$3)", [org, user, `qa:${tag}`]);
    const client = (await db.query("insert into public.clients(organisation_id,name,subject_type) values($1,'Synthetic client','person') returning id", [org])).rows[0].id;
    await db.query("insert into public.client_items(client_id,organisation_id,kind,title) values($1,$2,'task','Synthetic task')", [client, org]);
    await db.query("insert into public.client_documents(client_id,organisation_id,name,path,category,mime_type,size,sha256) values($1,$2,'qa.pdf',$3,'Test','application/pdf',100,$4)", [client, org, `qa/${tag}`, "a".repeat(64)]);
    await db.query("insert into public.client_screenings(screening_id,client_id,organisation_id) values($1,$2,$3)", [screening, client, org]);
    await db.query("insert into public.client_templates(organisation_id,name) values($1,'Synthetic template')", [org]);
    await db.query("insert into public.client_retention(client_id,organisation_id) values($1,$2)", [client, org]);
    await db.query("insert into public.team_invitations(organisation_id,email,role,invited_by) values($1,$2,'member',$3)", [org, `invite-${tag}@example.invalid`, user]);
    await db.query("insert into public.data_deletion_requests(organisation_id,requested_by) values($1,$2)", [org, user]);
    await db.query("insert into public.billing_customers(organisation_id,stripe_customer_id) values($1,$2) on conflict do nothing", [org, `cus_${tag}`]);
    await db.query("insert into public.compliance_settings(organisation_id) values($1) on conflict do nothing", [org]);
    await db.query("insert into public.workspace_preferences(user_id,organisation_id) values($1,$2) on conflict do nothing", [user, org]);
  }

  /** Runs fn as a signed-in user (or anon when user is null), as PostgREST does, then resets. */
  const as = async (user, fn) => {
    await db.exec(user ? "set role authenticated" : "set role anon");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user || ""]);
    try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub','',false)"); }
  };
  return { db, A, B, as };
}

test("every public table has row-level security", async () => {
  const { db } = await seeded();
  const { rows } = await db.query("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity");
  assert.deepEqual(rows.map(r => r.relname), []);
});

test("a member of one workspace cannot read any row of another", async () => {
  const { db, A, B, as } = await seeded();
  const tables = (await db.query("select table_name from information_schema.columns where table_schema='public' and column_name='organisation_id' order by 1")).rows.map(r => r.table_name);
  assert.ok(tables.length >= 15, `expected the workspace tables, found ${tables.join(", ")}`);
  for (const table of tables) {
    const seededB = (await db.query(`select count(*)::int n from public.${table} where organisation_id=$1`, [B])).rows[0].n;
    assert.ok(seededB > 0, `${table} has no row for workspace B, so the test would prove nothing`);
    const leaked = await as(A_OWNER, async () => {
      try { return (await db.query(`select count(*)::int n from public.${table} where organisation_id=$1`, [B])).rows[0].n; }
      catch (error) { if (/permission denied/.test(error.message)) return 0; throw error; }
    });
    assert.equal(leaked, 0, `${table}: workspace A's owner can see workspace B's rows`);
  }
  await as(A_OWNER, async () => {
    assert.equal((await db.query("select count(*)::int n from public.organisations where id=$1", [B])).rows[0].n, 0);
    assert.equal((await db.query("select count(*)::int n from public.profiles where id=$1", [B_OWNER])).rows[0].n, 0);
    assert.ok((await db.query("select count(*)::int n from public.screenings where organisation_id=$1", [A])).rows[0].n > 0, "members still see their own workspace");
  });
});

test("a user outside both workspaces, and anonymous visitors, see no workspace data", async () => {
  const { db, as } = await seeded();
  for (const user of [OUTSIDER, null]) {
    for (const table of ["screenings", "clients", "client_documents", "credit_ledger", "audit_events", "organisation_members"]) {
      const seen = await as(user, async () => {
        try { return (await db.query(`select count(*)::int n from public.${table} where organisation_id <> (select organisation_id from public.organisation_members where user_id=$1 limit 1)`, [OUTSIDER])).rows[0].n; }
        catch (error) { if (/permission denied/.test(error.message)) return 0; throw error; }
      });
      assert.equal(seen, 0, `${table} visible to ${user ? "an outsider" : "anon"}`);
    }
  }
});

test("a member cannot write into another workspace", async () => {
  const { db, B, as } = await seeded();
  await as(A_OWNER, async () => {
    await assert.rejects(db.query("insert into public.screenings(case_reference,organisation_id,subject_name,subject_type,risk_state,checked_at) values('QA-x',$1,'Planted','person','clear',now())", [B]), /permission denied|row-level security/);
    await assert.rejects(db.query("insert into public.credit_ledger(organisation_id,amount,entry_type) values($1,1000,'purchase')", [B]), /permission denied|row-level security/);
    await assert.rejects(db.query("insert into public.organisation_members(organisation_id,user_id,role) values($1,$2,'owner')", [B, A_OWNER]), /permission denied|row-level security/);
    const renamed = await db.query("update public.organisations set name='Taken over' where id=$1", [B]);
    assert.equal(renamed.affectedRows ?? 0, 0);
  });
  assert.equal((await db.query("select name from public.organisations where id=$1", [B])).rows[0].name === "Taken over", false);
});

test("team changes go only through the audited team function, so an admin cannot take over the workspace", async () => {
  const { db, A, as } = await seeded();
  await as(A_ADMIN, async () => {
    await assert.rejects(db.query("insert into public.organisation_members(organisation_id,user_id,role) values($1,$2,'owner')", [A, OUTSIDER]), /permission denied/, "an admin added a second owner");
    await assert.rejects(db.query("update public.organisation_members set role='member' where organisation_id=$1 and user_id=$2", [A, A_OWNER]), /permission denied/, "an admin demoted the owner");
    await assert.rejects(db.query("update public.organisation_members set role='owner' where organisation_id=$1 and user_id=$2", [A, A_ADMIN]), /permission denied/, "an admin promoted themselves");
    await assert.rejects(db.query("delete from public.organisation_members where organisation_id=$1 and user_id=$2", [A, A_REVIEWER]), /permission denied/, "an admin removed a member without the audit trail");
  });
  const roles = (await db.query("select user_id,role from public.organisation_members where organisation_id=$1 order by user_id", [A])).rows;
  assert.deepEqual(roles, [{ user_id: A_OWNER, role: "owner" }, { user_id: A_ADMIN, role: "admin" }, { user_id: A_REVIEWER, role: "reviewer" }]);
});

test("a screening's outcome changes only through the audited review function", async () => {
  const { db, A, as } = await seeded();
  for (const user of [A_REVIEWER, A_OWNER]) {
    await as(user, async () => {
      await assert.rejects(db.query("update public.screenings set risk_state='clear', review_notes='Changed directly' where organisation_id=$1", [A]), /permission denied/);
    });
  }
  assert.equal((await db.query("select risk_state from public.screenings where organisation_id=$1", [A])).rows[0].risk_state, "review");
});

test("the settings the account page saves directly still work for the right roles", async () => {
  const { db, A, B, as } = await seeded();
  await as(A_OWNER, async () => {
    await db.query("update public.profiles set first_name='Synthetic' where id=$1", [A_OWNER]);
    await db.query("update public.organisations set name='Renamed workspace' where id=$1", [A]);
    await db.query("update public.compliance_settings set retention_months=72 where organisation_id=$1", [A]);
    await db.query("insert into public.data_deletion_requests(organisation_id,requested_by,request_type) values($1,$2,'access')", [A, A_OWNER]);
    await assert.rejects(db.query("insert into public.data_deletion_requests(organisation_id,requested_by,request_type) values($1,$2,'access')", [B, A_OWNER]), /row-level security/);
  });
  assert.equal((await db.query("select name from public.organisations where id=$1", [A])).rows[0].name, "Renamed workspace");
  assert.equal((await db.query("select retention_months from public.compliance_settings where organisation_id=$1", [A])).rows[0].retention_months, 72);
  await as(A_REVIEWER, async () => {
    const changed = await db.query("update public.compliance_settings set retention_months=12 where organisation_id=$1", [A]);
    assert.equal(changed.affectedRows ?? 0, 0, "a reviewer cannot change retention");
  });
});
