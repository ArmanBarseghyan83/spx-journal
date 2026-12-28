import {test} from 'node:test';import assert from 'node:assert/strict';import {metrics,annualizedPerformance,upsertTrade,net,today,clock,STRATEGIES,calculatedFees,validFeeSettings,DEFAULT_FEES} from './stats.js';
test('metrics combine positions, costs and daily drawdown correctly',()=>{let rows=[{date:'2027-01-04',pnl:300,fees:5,premium:300,lots:1},{date:'2027-01-04',pnl:-100,fees:5,premium:300,lots:1},{date:'2027-01-05',pnl:-200,fees:0,premium:300,lots:1},{date:'2027-01-06',pnl:0,fees:0,premium:300,lots:1}];const m=metrics(rows,80000);assert.equal(m.total,-10);assert.equal(m.winRate,.25);assert.equal(m.flat,1);assert.equal(m.dd,200);assert.equal(m.equity,79990);assert.equal(m.curve.length,5);assert.equal(m.dailyCurve.length,4);assert.equal(m.factor,295/305);assert.equal(net(rows[0]),295)});
test('empty and all-win edge cases',()=>{assert.equal(metrics([],80000).winRate,null);assert.equal(metrics([{date:'2027-01-01',pnl:25,fees:0,premium:50,lots:1}],0).factor,Infinity)});

test('Pacific trading date and daylight saving time independent of device zone',()=>{
 assert.equal(today(new Date('2027-01-04T07:59:59Z')),'2027-01-03');
 assert.equal(today(new Date('2027-01-04T08:00:00Z')),'2027-01-04');
 assert.equal(today(new Date('2027-07-04T06:59:59Z')),'2027-07-03');
 assert.equal(today(new Date('2027-07-04T07:00:00Z')),'2027-07-04');
 assert.equal(clock(new Date('2027-01-04T18:20:00Z')).time,'10:20:00 AM PST');
 assert.equal(clock(new Date('2027-07-04T18:20:00Z')).time,'11:20:00 AM PDT');
});
test('strategy display uses Pacific Time without changing record IDs',()=>{
 assert.deepEqual(STRATEGIES.map(s=>[s.id,s.name,s.time]),[
 ['ic220','IC 11:20','11:20 AM PT'],['ic135','IC 10:35','10:35 AM PT'],
 ['cs100','CS 10:00 ↑','10:00 AM PT'],['cs240','CS 11:40 ↓','After 11:40 AM PT']]);
});

const record=(date,pnl)=>({date,pnl,fees:0,premium:100,lots:1});
test('MAR uses annualized growth divided by positive percentage drawdown',()=>{
 const rows=[record('2026-01-01',10000),record('2026-06-01',-11000),record('2026-12-31',21000)];
 const a=annualizedPerformance(rows,100000);
 assert.equal(a.ddPct,.10);
 assert.equal(a.days,365);
 assert.ok(Math.abs(a.cagr-(Math.pow(1.2,365.25/365)-1))<1e-12);
 assert.ok(Math.abs(a.mar-a.cagr/.10)<1e-12);
});
test('MAR undefined with no drawdown or insufficient history; negative results retained',()=>{
 assert.equal(annualizedPerformance([],100000).mar,null);
 assert.equal(annualizedPerformance([record('2026-01-01',-100)],100000).cagr,null);
 assert.equal(annualizedPerformance([record('2026-01-01',100),record('2026-12-31',100)],100000).mar,null);
 const losing=annualizedPerformance([record('2026-01-01',-5000),record('2026-12-31',-5000)],100000);
 assert.ok(losing.mar<0);
 assert.equal(annualizedPerformance([record('2026-01-01',-110000),record('2026-12-31',120000)],100000).mar,null);
});
test('strategy MAR uses reference capital and common journal date range',()=>{
 const rows=[record('2026-06-01',-10000),record('2026-07-01',20000)];
 const a=annualizedPerformance(rows,100000,[...rows,record('2026-01-01',0),record('2026-12-31',0)]);
 assert.equal(a.days,365);assert.equal(a.ddPct,.1);
 assert.ok(Math.abs(a.mar-(Math.pow(1.1,365.25/365)-1)/.1)<1e-12);
});

