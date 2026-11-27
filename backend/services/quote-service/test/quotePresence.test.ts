import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQuotePresenceInput,quotePresenceMode,quotePresencePeers,fieldForPresenceMode,QUOTE_PRESENCE_FIELDS} from '../src/domain/quotePresence';
const sessionId='01234567-89ab-4cde-8012-3456789abcde',now=new Date('2026-11-04T10:00:00.000Z');
const peer=(patch:any={})=>({actorId:'other',mode:'viewing',closedAt:null,expiresAt:new Date(now.getTime()+30000),actor:{status:'ACTIVE',role:'MANAGER',firstName:'Mara',lastName:'Beispiel'},...patch});
test('presence input accepts only a session nonce/mode or an increasing sequence/mode, never identities or values',()=>{
  assert.deepEqual(parseQuotePresenceInput({sessionId,mode:'viewing'},true),{sessionId,sequence:0,mode:'viewing',activeField:null});
  assert.deepEqual(parseQuotePresenceInput({sequence:1,mode:'editing'},false),{sessionId:undefined,sequence:1,mode:'editing',activeField:null});
  for(const patch of [{actorId:'someone'},{organizationId:'other'},{name:'spoof'},{amount:100},{mode:['viewing']},{mode:'typing'},{sessionId:'old'}])assert.equal(parseQuotePresenceInput({sessionId,mode:'viewing',...patch},true),null);
  for(const sequence of [-1,0,1.1,1000001,'1',null])assert.equal(parseQuotePresenceInput({sequence,mode:'viewing'},false),null);
});
test('active areas are fixed keys, editing only, with omission clearing the previous focus',()=>{
  for(const field of QUOTE_PRESENCE_FIELDS){assert.equal(parseQuotePresenceInput({sessionId,mode:'editing',activeField:field},true)?.activeField,field);assert.equal(parseQuotePresenceInput({sequence:1,mode:'viewing',activeField:field},false),null);assert.equal(fieldForPresenceMode('viewing',field),null);}
  for(const activeField of ['private entered text','__proto__',{},[],true,1])assert.equal(parseQuotePresenceInput({sequence:1,mode:'editing',activeField},false),null);
  assert.equal(parseQuotePresenceInput({sequence:2,mode:'editing'},false)?.activeField,null);
});
test('multiple editing tabs merge area keys with independent expiries and never expose input values',()=>{
  const result=quotePresencePeers([peer({mode:'editing',activeField:'positions',expiresAt:new Date(now.getTime()+10000)}),peer({mode:'editing',activeField:'positions',expiresAt:new Date(now.getTime()+15000)}),peer({mode:'editing',activeField:'reference',expiresAt:new Date(now.getTime()+20000),value:'PRIVATE'}),peer({mode:'viewing',activeField:'reference'}),peer({mode:'editing',activeField:'arbitrary'})],'self',now);
  assert.deepEqual(result.peers[0].activeFields,[{field:'reference',expiresAt:'2026-11-04T10:00:20.000Z'},{field:'positions',expiresAt:'2026-11-04T10:00:15.000Z'}]);assert(!JSON.stringify(result).includes('PRIVATE'));
});
test('closed, expired and unauthorized tabs cannot contribute area markers',()=>{
  const result=quotePresencePeers([peer(),peer({mode:'editing',activeField:'positions',expiresAt:now}),peer({mode:'editing',activeField:'reference',closedAt:now}),peer({mode:'editing',activeField:'conditions',actor:{status:'SUSPENDED',role:'MANAGER'}})],'self',now);
  assert.equal(result.peers[0].activeFields,undefined);
});
test('exposes stable positions only within the validated quote and preserves the legacy area response', () => {
  const valid = { sessionId, mode: 'editing', activeField: 'positions', activePositionId: 'saved-id' };
  assert.equal(parseQuotePresenceInput(valid, true)?.activeField, 'position:saved-id');
  for (const patch of [{ mode: 'viewing' }, { activeField: 'reference' }, { activePositionId: ' ' }, { activePositionId: ['saved-id'] }]) {
    assert.equal(parseQuotePresenceInput({ ...valid, ...patch }, true), null);
  }
  const result = quotePresencePeers([
    peer({ mode: 'editing', activeField: 'position:saved-id', expiresAt: new Date(now.getTime() + 20_000) }),
    peer({ mode: 'editing', activeField: 'position:other-quote' }),
    peer({ mode: 'editing', activeField: 'positions', expiresAt: new Date(now.getTime() + 10_000) }),
  ], 'self', now, new Set(['saved-id']));
  assert.deepEqual(result.peers[0].activeFields, [{ field: 'positions', expiresAt: '2026-11-04T10:00:20.000Z' }]);
  assert.deepEqual(result.peers[0].activePositions, [{ positionId: 'saved-id', expiresAt: '2026-11-04T10:00:20.000Z' }]);
  assert.equal(result.peers[0].positionAreaExpiresAt, '2026-11-04T10:00:10.000Z');
});
test('merges a precise input with an independent row session and rejects arbitrary input keys', () => {
  const exact = { sessionId, mode: 'editing', activeField: 'positions', activePositionId: 'saved', activePositionField: 'price' };
  assert.equal(parseQuotePresenceInput(exact, true)?.activePositionField, 'price');
  assert.equal(parseQuotePresenceInput({ ...exact, activePositionField: '185.56' }, true), null);
  assert.equal(parseQuotePresenceInput({ ...exact, activePositionId: undefined }, true), null);
  const active = quotePresencePeers([
    peer({ mode: 'editing', activeField: 'position:saved', activePositionField: 'price' }),
    peer({ mode: 'editing', activeField: 'position:saved', expiresAt: new Date(now.getTime() + 10_000) }),
  ], 'self', now, new Set(['saved']));
  assert.deepEqual(active.peers[0].activePositions, [{
    positionId: 'saved', expiresAt: '2026-11-04T10:00:30.000Z', rowExpiresAt: '2026-11-04T10:00:10.000Z',
    fields: [{ field: 'price', expiresAt: '2026-11-04T10:00:30.000Z' }],
  }]);
});
test('read-only, used and unsupported quotes cannot advertise editing',()=>{
  const quote={status:'DRAFT',dispatches:[],projects:[],nextRevision:null,customerOrderConfirmation:null};assert.equal(quotePresenceMode(quote,'editing'),'editing');
  for(const patch of [{status:'SENT'},{status:'CANCELLED'},{projects:[{}]},{dispatches:[{}]}])assert.equal(quotePresenceMode({...quote,...patch},'editing'),'viewing');
});
test('roster never reports self, expired, closed, suspended or unauthorized employees',()=>{
  const rows=[peer(),peer({actorId:'self'}),peer({actorId:'expired',expiresAt:now}),peer({actorId:'closed',closedAt:now}),peer({actorId:'suspended',actor:{status:'SUSPENDED',role:'MANAGER'}}),peer({actorId:'user',actor:{status:'ACTIVE',role:'GUEST'}})];
  assert.deepEqual(quotePresencePeers(rows,'self',now),{peers:[{userId:'other',name:'Mara Beispiel',mode:'viewing',expiresAt:'2026-11-04T10:00:30.000Z'}],truncated:false});
});
test('multiple tabs show one employee, preserve strongest active mode and use its actual expiry',()=>{
  const result=quotePresencePeers([peer(),peer({mode:'editing',expiresAt:new Date(now.getTime()+5000)}),peer({mode:'editing',expiresAt:new Date(now.getTime()+10000)})],'self',now);
  assert.equal(result.peers.length,1);assert.equal(result.peers[0].mode,'editing');assert.equal(result.peers[0].expiresAt,'2026-11-04T10:00:10.000Z');
});
test('names are bounded plain profile data without email fallback; roster truncation is explicit',()=>{
  const result=quotePresencePeers([peer({actorId:'missing-name',actor:{status:'ACTIVE',role:'ADMIN',email:'private@example.test'}}),...Array.from({length:24},(_,i)=>peer({actorId:`person-${i}`,actor:{status:'ACTIVE',role:'MANAGER',firstName:'A\n'.repeat(100),lastName:'B'}}))],'self',now);
  assert.equal(result.peers.length,20);assert.equal(result.truncated,true);assert(result.peers.every(row=>row.name.length<=80&&!row.name.includes('\n')&&!row.name.includes('@')));
});

test('revisions, accepted orders, pending conversion and confirmations are viewing only; USER peers are visible',()=>{
 const quote={status:'DRAFT',projects:[],dispatches:[],nextRevision:null,customerOrderConfirmation:null};for(const patch of [{nextRevision:{}},{customerOrderConfirmation:{}},{status:'APPROVED'}])assert.equal(quotePresenceMode({...quote,...patch},'editing'),'viewing');assert.equal(quotePresenceMode(quote,'editing',true),'viewing');assert.equal(quotePresencePeers([peer({actor:{status:'ACTIVE',role:'USER',firstName:'Mara'}})],'self',now).peers.length,1);
});
