import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
export const migration=async name=>readFile(new URL(`../../supabase/migrations/${name}`,import.meta.url),'utf8');
export async function database({clients=false}={}){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated,service_role;`);
 await db.exec(await migration('20260731183000_commercial_platform_foundation.sql'));
 if(clients){await db.exec(`create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);alter table public.screenings add column review_status text default 'unreviewed';`);await db.exec(await migration('20260904153312_client_lifecycle_workspace.sql'))}
 await db.exec('grant all on all tables in schema public to service_role;grant usage,select on all sequences in schema public to service_role;');
 return db;
}
