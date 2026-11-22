import { getBearerToken,getSupabaseAdmin,getSupabaseForToken } from "../../../lib/supabase-server";
import { ClientError,clientFailure,limitedBody } from "../../../lib/client-server";
import { uuid } from "../../../lib/clients";
export const dynamic="force-dynamic";
async function recipient(request:Request,id:unknown){
 const token=getBearerToken(request);if(!token)throw new ClientError("Log in with the email address that received this invitation.",401);
 const {data:{user}}=await getSupabaseForToken(token).auth.getUser(token);
 if(!user?.email_confirmed_at||!user.email)throw new ClientError("A verified email address is required.",403);
 let invitationId;try{invitationId=uuid(id)}catch{throw new ClientError("This invitation link is invalid.")}
 const admin=getSupabaseAdmin(),{data:invite,error}=await admin.from("team_invitations").select("id,email,role,organisation_id,status,expires_at").eq("id",invitationId).maybeSingle();if(error)throw error;
 if(!invite||invite.status!=="pending"||new Date(invite.expires_at).getTime()<=Date.now())throw new ClientError("This invitation has expired, was revoked or has already been accepted.",410);
 if(invite.email!==user.email.toLowerCase())throw new ClientError("This invitation belongs to a different email address. Sign in with the account that received it.",403);
 return {user,invite,admin};
}
export async function GET(request:Request){try{const {invite,admin}=await recipient(request,new URL(request.url).searchParams.get("invitation"));const {data:org,error}=await admin.from("organisations").select("name").eq("id",invite.organisation_id).single();if(error)throw error;return Response.json({name:org.name,role:invite.role,email:invite.email},{headers:{"Cache-Control":"no-store"}})}catch(error){return clientFailure(error)}}
export async function POST(request:Request){try{
 const input=JSON.parse(new TextDecoder().decode(await limitedBody(request,2000))),{user,invite,admin}=await recipient(request,input.invitationId);
 if(input.acceptTerms!==true)throw new ClientError("Accept the terms before joining.");
 const {error}=await admin.rpc("team_workspace_action",{p_actor:user.id,p_org:invite.organisation_id,p_action:"accept",p_data:{invitation_id:invite.id,terms_version:"2026-11-22"}});
 if(error){if(error.code==="P0001")throw new ClientError(error.message,403);throw error}
 return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}catch(error){return clientFailure(error)}}
