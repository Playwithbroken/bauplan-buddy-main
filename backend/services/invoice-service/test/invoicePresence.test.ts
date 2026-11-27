import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInvoicePresenceInput,invoicePresenceMode,invoicePresencePeers,fieldForPresenceMode,INVOICE_PRESENCE_FIELDS} from '../src/domain/invoicePresence';
const sessionId='01234567-89ab-4cde-8012-3456789abcde',now=new Date('2026-11-04T10:00:00.000Z');
const peer=(patch:any={})=>({actorId:'other',mode:'viewing',closedAt:null,expiresAt:new Date(now.getTime()+30000),actor:{status:'ACTIVE',role:'MANAGER',firstName:'Mara',lastName:'Beispiel'},...patch});
test('presence input accepts only a session nonce/mode or an increasing sequence/mode, never identities or values',()=>{
  assert.deepEqual(parseInvoicePresenceInput({sessionId,mode:'viewing'},true),{sessionId,sequence:0,mode:'viewing',activeField:null});
  assert.deepEqual(parseInvoicePresenceInput({sequence:1,mode:'editing'},false),{sessionId:undefined,sequence:1,mode:'editing',activeField:null});
  for(const patch of [{actorId:'someone'},{organizationId:'other'},{name:'spoof'},{amount:100},{mode:['viewing']},{mode:'typing'},{sessionId:'old'}])assert.equal(parseInvoicePresenceInput({sessionId,mode:'viewing',...patch},true),null);
  for(const sequence of [-1,0,1.1,1000001,'1',null])assert.equal(parseInvoicePresenceInput({sequence,mode:'viewing'},false),null);
});
test('active areas are fixed keys, editing only, with omission clearing the previous focus',()=>{
  for(const field of INVOICE_PRESENCE_FIELDS){assert.equal(parseInvoicePresenceInput({sessionId,mode:'editing',activeField:field},true)?.activeField,field);assert.equal(parseInvoicePresenceInput({sequence:1,mode:'viewing',activeField:field},false),null);assert.equal(fieldForPresenceMode('viewing',field),null);}
  for(const activeField of ['private entered text','__proto__',{},[],true,1])assert.equal(parseInvoicePresenceInput({sequence:1,mode:'editing',activeField},false),null);
  assert.equal(parseInvoicePresenceInput({sequence:2,mode:'editing'},false)?.activeField,null);
});
test('multiple editing tabs merge area keys with independent expiries and never expose input values',()=>{
  const result=invoicePresencePeers([peer({mode:'editing',activeField:'payment',expiresAt:new Date(now.getTime()+10000)}),peer({mode:'editing',activeField:'payment',expiresAt:new Date(now.getTime()+15000)}),peer({mode:'editing',activeField:'buyer_reference',expiresAt:new Date(now.getTime()+20000),value:'PRIVATE'}),peer({mode:'viewing',activeField:'service'}),peer({mode:'editing',activeField:'arbitrary'})],'self',now);
  assert.deepEqual(result.peers[0].activeFields,[{field:'buyer_reference',expiresAt:'2026-11-04T10:00:20.000Z'},{field:'payment',expiresAt:'2026-11-04T10:00:15.000Z'}]);assert(!JSON.stringify(result).includes('PRIVATE'));
});
test('closed, expired and unauthorized tabs cannot contribute area markers',()=>{
  const result=invoicePresencePeers([peer(),peer({mode:'editing',activeField:'payment',expiresAt:now}),peer({mode:'editing',activeField:'service',closedAt:now}),peer({mode:'editing',activeField:'seller_contact',actor:{status:'SUSPENDED',role:'MANAGER'}})],'self',now);
  assert.equal(result.peers[0].activeFields,undefined);
});
test('read-only, used and unsupported invoices cannot advertise editing',()=>{
  const invoice={status:'DRAFT',currency:'EUR',dispatches:[]};assert.equal(invoicePresenceMode(invoice,'editing'),'editing');
  for(const patch of [{status:'SENT'},{status:'CANCELLED'},{currency:'USD'},{dispatches:[{}]}])assert.equal(invoicePresenceMode({...invoice,...patch},'editing'),'viewing');
});
test('roster never reports self, expired, closed, suspended or unauthorized employees',()=>{
  const rows=[peer(),peer({actorId:'self'}),peer({actorId:'expired',expiresAt:now}),peer({actorId:'closed',closedAt:now}),peer({actorId:'suspended',actor:{status:'SUSPENDED',role:'MANAGER'}}),peer({actorId:'user',actor:{status:'ACTIVE',role:'USER'}})];
  assert.deepEqual(invoicePresencePeers(rows,'self',now),{peers:[{userId:'other',name:'Mara Beispiel',mode:'viewing',expiresAt:'2026-11-04T10:00:30.000Z'}],truncated:false});
});
test('multiple tabs show one employee, preserve strongest active mode and use its actual expiry',()=>{
  const result=invoicePresencePeers([peer(),peer({mode:'editing',expiresAt:new Date(now.getTime()+5000)}),peer({mode:'editing',expiresAt:new Date(now.getTime()+10000)})],'self',now);
  assert.equal(result.peers.length,1);assert.equal(result.peers[0].mode,'editing');assert.equal(result.peers[0].expiresAt,'2026-11-04T10:00:10.000Z');
});
test('names are bounded plain profile data without email fallback; roster truncation is explicit',()=>{
  const result=invoicePresencePeers([peer({actorId:'missing-name',actor:{status:'ACTIVE',role:'ADMIN',email:'private@example.test'}}),...Array.from({length:24},(_,i)=>peer({actorId:`person-${i}`,actor:{status:'ACTIVE',role:'MANAGER',firstName:'A\n'.repeat(100),lastName:'B'}}))],'self',now);
  assert.equal(result.peers.length,20);assert.equal(result.truncated,true);assert(result.peers.every(row=>row.name.length<=80&&!row.name.includes('\n')&&!row.name.includes('@')));
});
