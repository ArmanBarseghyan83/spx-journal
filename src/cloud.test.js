import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initial,readJournal,writeJournal,validJournal} from './cloud.js';
const uid='test-user';
function fake(result){
 const calls=[];
 const chain={};
 for(const method of ['from','select','eq','insert','update'])chain[method]=(...args)=>{calls.push([method,...args]);return chain};
 chain.maybeSingle=async()=>result;
 return {client:chain,calls};
}
test('empty cloud does not import browser data implicitly',async()=>{
 const {client,calls}=fake({data:null,error:null});
 assert.deepEqual(await readJournal(client,uid),{data:initial,revision:null});
 assert.deepEqual(calls.at(-1),['eq','user_id',uid]);
});
test('updates use owner and revision as concurrency guard',async()=>{
 const {client,calls}=fake({data:{journal_data:initial,revision:4},error:null});
 assert.deepEqual(await writeJournal(client,uid,initial,3),{data:initial,revision:4});
 assert.deepEqual(calls.filter(c=>c[0]==='eq'),[['eq','user_id',uid],['eq','revision',3]]);
 assert.equal(calls.find(c=>c[0]==='update')[1].revision,4);
});
test('conflicting updates and first-write collisions stop safely',async()=>{
 await assert.rejects(writeJournal(fake({data:null,error:null}).client,uid,initial,3),/Another device/);
 await assert.rejects(writeJournal(fake({data:null,error:{code:'23505'}}).client,uid,initial,null),/Another device/);
});
test('first write inserts owner, never overwrites another row',async()=>{
 const {client,calls}=fake({data:{journal_data:initial,revision:0},error:null});
 await writeJournal(client,uid,initial,null);
 assert.equal(calls.find(c=>c[0]==='insert')[1].user_id,uid);
 assert.ok(!calls.some(c=>c[0]==='update'));
});

test('existing journals and configurable commission settings are compatible',()=>{
 assert.equal(validJournal(initial),true);
 assert.equal(validJournal({...initial,feeSettings:{cents:70}}),true);
 assert.equal(validJournal({...initial,feeSettings:{cents:-1}}),false);
});
