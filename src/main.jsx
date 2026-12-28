import React,{useState,useEffect,useRef,useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {STRATEGIES,metrics,annualizedPerformance,upsertTrade,net,money,today,validRow,csv,DEFAULT_FEES,validFeeSettings,calculatedFees} from './stats.js';
import {supabase,initial,validJournal,readJournal,writeJournal} from './cloud.js';
import './style.css';
const KEY='spx-journal-v1';
const load=()=>{try{let d=JSON.parse(localStorage.getItem(KEY));return d&&Number.isFinite(d.capital)&&d.capital>0&&Array.isArray(d.rows)&&d.rows.every(validRow)?d:initial}catch{return initial}};
const pct=n=>n==null?'—':(n*100).toFixed(1)+'%';
const num=n=>n==null?'—':n===Infinity?'∞':n.toFixed(2);
const sign=n=>n<0?'negative':n>0?'positive':'';
const fmt=n=>n==null?'—':money(n);
const dateLabel=d=>d==='Start'?'Start':new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
function download(name,data,type){const link=document.createElement('a');const url=URL.createObjectURL(new Blob([data],{type}));link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function Chart({data,all,empty}){
 const [hover,setHover]=useState(null);
 const w=900,h=300,l=72,r=22,t=22,b=40;
 const values=data.map(p=>p.value),low=Math.min(...values),high=Math.max(...values);
 const gap=Math.max((high-low)*.12,all?Math.max(Math.abs(high)*.005,100):100),min=low-gap,max=high+gap;
 const x=i=>l+(w-l-r)*i/Math.max(1,data.length-1),y=v=>t+(h-t-b)*(max-v)/(max-min);
 const baseline=data[0].value,by=y(baseline);
 const points=data.map((p,i)=>[x(i),y(p.value)]),path=points.map(([a,b],i)=>(i?'L':'M')+a+' '+b).join(' ');
 const area=path+' L '+x(data.length-1)+' '+by+' L '+l+' '+by+' Z';
 const focused=hover!=null?data[hover]:null;
 useEffect(()=>setHover(null),[data]);
 const color=v=>v<baseline?'#f18491':v>baseline?'#65d6b1':'#97a5b5';
 return <div className="chart-wrap"><svg role="img" aria-label={all?'Portfolio equity curve; green above starting capital, red below':'Strategy cumulative profit and loss; green above zero, red below'} viewBox={`0 0 ${w} ${h}`} onPointerLeave={()=>setHover(null)}>
 <defs>
 <clipPath id="chart-positive"><rect x={l-2} y={0} width={w-l-r+4} height={by}/></clipPath>
 <clipPath id="chart-negative"><rect x={l-2} y={by} width={w-l-r+4} height={h-by}/></clipPath>
 </defs>
 {[0,1,2,3,4].map(i=>{const v=max-(max-min)*i/4;return <g key={i}><line x1={l} x2={w-r} y1={y(v)} y2={y(v)} stroke="#2c353e" strokeDasharray="4 6"/><text x={l-10} y={y(v)+4} textAnchor="end" fill="#82909e" fontSize="12">{money(v)}</text></g>})}
 <line x1={l} x2={w-r} y1={by} y2={by} stroke="#82909e" strokeOpacity=".65" strokeDasharray="5 5"/>
 <text x={w-r-4} y={by-7} fill="#9daad0" fontSize="11" textAnchor="end">{all?'Starting capital':'Break-even'}</text>
 {!empty&&<>
 <path d={area} fill="#65d6b1" fillOpacity=".14" clipPath="url(#chart-positive)"/>
 <path d={area} fill="#f18491" fillOpacity=".14" clipPath="url(#chart-negative)"/>
 <path d={path} fill="none" stroke="#97a5b5" strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
 <path d={path} fill="none" stroke="#65d6b1" strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" clipPath="url(#chart-positive)"/>
 <path d={path} fill="none" stroke="#f18491" strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" clipPath="url(#chart-negative)"/>
 </>}
 {data.map((p,i)=>((i===0||i===data.length-1||i%Math.ceil(data.length/5)===0)&&<text key={i} x={x(i)} y={h-12} fill="#82909e" fontSize="12" textAnchor={i===0?'start':i===data.length-1?'end':'middle'}>{dateLabel(p.date)}</text>))}
 {!empty&&data.length<=30&&data.map((p,i)=><circle key={'dot-'+i} cx={x(i)} cy={y(p.value)} r="3" fill={color(p.value)} stroke="#11191e" strokeWidth="1"/>)}
 {!empty&&data.map((p,i)=><circle key={i} cx={x(i)} cy={y(p.value)} r="10" fill="transparent" onPointerEnter={()=>setHover(i)} onPointerDown={()=>setHover(i)}/>)}
 {focused&&<g><line x1={x(hover)} x2={x(hover)} y1={t} y2={h-b} stroke="#adbec9" strokeDasharray="4 4"/><circle cx={x(hover)} cy={y(focused.value)} r="5" fill={color(focused.value)} stroke="#11191e" strokeWidth="2"/></g>}
 </svg>{focused&&<div className="chart-tooltip">{dateLabel(focused.date)}{focused.strategy?' · '+(STRATEGIES.find(s=>s.id===focused.strategy)?.name||''):''} · {money(focused.value,2)}{focused.pnl!=null&&<span className={sign(focused.pnl)}> · Trade {focused.pnl>0?'+':''}{money(focused.pnl,2)}</span>}</div>}{empty&&<div className="chart-empty"><b>Ready for your first trading day</b><span>Add a completed position to start your curve.</span></div>}</div>
}
function Stat({label,value,sub,tone}){return <div className="stat"><div className="label">{label}</div><strong className={tone||''}>{value}</strong><div className="sub">{sub}</div></div>}
function Entry({entry,onClose,onSave,onDelete,selected,busy,syncError,defaultFees}){
const first=STRATEGIES.find(s=>s.id===selected)||STRATEGIES[0];
const [form,setForm]=useState(entry?{...entry}: {date:today(),strategy:first.id,platform:'Option Omega',account:'',lots:first.lots,premium:'',pnl:'',fees:'0',notes:''});
const [autoFees,setAutoFees]=useState(!entry||!!entry.feeSettings);
const [rate,setRate]=useState((entry?.feeSettings||defaultFees).cents);
const feeSettings={cents:Number(rate)};
const autoTotal=rate===''?null:calculatedFees(form.strategy,form.lots,feeSettings);
const actualFees=autoFees?autoTotal:Number(form.fees);
const set=(k,v)=>setForm(f=>({...f,[k]:v}));
const [error,setError]=useState('');
function submit(e){e.preventDefault();if(busy)return;const row={...form,id:entry?.id||crypto.randomUUID(),lots:Number(form.lots),premium:Number(form.premium),pnl:Number(form.pnl),fees:actualFees,feeSettings:autoFees?feeSettings:null};if(form.pnl===''||form.premium===''||!validRow(row)){setError('Enter valid amounts and a positive contract count.');return}onSave(row)}
return <div className="overlay" onClick={onClose}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="entry-title" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">TRADE JOURNAL</div><h2 id="entry-title">{entry?'Edit trade':'Log a trade'}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close">×</button></div><form onSubmit={submit} className="entry-form"><fieldset disabled={busy} className="entry-fields"><label>Trading date (PT)<input type="date" value={form.date} onChange={e=>set('date',e.target.value)} required/></label><label>Strategy<select value={form.strategy} onChange={e=>setForm(f=>({...f,strategy:e.target.value,lots:entry?f.lots:STRATEGIES.find(s=>s.id===e.target.value).lots}))}>{STRATEGIES.map(s=><option key={s.id} value={s.id}>{s.name} — {s.type}</option>)}</select></label><label>Platform<select value={form.platform} onChange={e=>set('platform',e.target.value)}><option>Option Omega</option><option>Option Alpha</option><option>Manual / other</option></select></label><label>Account (optional)<input value={form.account} placeholder="e.g. Account 1" onChange={e=>set('account',e.target.value)}/></label><label>Contracts<input type="number" min="1" step="1" value={form.lots} onChange={e=>set('lots',e.target.value)} required/></label><label>Premium collected ($ total)<input type="number" min="0" step=".01" placeholder="600.00" value={form.premium} onChange={e=>set('premium',e.target.value)} required/><small>For $3.00 credit × 2 lots, enter $600.</small></label><label>Realized gross P/L ($)<input type="number" step=".01" placeholder="−700 or 300" value={form.pnl} onChange={e=>set('pnl',e.target.value)} required/><small>Enter losses as negative values.</small></label><div className="fee-field">{autoFees&&<label>Fee per option contract (cents)<input type="number" min="0" max="100000" step="1" required value={rate} onChange={e=>setRate(e.target.value)}/></label>}<label>Total commissions & fees ($)<input type="number" min="0" step=".01" value={autoFees?(autoTotal==null?'':autoTotal.toFixed(2)):form.fees} readOnly={autoFees} onChange={e=>set('fees',e.target.value)} required/></label><label className="fee-toggle"><input type="checkbox" checked={autoFees} onChange={e=>{if(!e.target.checked&&autoTotal!=null)set('fees',autoTotal.toFixed(2));setAutoFees(e.target.checked)}}/> Calculate automatically</label><small>{autoFees?(STRATEGIES.find(s=>s.id===form.strategy)?.type==='Iron condor'?4:2)+' legs per lot · opening only':'Enter actual total fees. Use zero if P/L already includes fees.'}</small></div><label className="full">Notes (optional)<textarea value={form.notes} onChange={e=>set('notes',e.target.value)} placeholder="Fill quality, market conditions, anything unusual…" rows="2"/></label><div className="full preview"><span>Net result</span><strong className={sign(Number(form.pnl)-(actualFees??0))}>{form.pnl===''?'—':money(Number(form.pnl)-(actualFees??0),2)}</strong></div>{(error||syncError)&&<p className="full negative" role="alert">{error||syncError}</p>}<div className="full actions">{entry&&<button type="button" className="danger delete-trade" onClick={()=>onDelete(entry.id)}>Delete trade</button>}<button type="button" className="secondary" onClick={onClose}>Cancel</button><button type="submit" className="primary">{busy?'Saving…':entry?'Save changes':'Save trade'}</button></div></fieldset></form></section></div>
}
function TradeHistoryScroll({count,children}){
 const ref=useRef(null);
 useLayoutEffect(()=>{
  const wrapper=ref.current,table=wrapper?.querySelector('table');
  if(!wrapper||!table)return;
  const measure=()=>{
   const tenth=table.tBodies[0]?.rows[9];
   if(count<=10||!tenth){wrapper.style.maxHeight='';return}
   const height=tenth.getBoundingClientRect().bottom-table.getBoundingClientRect().top;
   const horizontalScrollbar=wrapper.offsetHeight-wrapper.clientHeight;
   wrapper.style.maxHeight=Math.ceil(height+horizontalScrollbar+1)+'px';
  };
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(table);observer.observe(wrapper);
  return ()=>observer.disconnect();
 },[count]);
 return <div ref={ref} className="table-scroll" tabIndex={0} role="region" aria-label="Trade history table">{children}</div>
}
function App({data,saveData,signOut,busy,error}){
 const [selected,setSelected]=useState('all'),[modal,setModal]=useState(null),[settings,setSettings]=useState(false),[capital,setCapital]=useState(data.capital),[notice,setNotice]=useState(''),[feeForm,setFeeForm]=useState(data.feeSettings||DEFAULT_FEES);
 const file=useRef(),ledgerRef=useRef();

 const all=selected==='all',filtered=all?data.rows:data.rows.filter(r=>r.strategy===selected),m=metrics(filtered,all?data.capital:0);
 const annual=annualizedPerformance(filtered,data.capital,data.rows);
 const annualPeriod=annual.days<2?'Need multiple calendar days':annual.days<365?'Provisional · '+annual.days+' days':annual.days+' calendar days';
 const active=STRATEGIES.find(s=>s.id===selected);
 async function save(r){if(await saveData({...data,rows:upsertTrade(data.rows,r)})){setModal(null);setNotice(modal?.id?'Trade updated. All statistics recalculated.':'Trade saved.');}}
 async function remove(id){if(window.confirm('Delete this trade?')&&await saveData({...data,rows:data.rows.filter(r=>r.id!==id)})){setModal(null);setNotice('Trade deleted. All statistics recalculated.')}}
 async function importData(e){const f=e.target.files?.[0];e.target.value='';if(!f)return;let obj;try{obj=JSON.parse(await f.text());if(!validJournal(obj))throw Error()}catch{setNotice('Invalid backup. Your original data was kept.');return}if(window.confirm('Replace your current cloud journal with this backup?')&&await saveData({capital:obj.capital,rows:obj.rows,feeSettings:obj.feeSettings||data.feeSettings||DEFAULT_FEES})){setSettings(false);setNotice('Backup restored.')}}
 const monthly=Object.entries(filtered.reduce((acc,r)=>{const key=r.date.slice(0,7);acc[key]=(acc[key]||0)+net(r);return acc},{})).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12);
 return <><header><div className="topbar"><div className="brand"><div className="mark">S<span>↗</span></div><div><b>SPX Journal</b><small>Personal trading workspace</small></div></div><div className="head-actions"><button className="secondary" disabled={busy} onClick={()=>{setCapital(data.capital);setFeeForm(data.feeSettings||DEFAULT_FEES);setSettings(true)}}>⚙ <span>Settings</span></button><button className="primary" disabled={busy} onClick={()=>setModal({})}>＋ <span>Log trade</span></button></div></div></header><main><section className="intro"><div><h1>{all?'Portfolio overview':active.name+' performance'}</h1><p>{all?'Your four strategies, one clear view.':active.type+' · '+active.time+' · cumulative net P/L'}</p></div><div className="intro-actions"><button className="secondary manage-trades" onClick={()=>ledgerRef.current?.scrollIntoView({behavior:"smooth",block:"start"})}>✎ Manage trades</button></div></section><nav aria-label="Strategy view" className="tabs">{[{id:'all',name:'All'},...STRATEGIES].map(s=><button key={s.id} onClick={()=>setSelected(s.id)} aria-pressed={selected===s.id} className={selected===s.id?'active':''}>{s.id!=='all'&&<i style={{background:s.color}}/>}{s.name}</button>)}</nav>{error&&!modal&&!settings&&<div className="warning" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss">×</button></div>}<section className="stats"><Stat label={all?'Account equity (tracked)':'Net P/L'} value={money(all?m.equity:m.total)} sub={all?'Starting capital '+money(data.capital):'After recorded fees'} tone={sign(m.total)}/><Stat label={all?'Total net P/L':'Average P/L / trade'} value={all?money(m.total):fmt(m.avg)} sub={all?pct(m.total/data.capital)+' return':'Per completed position'} tone={sign(all?m.total:m.avg)}/><Stat label="Win rate" value={pct(m.winRate)} sub={m.wins+' wins · '+m.losses+' losses · '+m.flat+' flat'}/><Stat label="Profit factor" value={num(m.factor)} sub="Net winners / net losers"/><Stat label="Max drawdown (daily)" value={all?(m.dd?'-'+pct(m.ddPct):'0.0%'):money(-m.dd)} sub={all?money(-m.dd)+' peak to trough':pct(annual.ddPct)+' of reference equity'} tone={m.dd?'negative':''}/><Stat label="CAGR" value={pct(annual.cagr)} sub={annualPeriod} tone={sign(annual.cagr)}/><Stat label="MAR ratio" value={num(annual.mar)} sub={annual.cagr==null?'Awaiting performance data':annual.ddPct===0?'No drawdown recorded':annual.days<365?'Provisional · CAGR / drawdown':'CAGR / max drawdown'} tone={sign(annual.mar)}/><Stat label="Premium captured" value={pct(m.capture)} sub={money(m.premium)+' gross credit'}/></section>{!all&&<p className="metric-note">CAGR, drawdown % and MAR use {money(data.capital)} as reference capital, not a separate strategy account.</p>}
 <section className="panel equity"><div className="panel-head"><div><h2>{all?'Equity curve':'Cumulative P/L curve'}</h2><p>Trade-by-trade realized results · Pacific Time</p></div><div className="chart-key"><span><i/> Above {all?'starting capital':'zero'}</span><span><i className="loss-dot"/> Below {all?'starting capital':'zero'}</span></div></div><Chart key={selected} data={m.curve} all={all} empty={!m.count}/><div className="chart-foot"><span>{m.count} completed trades</span><span>{m.contracts} contracts</span><span>{m.dayCount} trading days</span><span>{money(m.fees,2)} fees</span></div></section>
 <div className="lower"><section className="panel strategy"><div className="panel-head"><div><h2>{all?'Strategy breakdown':'Trade statistics'}</h2><p>{all?'Select a strategy to explore its results.':'Performance per completed position.'}</p></div></div>{all?<div className="strategy-list">{STRATEGIES.map(s=>{const a=metrics(data.rows.filter(r=>r.strategy===s.id));return <button key={s.id} className="strategy-row" onClick={()=>setSelected(s.id)}><i style={{background:s.color}}/><div><b>{s.name}</b><small>{s.type} · {a.count} trades</small></div><div className="row-value"><b className={sign(a.total)}>{money(a.total)}</b><small>{pct(a.winRate)} win rate</small></div><span className="arrow">›</span></button>})}</div>:<div className="detail-list">{[['Average winner',fmt(m.avgWin)],['Average loser',fmt(m.avgLoss)],['Total premium',money(m.premium)],['Average net P/L',fmt(m.avg)],['Contracts',m.contracts],['Total fees',money(m.fees,2)]].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}</div>}</section><section className="panel"><div className="panel-head"><div><h2>Monthly performance</h2><p>Realized net P/L by month</p></div></div>{monthly.length?<div className="months">{monthly.map(([k,v])=><div key={k}><span>{k}</span><div className="bar-track"><i style={{width:Math.max(2,Math.abs(v)/Math.max(...monthly.map(x=>Math.abs(x[1])),1)*100)+'%',background:v>=0?'#65d6b1':'#f18491'}}/></div><b className={sign(v)}>{money(v)}</b></div>)}</div>:<div className="blank">Monthly results appear as you record trades.</div>}</section></div>
 <section className="panel ledger" ref={ledgerRef}><div className="panel-head"><div><h2>Trade history</h2><p>{all?'All strategies':active.name} · select Edit to update a trade</p></div><button className="secondary" onClick={()=>download('spx-trades.csv',csv(filtered),'text/csv')}>↧ CSV</button></div>{filtered.length?<TradeHistoryScroll count={filtered.length}><table><thead><tr>{['Action','Date (PT)','Strategy','Platform','Account','Lots','Premium','Net P/L','Result'].map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{[...filtered].sort((a,b)=>b.date.localeCompare(a.date)).map(r=><tr key={r.id}><td className="edit-cell"><button className="edit-trade" disabled={busy} onClick={()=>setModal(r)}>✎ Edit</button></td><td>{r.date}</td><td>{STRATEGIES.find(s=>s.id===r.strategy).name}</td><td>{r.platform}</td><td>{r.account||'—'}</td><td>{r.lots}</td><td>{money(r.premium,2)}</td><td className={sign(net(r))}>{money(net(r),2)}</td><td><span className={'result '+sign(net(r))}>{net(r)>0?'Win':net(r)<0?'Loss':'Flat'}</span></td></tr>)}</tbody></table></TradeHistoryScroll>:<div className="blank history-empty"><b>No trades recorded yet</b><button className="secondary" disabled={busy} onClick={()=>setModal({})}>＋ Add your first trade</button></div>}</section><footer>Private journal · synced via Supabase · export backups regularly. <span>No broker connection.</span></footer>
 </main>{modal&&<Entry entry={modal.id?modal:null} selected={selected} onClose={()=>{if(!busy)setModal(null)}} onSave={save} onDelete={remove} busy={busy} syncError={error} defaultFees={data.feeSettings||DEFAULT_FEES}/>}
 {settings&&<div className="overlay" onClick={()=>{if(!busy)setSettings(false)}}><section className="modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e=>e.stopPropagation()}><div className="modal-head"><h2 id="settings-title">Journal settings</h2><button className="icon-btn" onClick={()=>{if(!busy)setSettings(false)}} aria-label="Close">×</button></div><label>Starting capital ($)<input type="number" min="1" value={capital} onChange={e=>setCapital(e.target.value)}/></label><h3>Default commissions</h3><label>Fee rate (cents)<input type="number" min="0" max="100000" step="1" value={feeForm.cents} onChange={e=>setFeeForm(f=>({...f,cents:e.target.value}))}/><small>70 cents = $0.70 per option contract, opening only. Applies to new trades.</small></label><button className="primary" disabled={busy||feeForm.cents===''||!validFeeSettings({...feeForm,cents:Number(feeForm.cents)})||!Number.isFinite(Number(capital))||Number(capital)<=0} onClick={async()=>{const feeSettings={...feeForm,cents:Number(feeForm.cents)};if(Number(capital)>0&&Number.isFinite(Number(capital))&&feeForm.cents!==''&&validFeeSettings(feeSettings)&&await saveData({...data,capital:Number(capital),feeSettings})){setSettings(false);setNotice('Journal settings saved.')}}}>Save settings</button>{error&&<p className="negative" role="alert">{error}</p>}<hr/><h3>Data & backup</h3><p>Your records are saved to your private cloud journal. Export JSON backups regularly. Import replaces the cloud journal on all devices.</p><button className="secondary" onClick={()=>download('spx-journal-backup.json',JSON.stringify({version:1,...data},null,2),'application/json')}>Export full backup</button><button className="secondary" disabled={busy} onClick={()=>file.current.click()}>Import backup (replace)</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={importData}/><hr/><button className="secondary" disabled={busy} onClick={signOut}>Sign out</button><p className="sub">The chart shows completed trades in date and log order. Max drawdown and MAR use daily totals. The chart does not represent intraday market prices; deposits and withdrawals are not tracked.</p></section></div>}</>
}
function LocalBackup(){return <button className="secondary" onClick={()=>download('spx-journal-local-backup.json',JSON.stringify({version:1,...load()},null,2),'application/json')}>Export previous browser journal</button>}
function Login({error:externalError}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();if(busy)return;setBusy(true);setError('');try{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;setPassword('')}catch(e){setError(e.message||'Unable to sign in.')}finally{setBusy(false)}}
 return <div className="auth-screen"><section className="panel auth-panel"><div className="brand"><div className="mark">S<span>↗</span></div><b>SPX Journal</b></div><h1>Sign in</h1><p>Access your private trading journal on any device.</p><form onSubmit={submit}><label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{(error||externalError)&&<p role="alert" className="negative">{error||externalError}</p>}<button className="primary" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form><LocalBackup/></section></div>
}
function CloudJournal({session}){
 const uid=session.user.id;
 const [snapshot,setSnapshot]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const locked=useRef(false);
 async function perform(action){if(locked.current)return false;locked.current=true;setBusy(true);setError('');try{await action();return true}catch(e){setError(e.message||'Unable to connect. Please try again.');return false}finally{locked.current=false;setBusy(false)}}
 const refresh=()=>perform(async()=>setSnapshot(await readJournal(supabase,uid)));
 useEffect(()=>{refresh()},[uid]);
 const saveData=journal=>perform(async()=>setSnapshot(await writeJournal(supabase,uid,journal,snapshot.revision)));
 const signOut=()=>perform(async()=>{const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error});
 if(!snapshot)return <div className="auth-screen"><section className="panel auth-panel"><h2>Loading your journal</h2>{error?<p className="negative" role="alert">{error}</p>:<p>Connecting to your private cloud data…</p>}<button className="secondary" disabled={busy} onClick={refresh}>Retry</button><button className="secondary" disabled={busy} onClick={signOut}>Sign out</button><LocalBackup/></section></div>;
 return <App data={snapshot.data} saveData={saveData} signOut={signOut} busy={busy} error={error}/>;
}
function Root(){
 const [session,setSession]=useState(undefined);
 useEffect(()=>{if(!supabase)return;const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>setSession(next));return ()=>subscription.unsubscribe()},[]);
 if(!supabase)return <div className="auth-screen"><section className="panel auth-panel"><h2>Connect SPX Journal</h2><p>Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local, then restart or rebuild the app.</p><LocalBackup/></section></div>;
 if(session===undefined)return <div className="auth-screen"><p>Checking your session…</p></div>;
 return session?<CloudJournal key={session.user.id} session={session}/>:<Login/>;
}
createRoot(document.getElementById('root')).render(<Root/>);
