-- Screenings of a client's connected people and businesses (beneficial owners, directors,
-- shareholders, related organisations) now belong in the client file.
--
-- * client_screenings.party_item_id names the relationship a screening is for; null means the
--   client itself.
-- * Linking checks that the relationship belongs to the client and that the screening's subject
--   type matches the party (person or business).
-- * Approval needs the client's latest own screening complete and resolved (unchanged, but party
--   screenings no longer count as the client's own), and the latest screening of every recorded
--   relationship complete and resolved. Unresolved findings on any linked screening still block
--   approval. Clients approved before this keep their stage until they next change.
-- * A client's type can still not change once its own screenings are linked; party screenings no
--   longer block that.
--
-- tests/party-screenings-database.test.mjs covers these rules.

alter table public.client_screenings add column party_item_id uuid references public.client_items(id) on delete restrict;
create index client_screenings_party_idx on public.client_screenings(client_id,party_item_id);

-- Person or business for a relationship. Entries saved before the type existed count as people,
-- except related organisations (matches relationshipPartyType in app/lib/clients.ts).
create function private.relationship_party_type(payload jsonb) returns text language sql immutable set search_path='' as $$
  select case when payload->>'party_type' in ('person','business') then payload->>'party_type'
              when payload->>'relationship'='Related organisation' then 'business' else 'person' end
$$;
revoke all on function private.relationship_party_type(jsonb) from public,anon,authenticated;

create or replace function public.client_workspace_mutate(
 p_actor uuid,p_org uuid,p_client uuid,p_action text,p_data jsonb default '{}',p_version integer default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.clients; member_role text; item_id uuid; assessment_actor uuid; screening public.screenings; result jsonb; party_id uuid; party_type text;
begin
 select role into member_role from public.organisation_members where organisation_id=p_org and user_id=p_actor and status='active';
 if p_actor is null or member_role is null or member_role not in ('owner','admin','reviewer') then raise exception 'Client workspace access denied'; end if;
 if jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>30000 then raise exception 'Invalid payload'; end if;
 if p_action='create' then
   insert into public.clients(organisation_id,name,subject_type,reference,country,email,next_review,details)
   values(p_org,p_data->>'name',p_data->>'subject_type',coalesce(p_data->>'reference',''),coalesce(p_data->>'country',''),coalesce(p_data->>'email',''),nullif(p_data->>'next_review','')::date,coalesce(p_data->'details','{}')) returning * into c;
 else
   select * into c from public.clients where id=p_client and organisation_id=p_org for update;
   if c.id is null then raise exception 'Client workspace access denied'; end if;
   if p_version is null or p_version<>c.version then raise exception 'This client changed. Reload before saving.'; end if;
   if p_action='update' then
     update public.clients set name=p_data->>'name',subject_type=p_data->>'subject_type',reference=coalesce(p_data->>'reference',''),country=coalesce(p_data->>'country',''),email=coalesce(p_data->>'email',''),next_review=nullif(p_data->>'next_review','')::date,details=coalesce(p_data->'details','{}'),stage=case when stage='approved' then 'in_review' else stage end where id=c.id;
   elsif p_action='stage' then
     if length(trim(coalesce(p_data->>'notes','')))<20 then raise exception 'Explain the decision in at least 20 characters'; end if;
     if p_data->>'stage' not in ('onboarding','in_review','approved','rejected','archived') then raise exception 'Invalid stage'; end if;
     if p_data->>'stage' in ('approved','rejected','archived') and member_role not in ('owner','admin') then raise exception 'Owner or admin approval required'; end if;
     if p_data->>'stage'='approved' then
       if c.country='' or coalesce(c.details->>'purpose','')='' or c.next_review is null then raise exception 'Complete country, relationship purpose and next review date before approval'; end if;
       if exists(select 1 from public.client_items where client_id=c.id and kind in ('task','request') and status='open') then raise exception 'Complete all open tasks and document requests before approval'; end if;
       if not exists(select 1 from public.client_documents where client_id=c.id and (expires_at is null or expires_at>=current_date)) then raise exception 'Add current supporting documentation before approval'; end if;
       select created_by into assessment_actor from public.client_items where client_id=c.id and kind='assessment' order by created_at desc,id desc limit 1;
       if assessment_actor is null then raise exception 'Record a risk assessment before approval'; end if;
       if assessment_actor=p_actor then raise exception 'A different owner or admin must approve the assessor''s decision'; end if;
       select s.* into screening from public.screenings s join public.client_screenings l on l.screening_id=s.id where l.client_id=c.id and l.party_item_id is null order by s.checked_at desc limit 1;
       if screening.id is null or screening.risk_state='incomplete' or screening.review_status not in ('false_positive','closed_no_match') then raise exception 'Link a complete screening with a resolved human review before approval'; end if;
     end if;
     update public.clients set stage=p_data->>'stage' where id=c.id;
     insert into public.client_items(client_id,organisation_id,kind,title,status,payload,created_by) values(c.id,p_org,'note','Lifecycle decision: '||(p_data->>'stage'),'complete',jsonb_build_object('notes',p_data->>'notes','previous_stage',c.stage),p_actor);
   elsif p_action='item' then
     if p_data->>'assigned_to' is not null and not exists(select 1 from public.organisation_members where organisation_id=p_org and user_id=(p_data->>'assigned_to')::uuid and status='active') then raise exception 'Assignee must belong to this workspace'; end if;
     insert into public.client_items(client_id,organisation_id,kind,title,due_at,assigned_to,payload,created_by,status)
     values(c.id,p_org,p_data->>'kind',p_data->>'title',nullif(p_data->>'due_at','')::date,(p_data->>'assigned_to')::uuid,coalesce(p_data->'payload','{}'),p_actor,case when p_data->>'kind' in ('task','request') then 'open' else 'complete' end) returning id into item_id;
     if c.stage='approved' then update public.clients set stage='in_review' where id=c.id; end if;
   elsif p_action='item_status' then
     if p_data->>'status' not in ('open','complete') then raise exception 'Invalid task status'; end if;
     update public.client_items set status=p_data->>'status' where id=(p_data->>'item_id')::uuid and client_id=c.id and kind in ('task','request') returning id into item_id;
     if item_id is null then raise exception 'Task not found'; end if;
     if p_data->>'status'='open' and c.stage='approved' then update public.clients set stage='in_review' where id=c.id; end if;
   elsif p_action='link' then
     select * into screening from public.screenings where id=(p_data->>'screening_id')::uuid and organisation_id=p_org;
     party_id:=nullif(p_data->>'party_item_id','')::uuid;
     if party_id is null then
       if screening.id is null or screening.subject_type<>c.subject_type then raise exception 'Select a screening for this workspace and client type'; end if;
     else
       select private.relationship_party_type(r.payload) into party_type from public.client_items r where r.id=party_id and r.client_id=c.id and r.organisation_id=p_org and r.kind='relationship';
       if party_type is null then raise exception 'Select a connected person or business recorded on this client'; end if;
       if screening.id is null or screening.subject_type<>party_type then raise exception 'Select a screening of this connected party''s type'; end if;
       item_id:=party_id;
     end if;
     insert into public.client_screenings(screening_id,client_id,organisation_id,party_item_id) values(screening.id,c.id,p_org,party_id);
     if c.stage='approved' then update public.clients set stage='in_review' where id=c.id; end if;
   elsif p_action='document' then
     insert into public.client_documents(client_id,organisation_id,name,path,category,mime_type,size,sha256,expires_at)
     values(c.id,p_org,p_data->>'name',p_data->>'path',p_data->>'category',p_data->>'mime_type',(p_data->>'size')::integer,p_data->>'sha256',nullif(p_data->>'expires_at','')::date) returning id into item_id;
     if c.stage='approved' then update public.clients set stage='in_review' where id=c.id; end if;
   else raise exception 'Invalid client action'; end if;
   update public.clients set version=version+1,updated_at=now() where id=c.id returning * into c;
 end if;
 insert into public.audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata)
 values(p_org,p_actor,'client.'||p_action,'client',c.id,jsonb_build_object('version',c.version,'item_id',item_id,'stage',c.stage));
 return to_jsonb(c);
