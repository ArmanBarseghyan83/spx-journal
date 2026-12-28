export const STRATEGIES=[
{id:'ic220',name:'IC 11:20',type:'Iron condor',time:'11:20 AM PT',lots:2,color:'#e8b65e'},
{id:'ic135',name:'IC 10:35',type:'Iron condor',time:'10:35 AM PT',lots:1,color:'#73b7ff'},
{id:'cs100',name:'CS 10:00 ↑',type:'Bull put spread',time:'10:00 AM PT',lots:1,color:'#68d3b4'},
{id:'cs240',name:'CS 11:40 ↓',type:'Bear call spread',time:'After 11:40 AM PT',lots:1,color:'#b7a2f5'}];
// Commission settings are stored in the journal; each trade keeps its actual fee.
export const DEFAULT_FEES={cents:70};
export function validFeeSettings(f){
 return !!f && Number.isSafeInteger(f.cents) && f.cents>=0 && f.cents<=100000;
}
export function calculatedFees(strategy,lots,settings){
 if(!validFeeSettings(settings)||!Number.isSafeInteger(Number(lots))||Number(lots)<1)return null;
 const definition=STRATEGIES.find(s=>s.id===strategy);
 if(!definition)return null;
 const legs=definition.type==='Iron condor'?4:2;
 const total=settings.cents*Number(lots)*legs;
 return Number.isSafeInteger(total)?total/100:null;
}
export const net=r=>Number(r.pnl)-Number(r.fees||0);
export const money=(n,decimals=0)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(n);
const PACIFIC='America/Los_Angeles';
const pacificDay=new Intl.DateTimeFormat('en-US',{timeZone:PACIFIC,year:'numeric',month:'2-digit',day:'2-digit'});
const pacificDate=new Intl.DateTimeFormat('en-US',{timeZone:PACIFIC,weekday:'short',month:'short',day:'numeric',year:'numeric'});
const pacificTime=new Intl.DateTimeFormat('en-US',{timeZone:PACIFIC,hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true,timeZoneName:'short'});
export function today(d=new Date()){const parts=Object.fromEntries(pacificDay.formatToParts(d).map(({type,value})=>[type,value]));return [parts.year,parts.month,parts.day].join('-')}
export function clock(d=new Date()){return {date:pacificDate.format(d),time:pacificTime.format(d)}}
// Keep original log order for trades on the same trading date, including when edited.
export function upsertTrade(rows,row){
 return rows.some(r=>r.id===row.id)?rows.map(r=>r.id===row.id?row:r):[...rows,row];
}
export function metrics(rows,capital=0){
const ordered=[...rows].sort((a,b)=>a.date.localeCompare(b.date));
let total=0,wins=0,losses=0,flat=0,positive=0,negative=0,premium=0,fees=0,contracts=0;
const days=new Map();
for(const r of ordered){const p=net(r);total+=p;fees+=Number(r.fees||0);premium+=Number(r.premium||0);contracts+=Number(r.lots);if(p>0){wins++;positive+=p}else if(p<0){losses++;negative-=p}else flat++;days.set(r.date,(days.get(r.date)||0)+p)}
let equity=capital,peak=capital,dd=0,ddPct=0;
const dailyCurve=[{date:'Start',value:capital}];
// Preserve daily drawdown for comparison with Option Omega.
for(const [date,p] of days){equity+=p;peak=Math.max(peak,equity);dd=Math.max(dd,peak-equity);if(peak>0)ddPct=Math.max(ddPct,(peak-equity)/peak);dailyCurve.push({date,value:equity,pnl:p})}
// Plot each realized trade separately, even if multiple trades share a date.
let running=capital;
const curve=[{date:'Start',value:capital}];
for(const r of ordered){const pnl=net(r);running+=pnl;curve.push({date:r.date,value:running,strategy:r.strategy,pnl,id:r.id})}

return {total,wins,losses,flat,count:rows.length,winRate:rows.length?wins/rows.length:null,factor:negative?positive/negative:positive?Infinity:null,premium,fees,contracts,capture:premium?total/premium:null,avg:rows.length?total/rows.length:null,dd,ddPct,curve,dailyCurve,equity,dayCount:days.size,avgWin:wins?positive/wins:null,avgLoss:losses?-negative/losses:null};
}
// Annualized returns use the journal's common calendar period, including idle dates.
export const MIN_ANNUAL_DAYS=30;
export function annualizedPerformance(rows,capital,periodRows=rows){
 const dates=periodRows.map(r=>r.date).sort();
 const days=dates.length?(Date.parse(dates.at(-1))-Date.parse(dates[0]))/86400000+1:0;
 const m=metrics(rows,capital);
 let cagr=null,mar=null;
 if(rows.length&&days>=MIN_ANNUAL_DAYS&&Number.isFinite(capital)&&capital>0&&m.equity>=0&&m.dailyCurve.every(p=>p.value>=0)){
  const rate=Math.pow(m.equity/capital,365.25/days)-1;
  if(Number.isFinite(rate)){cagr=rate;if(m.ddPct>0){const ratio=rate/m.ddPct;if(Number.isFinite(ratio))mar=ratio}}
 }
 return {cagr,mar,days,ddPct:m.ddPct};
}
export function validRow(r){return r&&typeof r.id==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&!isNaN(Date.parse(r.date))&&STRATEGIES.some(s=>s.id===r.strategy)&&Number.isFinite(r.pnl)&&Number.isFinite(r.premium)&&r.premium>=0&&Number.isFinite(r.fees)&&r.fees>=0&&Number.isInteger(r.lots)&&r.lots>0&&typeof r.platform==='string'&&typeof r.account==='string'&&typeof r.notes==='string'&&(r.feeSettings==null||validFeeSettings(r.feeSettings))}
export function csv(rows){const esc=v=>'"'+String(v??'').replaceAll('"','""')+'"';return ['Date (PT),Strategy,Platform,Account,Contracts,Premium USD,Gross P/L USD,Fees USD,Net P/L USD,Notes',...rows.map(r=>[r.date,STRATEGIES.find(s=>s.id===r.strategy)?.name,r.platform,r.account,r.lots,r.premium,r.pnl,r.fees,net(r),r.notes].map(esc).join(','))].join('\n')}
