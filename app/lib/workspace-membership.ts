import type { SupabaseClient } from "@supabase/supabase-js";
export async function activeWorkspaceMembership(db:SupabaseClient,userId:string){
  const result=await db.rpc("current_workspace_membership");
  if(!result.error)return {data:(result.data?.[0]||null) as {organisation_id:string;role:string}|null,error:null};
  if(result.error.code!=="PGRST202"||!result.error.message.includes("current_workspace_membership"))return {data:null,error:result.error};
  return db.from("organisation_members").select("organisation_id,role").eq("user_id",userId).eq("status","active").order("joined_at").limit(1).maybeSingle();
}
