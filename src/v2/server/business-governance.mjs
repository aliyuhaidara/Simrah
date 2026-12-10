import {createHash,randomBytes} from 'node:crypto';
import {Fault,now,uid} from './store.mjs';
import {text} from './security.mjs';
import {DEFAULT_BUSINESS_FEATURES,EXTENDED_BUSINESS_FEATURES,setBusinessFeature} from './business.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const email=s=>{const v=text(s,'email',254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw new Fault(400,'Enter a valid email.');return v;};
export const availableFeatures=[...DEFAULT_BUSINESS_FEATURES,...EXTENDED_BUSINESS_FEATURES];
export function requestFeature(store,user,body,ownerId=user.id){
 const feature=text(body.feature,'feature',60),reason='Feature requested by business user';
 if(!availableFeatures.includes(feature))throw new Fault(400,'Choose a listed feature.');
 const id=uid(),at=now();store.run("INSERT INTO v2_business_feature_requests(id,owner_id,requested_by,feature,reason,status,created_at) VALUES(?,?,?,?,?,'pending',?)",id,ownerId,user.id,feature,reason,at);
 store.audit(user.id,'business.feature.request',id,reason,{feature});return{id,feature,reason,status:'pending',created_at:at};
}
export function featureRequests(store,user,admin=false){return store.all(admin?"SELECT * FROM v2_business_feature_requests ORDER BY created_at DESC LIMIT 200":"SELECT * FROM v2_business_feature_requests WHERE owner_id=? ORDER BY created_at DESC LIMIT 100",...(admin?[]:[user.id]));}
export function reviewFeature(store,actor,id,body){
 const status=body.status;if(!['approved','declined'].includes(status))throw new Fault(400,'Choose approve or decline.');
 const reason=text(body.reason,'review reason',300);
 return store.tx(()=>{const r=store.get("SELECT * FROM v2_business_feature_requests WHERE id=? AND status='pending'",id);if(!r)throw new Fault(404,'Pending request not found.');
  if(status==='approved')setBusinessFeature(store,actor,r.owner_id,r.feature,true,reason);
  store.run('UPDATE v2_business_feature_requests SET status=?,reviewed_by=?,reviewed_at=? WHERE id=?',status,actor.id,now(),id);
  store.audit(actor.id,'business.feature.review',id,reason,{status,feature:r.feature,ownerId:r.owner_id});return{...r,status,reviewed_by:actor.id};});
}
export function saveSignature(store,user,body){
 const payload=text(body.payload,'signature',220000);
 if(!/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/.test(payload)||Buffer.byteLength(payload)>180000)throw new Fault(400,'Choose a PNG or WebP signature under 180 KB.');
 store.run('INSERT INTO v2_business_signatures VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at',user.id,store.signatureSeal?.(payload)||payload,now());store.audit(user.id,'business.signature.update',user.id,'Personal signature updated');return{ok:true};
}
export function getSignature(store,user){const payload=store.get('SELECT payload FROM v2_business_signatures WHERE user_id=?',user.id)?.payload||'';return{payload:payload.startsWith('v1:')?store.signatureUnseal?.(payload)||'':payload};}
export function createInvite(store,user,body,origin){
 const name=text(body.name,'member name',100),address=email(body.email),phone=text(body.phone,'phone',40),title=text(body.title,'title',80),role=body.role;
 if(!['initiator','approver'].includes(role))throw new Fault(400,'Choose an initiator or approver role.');
 const secret=randomBytes(32).toString('base64url'),id=uid(),at=now(),expiry=at+7*86400000;
 store.run('INSERT INTO v2_business_invites(id,owner_id,name,email,phone,title,role,token_hash,expires_at,accepted_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,NULL,?) ON CONFLICT(owner_id,email) DO UPDATE SET name=excluded.name,phone=excluded.phone,title=excluded.title,role=excluded.role,token_hash=excluded.token_hash,expires_at=excluded.expires_at,accepted_by=NULL',id,user.id,name,address,phone,title,role,hash(secret),expiry,at);
 store.audit(user.id,'business.invite.create',address,'Business team invitation',{role});return{name,email:address,phone,title,role,url:`${origin}/business/invite/${secret}`,expiresAt:expiry};
}
export function inviteDetails(store,token){
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Fault(404,'Invitation not found.');
 const r=store.get('SELECT id,owner_id,name,email,phone,title,role,expires_at,accepted_by FROM v2_business_invites WHERE token_hash=?',hash(token));
 if(!r||r.expires_at<now()||r.accepted_by)throw new Fault(410,'This invitation expired or was already used.');return r;
}
export function listTeam(store,user){return store.all('SELECT id,name,email,phone,title,role,expires_at,accepted_by,created_at FROM v2_business_invites WHERE owner_id=? ORDER BY created_at',user.id);}
export function acceptInvite(store,token,userId){const r=inviteDetails(store,token);const updated=store.run('UPDATE v2_business_invites SET accepted_by=? WHERE id=? AND accepted_by IS NULL AND expires_at>?',userId,r.id,now());if(updated.changes!==1)throw new Fault(410,'This invitation has already been accepted or expired.');store.audit(userId,'business.invite.accept',r.id,'Joined business approval team');return{ownerId:r.owner_id,role:r.role,name:r.name};}
export function approvals(store,user){return store.all('SELECT * FROM v2_business_approvals WHERE owner_id=? OR initiator_id=? OR approver_id=? ORDER BY created_at DESC LIMIT 100',user.id,user.id,user.id);}
export function createApproval(store,user,body,ownerId=user.id){
 if(ownerId!==user.id&&!store.get("SELECT id FROM v2_business_invites WHERE owner_id=? AND accepted_by=? AND role='initiator'",ownerId,user.id))throw new Fault(403,'Only an initiator can start an approval.');
 const documentId=text(body.documentId,'document ID',100),approverId=text(body.approverId,'approver ID',100),d=store.get('SELECT id FROM v2_business_documents WHERE id=? AND user_id=?',documentId,ownerId),m=store.get("SELECT accepted_by FROM v2_business_invites WHERE owner_id=? AND accepted_by=? AND role='approver'",ownerId,approverId);
 if(!d||!m||approverId===user.id)throw new Fault(400,'Select an issued document and a different registered approver.');const id=uid(),at=now();store.run("INSERT INTO v2_business_approvals VALUES(?,?,?,?,?,'awaiting_initiator',NULL,NULL,?)",id,ownerId,documentId,user.id,approverId,at);return{id,status:'awaiting_initiator'};
}
export function signApproval(store,user,id){return store.tx(()=>{const a=store.get('SELECT * FROM v2_business_approvals WHERE id=?',id);if(!a)throw new Fault(404,'Approval not found.');if(!((a.status==='awaiting_initiator'&&a.initiator_id===user.id)||(a.status==='awaiting_approver'&&a.approver_id===user.id)))throw new Fault(403,'It is not your turn to sign this document.');if(!getSignature(store,user).payload)throw new Fault(409,'Upload your personal signature in Profile first.');
 const at=now();store.run('INSERT INTO v2_business_approval_signatures VALUES(?,?,?,?)',id,user.id,store.signatureSeal?.(getSignature(store,user).payload)||getSignature(store,user).payload,at);if(a.status==='awaiting_initiator'&&a.initiator_id===user.id)store.run("UPDATE v2_business_approvals SET status='awaiting_approver',initiator_signed_at=? WHERE id=?",at,id);
 else if(a.status==='awaiting_approver'&&a.approver_id===user.id)store.run("UPDATE v2_business_approvals SET status='approved',approver_signed_at=? WHERE id=?",at,id);
 else throw new Fault(403,'It is not your turn to sign this document.');store.audit(user.id,'business.approval.sign',id,'Signed after document review');return store.get('SELECT * FROM v2_business_approvals WHERE id=?',id);});}
export function approvalSignatures(store,user,id){const row=store.get('SELECT * FROM v2_business_approvals WHERE id=?',id);if(!row||![row.owner_id,row.initiator_id,row.approver_id].includes(user.id))throw new Fault(404,'Approval not found.');if(row.status!=='approved')throw new Fault(409,'Both signers must approve first.');return store.all('SELECT user_id,payload,signed_at FROM v2_business_approval_signatures WHERE approval_id=? ORDER BY signed_at',id).map(r=>({...r,payload:r.payload.startsWith('v1:')?store.signatureUnseal?.(r.payload)||'':r.payload}));}