end $$;


revoke all on function public.client_workspace_mutate(uuid,uuid,uuid,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.client_workspace_mutate(uuid,uuid,uuid,text,jsonb,integer) to service_role;

create or replace function private.guard_client_approval()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.stage='approved' and old.stage<>'approved' then
   if new.next_review is null or new.next_review<=current_date then raise exception 'Choose a future next review date before approval'; end if;
   if exists(select 1 from public.client_screenings l join public.screenings s on s.id=l.screening_id
     where l.client_id=new.id and s.review_status in ('confirmed_match','escalated','more_information_required')) then
     raise exception 'Resolve outstanding findings across all linked screenings before approval';
   end if;
   if exists(
     select 1 from public.client_items r
     where r.client_id=new.id and r.kind='relationship'
       and not exists(
         select 1 from (
           select s.risk_state,s.review_status from public.client_screenings l join public.screenings s on s.id=l.screening_id
           where l.client_id=new.id and l.party_item_id=r.id order by s.checked_at desc limit 1
         ) latest
         where latest.risk_state<>'incomplete' and latest.review_status in ('false_positive','closed_no_match'))
   ) then
     raise exception 'Screen every connected person and business and resolve their reviews before approval';
   end if;
 end if;
 return new;
end $$;
revoke all on function private.guard_client_approval() from public,anon,authenticated;

create or replace function private.check_client_questionnaire() returns trigger language plpgsql set search_path='' as $$
declare question jsonb;
begin
 if new.subject_type<>old.subject_type and exists(select 1 from public.client_screenings where client_id=new.id and party_item_id is null) then raise exception 'Client type cannot change after screenings are linked. Create a separate client file.';end if;
 if new.stage='approved' and old.stage<>'approved' then
   for question in select value from jsonb_array_elements(new.onboarding_schema) loop
     if coalesce((question->>'required')::boolean,false) and trim(coalesce(new.details->>(question->>'key'),''))='' then raise exception 'Complete all required onboarding questions before approval';end if;
   end loop;
 end if;
 return new;
end $$;
revoke all on function private.check_client_questionnaire() from public,anon,authenticated;
