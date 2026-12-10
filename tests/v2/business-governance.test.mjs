import test from 'node:test';import assert from 'node:assert/strict';
import {openStore,uid} from '../../src/v2/server/store.mjs';
import {createInvite,inviteDetails,acceptInvite,requestFeature,reviewFeature,saveSignature,createApproval,signApproval,approvalSignatures} from '../../src/v2/server/business-governance.mjs';
test('invitations are single-use and approval signing enforces identity and order',()=>{
 const db=openStore(':memory:'),owner={id:'owner',role:'learner',profile:{role:'self-employed'}},approver={id:'approver'},outsider={id:'outsider'},admin={id:'admin',role:'admin'};
 try{
  db.signatureSeal=v=>'v1:'+Buffer.from(v).toString('base64');db.signatureUnseal=v=>Buffer.from(v.slice(3),'base64').toString();
  const invite=createInvite(db,owner,{name:'Amina Musa',email:'amina@example.com',phone:'08012345678',title:'Director',role:'approver'},'https://example.com');
  assert.equal(inviteDetails(db,invite.url.split('/').pop()).name,'Amina Musa');acceptInvite(db,invite.url.split('/').pop(),approver.id);
  assert.throws(()=>inviteDetails(db,invite.url.split('/').pop()),{status:410});
  db.run('INSERT INTO v2_business_documents VALUES(?,?,?,?,?,?,?,?)',uid(),owner.id,'INV-001','invoice','{}',10000,null,Date.now());
  const doc=db.get('SELECT id FROM v2_business_documents WHERE user_id=?',owner.id);
  const a=createApproval(db,owner,{documentId:doc.id,approverId:approver.id});
  const sig='data:image/png;base64,'+Buffer.from('test').toString('base64');saveSignature(db,owner,{payload:sig});saveSignature(db,approver,{payload:sig});
  assert.ok(db.get('SELECT payload FROM v2_business_signatures WHERE user_id=?',owner.id).payload.startsWith('v1:'));
  assert.throws(()=>signApproval(db,approver,a.id),{status:403});assert.throws(()=>signApproval(db,outsider,a.id),{status:403});
  assert.equal(signApproval(db,owner,a.id).status,'awaiting_approver');assert.throws(()=>signApproval(db,owner,a.id),{status:403});
  assert.equal(signApproval(db,approver,a.id).status,'approved');assert.throws(()=>signApproval(db,approver,a.id),{status:403});
  assert.equal(approvalSignatures(db,owner,a.id).length,2);assert.throws(()=>approvalSignatures(db,outsider,a.id),{status:404});
  const r=requestFeature(db,owner,{feature:'ai_tools',reason:'Create our sales campaigns'});assert.equal(reviewFeature(db,admin,r.id,{status:'approved',reason:'Approved'}).status,'approved');
  assert.throws(()=>reviewFeature(db,admin,r.id,{status:'approved',reason:'Again'}),{status:404});
 }finally{db.close();}
});
