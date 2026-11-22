-- This migration previews eligibility only. It contains no DELETE or purge scheduler.
create table public.client_retention (
 client_id uuid primary key,
 organisation_id uuid not null,
 relationship_ended_on date,
 legal_hold boolean not null default false,
 hold_reason text not null default '',
 updated_by uuid references auth.users(id),
 updated_at timestamptz not null default now(),
 foreign key(client_id,organisation_id) references public.clients(id,organisation_id) on delete restrict,
 check (not legal_hold or length(trim(hold_reason))>=10)
);
alter table public.client_retention enable row level security;
create policy client_retention_read on public.client_retention for select to authenticated using ((select private.has_org_role(organisation_id,array['owner','admin'])));
grant select on public.client_retention to authenticated;
grant all on public.client_retention to service_role;

create or replace function public.retention_preview(p_org uuid)
returns table(client_id uuid,name text,stage text,relationship_ended_on date,eligible_on date,blocked_reason text)
language sql stable security invoker set search_path='' as $$
 select c.id,c.name,c.stage,r.relationship_ended_on,
  (greatest(r.relationship_ended_on,c.updated_at::date)+make_interval(months=>s.retention_months))::date,
  case when c.stage<>'archived' then 'Client is active'
   when coalesce(s.legal_hold,false) or coalesce(r.legal_hold,false) then 'Legal hold'
   when r.relationship_ended_on is null then 'Relationship-end date not recorded'
   when exists(select 1 from public.client_items i where i.client_id=c.id and i.kind in ('task','request') and i.status='open') then 'Open follow-ups remain'
   when exists(select 1 from public.client_screenings l join public.screenings sc on sc.id=l.screening_id where l.client_id=c.id and coalesce(sc.review_status,'unreviewed') not in ('false_positive','closed_no_match')) then 'Linked screening needs review'
   when (greatest(r.relationship_ended_on,c.updated_at::date)+make_interval(months=>s.retention_months))::date>current_date then 'Retention period has not elapsed'
   else 'Eligible for policy review' end
 from public.clients c join public.compliance_settings s on s.organisation_id=c.organisation_id
 left join public.client_retention r on r.client_id=c.id
 where c.organisation_id=p_org and (select private.has_org_role(p_org,array['owner','admin']))
 order by c.name,c.id limit 500;
$$;
revoke all on function public.retention_preview(uuid) from public,anon;
grant execute on function public.retention_preview(uuid) to authenticated;

create or replace function public.set_client_retention(p_actor uuid,p_org uuid,p_client uuid,p_ended_on date,p_hold boolean,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.organisation_members where organisation_id=p_org and user_id=p_actor and status='active' and role in ('owner','admin')) then raise exception 'Owner or admin access required.';end if;
 perform 1 from public.clients where id=p_client and organisation_id=p_org for update;
 if not found then raise exception 'Client not found.';end if;
 if p_ended_on>current_date then raise exception 'Relationship-end date cannot be in the future.';end if;
 if p_hold is null then raise exception 'Choose a legal-hold setting.';end if;
 if p_hold and length(trim(coalesce(p_reason,'')))<10 then raise exception 'Explain the legal hold in at least 10 characters.';end if;
 insert into public.client_retention(client_id,organisation_id,relationship_ended_on,legal_hold,hold_reason,updated_by)
 values(p_client,p_org,p_ended_on,p_hold,left(coalesce(p_reason,''),1000),p_actor)
 on conflict(client_id) do update set relationship_ended_on=excluded.relationship_ended_on,legal_hold=excluded.legal_hold,hold_reason=excluded.hold_reason,updated_by=p_actor,updated_at=now();
 insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata)
 values(p_org,p_actor,'client.retention_updated','client',p_client,jsonb_build_object('legal_hold',p_hold,'relationship_end_recorded',p_ended_on is not null));
end;
$$;
revoke all on function public.set_client_retention(uuid,uuid,uuid,date,boolean,text) from public,anon,authenticated;
grant execute on function public.set_client_retention(uuid,uuid,uuid,date,boolean,text) to service_role;
