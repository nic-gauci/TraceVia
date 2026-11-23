import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberInvitation,invitationReturnPath,pendingInvitationKey} from '../app/lib/pending-invitation.js';
const id='17dda4d9-bc52-4519-88a6-5279dda7165b';
const storage=()=>{const data=new Map();return {setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)||null,removeItem:k=>data.delete(k)}};
test('password setup returns only to a valid unexpired invitation',()=>{const s=storage();rememberInvitation(s,id,100);assert.equal(invitationReturnPath(s,101),`/join?invitation=${id}`);assert.equal(invitationReturnPath(s,100+7*86400000),'/account');s.setItem(pendingInvitationKey,JSON.stringify({id:'//evil.example',expiresAt:500}));assert.equal(invitationReturnPath(s,101),'/account');s.setItem(pendingInvitationKey,'invalid');assert.equal(invitationReturnPath(s),'/account')});
test('invitation continuation tolerates unavailable browser storage',()=>{const blocked={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};assert.doesNotThrow(()=>rememberInvitation(blocked,id));assert.equal(invitationReturnPath(blocked),'/account')});
