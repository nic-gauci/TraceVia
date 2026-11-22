import { NextRequest, NextResponse } from "next/server";
import { activeWorkspaceMembership } from "../../lib/workspace-membership";
import { getBearerToken,getSupabaseAdmin,getSupabaseForToken } from "../../lib/supabase-server";
import { ClientError,limitedBody } from "../../lib/client-server";
import { getAppUrl } from "../../lib/stripe";
import { logServerError } from "../../lib/server-log";
export const dynamic="force-dynamic";
const respond=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function actor(request:NextRequest){
 const token=getBearerToken(request);if(!token)throw new ClientError("Log in to manage your workspace.",401);
 const db=getSupabaseForToken(token),{data:{user}}=await db.auth.getUser(token);if(!user)throw new ClientError("Your session has expired.",401);
 const {data:membership,error}=await activeWorkspaceMembership(db,user.id);if(error)throw error;
 if(!membership)throw new ClientError("No active workspace membership was found.",403);
 return {user,db,org:membership.organisation_id,role:membership.role};
}
async function body(request:NextRequest){try{return JSON.parse(new TextDecoder().decode(await limitedBody(request,4000)))}catch(error){if(error instanceof ClientError)throw error;throw new ClientError("Invalid request.")}}
function failure(error:unknown){if(error instanceof ClientError)return respond({error:error.message},error.status);const incidentId=logServerError("team",error);return respond({error:"The team request could not be completed. Please retry.",incidentId},500)}
async function action(current:Awaited<ReturnType<typeof actor>>,name:string,data:unknown,org=current.org){
 const result=await getSupabaseAdmin().rpc("team_workspace_action",{p_actor:current.user.id,p_org:org,p_action:name,p_data:data});
 if(result.error){if(result.error.code==="P0001")throw new ClientError(result.error.message,403);throw result.error}return result.data;
}
export async function GET(request:NextRequest){try{
 const current=await actor(request),admin=getSupabaseAdmin(),canManage=["owner","admin"].includes(current.role);
 const {data:members,error}=await admin.from("organisation_members").select("user_id,role,status,joined_at").eq("organisation_id",current.org).eq("status","active").order("joined_at");if(error)throw error;
 const ids=(members||[]).map(m=>m.user_id);const {data:profiles,error:profileError}=ids.length?await admin.from("profiles").select("id,display_name").in("id",ids):{data:[],error:null};if(profileError)throw profileError;
 const names=new Map((profiles||[]).map(p=>[p.id,p.display_name]));
 const invitations=canManage?await admin.from("team_invitations").select("id,email,role,status,created_at,expires_at,delivery_status").eq("organisation_id",current.org).eq("status","pending").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}):{data:[],error:null};
 // Old installations keep existing team listing while the additive migration is prepared.
 const ready=!invitations.error;if(invitations.error&&!['42P01','PGRST205'].includes(invitations.error.code))throw invitations.error;
 const {data:workspaces,error:workspaceError}=await current.db.from("organisation_members").select("organisation_id,role,organisations(name)").eq("user_id",current.user.id).eq("status","active").order("joined_at");if(workspaceError)throw workspaceError;
 return respond({members:(members||[]).map(m=>({...m,display_name:names.get(m.user_id)||"Workspace member"})),invitations:invitations.data||[],canManage,invitationsReady:ready,organisationId:current.org,workspaces});
}catch(error){return failure(error)}}
export async function POST(request:NextRequest){try{
 const current=await actor(request),input=await body(request);
 if(input.action==="switch")return respond(await action(current,"switch",{},String(input.organisationId)));
 if(!["owner","admin"].includes(current.role))throw new ClientError("Only owners and admins can manage the team.",403);
 if(input.action==="revoke")return respond(await action(current,"revoke",{invitation_id:input.invitationId}));
 if(input.action!=="invite")throw new ClientError("Choose a valid team action.");
 const email=String(input.email||"").trim().toLowerCase(),role=String(input.role||"reviewer");
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw new ClientError("Enter a valid email address.");
 const invitation=await action(current,"invite",{email,role}),admin=getSupabaseAdmin();
 const joinUrl=`${getAppUrl(request.nextUrl.origin)}/join?invitation=${invitation.id}`;
 let deliveryError;
 const sent=await admin.auth.admin.inviteUserByEmail(email,{redirectTo:joinUrl});deliveryError=sent.error;
 if(deliveryError&&['email_exists','user_already_exists'].includes(deliveryError.code||"")){
   // Existing accounts receive a sign-in link; accepting workspace access remains a separate step.
   const login=await getSupabaseForToken("").auth.signInWithOtp({email,options:{emailRedirectTo:joinUrl,shouldCreateUser:false}});deliveryError=login.error;
 }
 const {error:deliveryUpdateError}=await admin.from("team_invitations").update({delivery_status:deliveryError?"failed":"sent"}).eq("id",invitation.id).eq("organisation_id",current.org);if(deliveryUpdateError)throw deliveryUpdateError;
 if(deliveryError){logServerError("team.invitation_email",deliveryError);return respond({ok:true,delivery:"failed",message:"The invitation was created, but email delivery failed. Revoke it or try sending a new invitation. No workspace access has been granted."})}
 return respond({ok:true,delivery:"sent",message:"Invitation email sent. Access begins only after the recipient signs in with this verified email and accepts."});
}catch(error){return failure(error)}}
export async function PATCH(request:NextRequest){try{const current=await actor(request),input=await body(request);return respond(await action(current,"role",{user_id:input.userId,role:input.role}))}catch(error){return failure(error)}}
export async function DELETE(request:NextRequest){try{const current=await actor(request),input=await body(request);return respond(await action(current,"remove",{user_id:input.userId}))}catch(error){return failure(error)}}
