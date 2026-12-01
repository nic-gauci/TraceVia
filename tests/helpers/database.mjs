import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
export const migration=async name=>readFile(new URL(`../../supabase/migrations/${name}`,import.meta.url),'utf8');
export async function database({clients=false}={}){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated,service_role;`);
 await db.exec(await migration('20260731183000_commercial_platform_foundation.sql'));
 if(clients){await db.exec(`create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);alter table public.screenings add column review_status text default 'unreviewed';`);await db.exec(await migration('20260904153312_client_lifecycle_workspace.sql'))}
 await db.exec('grant all on all tables in schema public to service_role;grant usage,select on all sequences in schema public to service_role;');
 return db;
}

/**
 * Every migration in order, as on Supabase. pg_cron, pg_net and Vault are not available in PGlite:
 * `create extension` lines are skipped and a small `cron` stand-in records scheduled jobs.
 */
export async function fullDatabase(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to anon,authenticated,service_role;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid);
 create schema cron;create table cron.job(jobid bigserial primary key,jobname text,schedule text,command text);create function cron.schedule(n text,s text,c text) returns bigint language sql as $$insert into cron.job(jobname,schedule,command) values(n,s,c) returning jobid$$;create function cron.unschedule(id bigint) returns boolean language sql as $$delete from cron.job where jobid=id returning true$$;`);
 const dir=new URL('../../supabase/migrations/',import.meta.url);
 for(const name of (await readdir(dir)).filter(name=>name.endsWith('.sql')).sort()){
  try{await db.exec((await readFile(new URL(name,dir),'utf8')).replace(/create extension[^;]*;/gi,''))}
  catch(error){throw new Error(`${name}: ${error.message}`)}
 }
 await db.exec('grant all on all tables in schema public to service_role;grant usage,select on all sequences in schema public to service_role;');
 return db;
}
