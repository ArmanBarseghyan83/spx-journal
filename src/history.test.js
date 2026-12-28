import test from 'node:test';
import assert from 'node:assert/strict';
import {historyPage} from './history.js';
const rows=n=>Array.from({length:n},(_,i)=>({id:i+1,date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10)}));
test('15 trades split into 10 newest and 5 oldest',()=>{const r=rows(15);assert.deepEqual(historyPage(r).rows.map(x=>x.id),[15,14,13,12,11,10,9,8,7,6]);assert.deepEqual(historyPage(r,1).rows.map(x=>x.id),[5,4,3,2,1]);assert.equal(r[0].id,1)});
test('100 trades have ten pages with clamped navigation',()=>{const r=rows(100);assert.equal(historyPage(r,99).page,9);assert.equal(historyPage(r,-1).page,0);assert.equal(historyPage(r,9).rows.at(-1).id,1);assert.equal(new Set(Array.from({length:10},(_,i)=>historyPage(r,i).rows).flat().map(x=>x.id)).size,100)});
test('empty and shrinking history clamp page',()=>{assert.equal(historyPage([],9).rows.length,0);assert.equal(historyPage(rows(11),9).page,1);assert.equal(historyPage(rows(10),1).page,0)});
test('same-day trades display latest logged first',()=>{assert.deepEqual(historyPage([{id:1,date:'2026-01-01'},{id:2,date:'2026-01-01'}]).rows.map(x=>x.id),[2,1])});
