export const pendingInvitationKey='clearcheck-pending-invitation';
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function rememberInvitation(storage,id,now=Date.now()){
 if(!validId(id))return;
 try{storage.setItem(pendingInvitationKey,JSON.stringify({id,expiresAt:now+7*86400000}))}catch{}
}
export function invitationReturnPath(storage,now=Date.now()){
 try{const value=JSON.parse(storage.getItem(pendingInvitationKey)||'null');if(value&&validId(value.id)&&Number.isFinite(value.expiresAt)&&value.expiresAt>now&&value.expiresAt<=now+7*86400000)return `/join?invitation=${value.id}`;storage.removeItem(pendingInvitationKey)}catch{}
 return '/account';
}
