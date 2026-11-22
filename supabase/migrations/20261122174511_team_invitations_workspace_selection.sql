-- Invitations grant access only after an authenticated, verified-email acceptance.
-- Private workspace preferences are selections, never authorization claims.
create table public.workspace_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 organisation_id uuid not null references public.organisations(id) on delete cascade
);
alter table public.workspace_preferences enable row level security;
create policy workspace_preference_self on public.workspace_preferences for select to authenticated using(user_id=(select auth.uid()));
grant select on public.workspace_preferences to authenticated;
grant all on public.workspace_preferences to service_role;

create table public.team_invitations (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 email text not null check(email=lower(trim(email)) and length(email)<=254),
 role text not null check(role in ('admin','reviewer','member')),
 invited_by uuid not null references auth.users(id),
 status text not null default 'pending' check(status in ('pending','accepted','revoked')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days',
 accepted_by uuid references auth.users(id), accepted_at timestamptz,
 delivery_status text not null default 'not_sent' check(delivery_status in ('not_sent','sent','failed'))
);
create index team_invitations_org_idx on public.team_invitations(organisation_id,created_at desc);
create unique index team_invitations_pending_email_idx on public.team_invitations(organisation_id,email) where status='pending';
alter table public.team_invitations enable row level security;
revoke all on public.team_invitations from anon,authenticated;
grant all on public.team_invitations to service_role;

create or replace function public.current_workspace_membership()
returns table(organisation_id uuid,role text)
language sql stable security invoker set search_path='' as $$
 select m.organisation_id,m.role from public.organisation_members m
 left join public.workspace_preferences p on p.user_id=m.user_id
 where m.user_id=(select auth.uid()) and m.status='active'
 order by (m.organisation_id=p.organisation_id) desc nulls last,m.joined_at,m.organisation_id limit 1;
$$;
revoke all on function public.current_workspace_membership() from public,anon;
grant execute on function public.current_workspace_membership() to authenticated;

create or replace function private.team_workspace_action(p_actor uuid,p_org uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_role text; target_role text; inv public.team_invitations; verified_email text; created_id uuid; target_id uuid;
begin
 -- The row lock serializes invitation acceptance, removal and role changes.
 if p_action='accept' then
   select * into inv from public.team_invitations where id=(p_data->>'invitation_id')::uuid for update;
   if not found or inv.status<>'pending' or inv.expires_at<=now() then raise exception 'This invitation is no longer available.';end if;
   select lower(email) into verified_email from auth.users where id=p_actor and email_confirmed_at is not null;
   if verified_email is null or verified_email<>inv.email then raise exception 'Sign in with the verified email address that received this invitation.';end if;
   select role into actor_role from public.organisation_members where organisation_id=inv.organisation_id and user_id=inv.invited_by and status='active' for update;
   if actor_role not in ('owner','admin') or actor_role is null or (inv.role='admin' and actor_role<>'owner') then raise exception 'The inviter no longer has permission. Ask for a new invitation.';end if;
   if p_data->>'terms_version' is distinct from '2026-11-22' then raise exception 'Accept the current terms before joining.';end if;
   if exists(select 1 from public.organisation_members where organisation_id=inv.organisation_id and user_id=p_actor and role='owner') then raise exception 'You already own this workspace.';end if;
   insert into public.organisation_members(organisation_id,user_id,role,status) values(inv.organisation_id,p_actor,inv.role,'active')
    on conflict(organisation_id,user_id) do update set role=excluded.role,status='active';
   insert into public.workspace_preferences values(p_actor,inv.organisation_id) on conflict(user_id) do update set organisation_id=excluded.organisation_id;
   update public.team_invitations set status='accepted',accepted_by=p_actor,accepted_at=now() where id=inv.id;
   insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata) values(inv.organisation_id,p_actor,'workspace.invitation_accepted','organisation_member',p_actor,jsonb_build_object('invitation_id',inv.id,'role',inv.role,'terms_version','2026-11-22'));
   return jsonb_build_object('ok',true,'organisation_id',inv.organisation_id);
 end if;
 select role into actor_role from public.organisation_members where organisation_id=p_org and user_id=p_actor and status='active' for update;
 if actor_role is null then raise exception 'Workspace access denied.';end if;
 if p_action='switch' then
   insert into public.workspace_preferences values(p_actor,p_org) on conflict(user_id) do update set organisation_id=excluded.organisation_id;
   return jsonb_build_object('ok',true);
 end if;
 if actor_role not in ('owner','admin') then raise exception 'Owner or admin access required.';end if;
 if p_action='invite' then
   if p_data->>'role' not in ('admin','reviewer','member') or p_data->>'role' is null then raise exception 'Choose a valid role.';end if;
   if p_data->>'role'='admin' and actor_role<>'owner' then raise exception 'Only the owner can appoint an admin.';end if;
   verified_email:=lower(trim(p_data->>'email'));
   if verified_email is null or length(verified_email)>254 or verified_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid email address.';end if;
   if exists(select 1 from public.organisation_members m join auth.users u on u.id=m.user_id where m.organisation_id=p_org and m.status='active' and lower(u.email)=verified_email) then raise exception 'This person is already an active member.';end if;
   if exists(select 1 from public.team_invitations where organisation_id=p_org and created_at>now()-interval '1 hour' group by organisation_id having count(*)>=20) then raise exception 'Invitation limit reached. Try again later.';end if;
   update public.team_invitations set status='revoked' where organisation_id=p_org and email=verified_email and status='pending';
   insert into public.team_invitations(organisation_id,email,role,invited_by) values(p_org,verified_email,p_data->>'role',p_actor) returning id into created_id;
   insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata) values(p_org,p_actor,'workspace.invitation_created','team_invitation',created_id,jsonb_build_object('role',p_data->>'role'));
   return jsonb_build_object('id',created_id);
 elsif p_action='revoke' then
   select * into inv from public.team_invitations where id=(p_data->>'invitation_id')::uuid and organisation_id=p_org for update;
   if not found or inv.status<>'pending' then raise exception 'This invitation is no longer pending.';end if;
   if actor_role<>'owner' and inv.role='admin' then raise exception 'Only the owner can revoke an admin invitation.';end if;
   update public.team_invitations set status='revoked' where id=inv.id;
   insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id) values(p_org,p_actor,'workspace.invitation_revoked','team_invitation',inv.id);
   return jsonb_build_object('ok',true);
 elsif p_action in ('role','remove') then
   target_id:=(p_data->>'user_id')::uuid;
   select role into target_role from public.organisation_members where organisation_id=p_org and user_id=target_id and status='active' for update;
   if target_role is null or target_role='owner' or target_id=p_actor then raise exception 'You cannot change your own membership or the workspace owner.';end if;
   if actor_role<>'owner' and (target_role='admin' or p_data->>'role'='admin') then raise exception 'Only the owner can manage admins.';end if;
   if p_action='role' then
    if p_data->>'role' not in ('admin','reviewer','member') or p_data->>'role' is null then raise exception 'Choose a valid role.';end if;
    update public.organisation_members set role=p_data->>'role' where organisation_id=p_org and user_id=target_id;
   else
    update public.organisation_members set status='suspended' where organisation_id=p_org and user_id=target_id;
    update public.team_invitations set status='revoked' where organisation_id=p_org and status='pending' and email=(select lower(email) from auth.users where id=target_id);
   end if;
   insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata) values(p_org,p_actor,case when p_action='role' then 'workspace.member_role_updated' else 'workspace.member_removed' end,'organisation_member',target_id,jsonb_build_object('previous_role',target_role,'role',p_data->>'role'));
   return jsonb_build_object('ok',true);
 end if;
 raise exception 'Unknown team action.';
end;
$$;
revoke all on function private.team_workspace_action(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.team_workspace_action(uuid,uuid,text,jsonb) to service_role;
create or replace function public.team_workspace_action(p_actor uuid,p_org uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$select private.team_workspace_action(p_actor,p_org,p_action,p_data);$$;
revoke all on function public.team_workspace_action(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.team_workspace_action(uuid,uuid,text,jsonb) to service_role;