test('trade-level series retained internally, daily chart aggregates same-day results',()=>{
 const rows=[{...record('2027-01-04',400),id:'a',strategy:'ic220'},{...record('2027-01-04',-150),id:'b',strategy:'cs240'}];
 const m=metrics(rows,80000);
 assert.deepEqual(m.curve.map(p=>p.value),[80000,80400,80250]);
 assert.deepEqual(m.dailyCurve.map(p=>p.value),[80000,80250]);
 assert.equal(m.total,250);assert.equal(m.dd,0);assert.equal(m.dayCount,1);
 assert.deepEqual(metrics(rows).curve.map(p=>p.value),[0,400,250]);
 assert.deepEqual(m.curve.slice(1).map(p=>p.pnl),[400,-150]);
 assert.deepEqual(metrics(upsertTrade(rows,{...rows[0],pnl:500}),80000).curve.map(p=>p.value),[80000,80500,80350]);
});
test('internal trade series orders backdated entries and retains same-day log order',()=>{
 const rows=[{...record('2027-01-05',-100),id:'a'},{...record('2027-01-04',400),id:'b'},{...record('2027-01-05',50),id:'c'}];
 assert.deepEqual(metrics(rows).curve.map(p=>p.value),[0,400,300,350]);
 assert.deepEqual(metrics(rows).curve.slice(1).map(p=>p.id),['b','a','c']);
});

test('opening commission fee scales by legs, lots, and configurable rate',()=>{
 assert.equal(calculatedFees('ic220',2,DEFAULT_FEES),5.60);
 assert.equal(calculatedFees('ic135',1,DEFAULT_FEES),2.80);
 assert.equal(calculatedFees('cs100',3,DEFAULT_FEES),4.20);
 assert.equal(calculatedFees('cs240',3,DEFAULT_FEES),4.20);
 assert.equal(calculatedFees('ic220',2,{cents:80}),6.40);
 assert.equal(calculatedFees('ic220',2,{...DEFAULT_FEES,cents:0}),0);
 assert.equal(calculatedFees('ic220',0,DEFAULT_FEES),null);
 assert.equal(validFeeSettings({...DEFAULT_FEES,cents:-1}),false);
 assert.equal(net({pnl:400,fees:5.60}),394.40);
});

test('daily chart combines four trades net of fees, including edits and backdated entries',()=>{
 const rows=[{...record('2027-01-05',350),id:'a',fees:5},{...record('2027-01-05',-200),id:'b',fees:5},{...record('2027-01-05',600),id:'c',fees:5},{...record('2027-01-05',150),id:'d',fees:5},{...record('2027-01-04',100),id:'e'}];
 assert.deepEqual(metrics(rows,80000).dailyCurve,[{date:'Start',value:80000},{date:'2027-01-04',value:80100,pnl:100},{date:'2027-01-05',value:80980,pnl:880}]);
 assert.equal(metrics(upsertTrade(rows,{...rows[0],pnl:450}),80000).dailyCurve.at(-1).value,81080);
});

test('annualized metrics withheld until 30 inclusive calendar days',()=>{
 const start=record('2026-01-01',3238);
 for(const end of ['2026-01-02','2026-01-29']){
  const a=annualizedPerformance([start,record(end,-1006)],80000);
  assert.equal(a.cagr,null);assert.equal(a.mar,null);assert.ok(a.ddPct>0);
 }
 const a=annualizedPerformance([start,record('2026-01-30',-1006)],80000);
 assert.equal(a.days,30);assert.ok(Math.abs(a.cagr-(Math.pow(82232/80000,365.25/30)-1))<1e-12);
 assert.ok(Math.abs(a.mar-a.cagr/a.ddPct)<1e-12);
});
