import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient:SupabaseClient|undefined;

/** Both values are inlined at build time, so this is constant for a deployment. */
export function hasSupabaseConfig(){
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseBrowserClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!publishableKey)throw new Error("Tracevia account services are not configured.");
  browserClient??=createClient(url,publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},
  });
  return browserClient;
}
