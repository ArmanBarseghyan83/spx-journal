import {createClient} from '@supabase/supabase-js';
import {validRow,validFeeSettings} from './stats.js';

const url=import.meta.env?.VITE_SUPABASE_URL?.trim();
const key=import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const supabase=url && key && key.startsWith('sb_publishable_') ? createClient(url,key) : null;
export const initial={capital:80000,rows:[]};
export function validJournal(d){
 return d && Number.isFinite(d.capital) && d.capital>0 && Array.isArray(d.rows) && d.rows.every(validRow) && (d.feeSettings==null||validFeeSettings(d.feeSettings)) && new Set(d.rows.map(r=>r.id)).size===d.rows.length;
}
const fields='journal_data,revision';
export async function readJournal(client,uid){
 const {data,error}=await client.from('trading_journal').select(fields).eq('user_id',uid).maybeSingle();
 if(error)throw error;
 if(!data)return {data:initial,revision:null};
 if(!validJournal(data.journal_data)||!Number.isSafeInteger(data.revision)||data.revision<0)throw Error('Cloud journal format is invalid. No data was overwritten.');
 return {data:data.journal_data,revision:data.revision};
}
export async function writeJournal(client,uid,journal,revision){
 if(!validJournal(journal))throw Error('Invalid journal data.');
 const table=client.from('trading_journal');
 const record={journal_data:journal,revision:revision===null?0:revision+1,updated_at:new Date().toISOString()};
 const query=revision===null?table.insert({...record,user_id:uid}):table.update(record).eq('user_id',uid).eq('revision',revision);
 const {data,error}=await query.select(fields).maybeSingle();
 if(error?.code==='23505'||(!error&&!data))throw Error('Another device saved newer data. Cancel this edit, reload the page in your browser, and re-enter it. Your changes were not applied.');
 if(error)throw error;
 return {data:data.journal_data,revision:data.revision};
}
