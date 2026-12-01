-- Signed-in users could write two tables directly through the Supabase API, bypassing the server
-- functions that enforce the rules and write the audit trail. The app never used either path.
--
-- 1. organisation_members: an admin could insert a second owner, demote the owner, promote
--    themselves or remove members. Team changes now go only through team_workspace_action
--    (owner-only rules, audit events), called by the server.
-- 2. screenings: a reviewer could change risk_state, status or review notes without the audited
--    review function (update_screening_review_v3, called by /api/reviews).
--
-- Reads are unchanged. tests/tenant-isolation-database.test.mjs covers both.

drop policy if exists organisation_members_insert_admin on public.organisation_members;
drop policy if exists organisation_members_update_admin on public.organisation_members;
drop policy if exists organisation_members_delete_admin on public.organisation_members;
revoke insert, update, delete on public.organisation_members from anon, authenticated;

drop policy if exists screenings_update_reviewer on public.screenings;
revoke insert, update, delete on public.screenings from anon, authenticated;
