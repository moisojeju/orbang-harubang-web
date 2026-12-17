import {getStore} from '@netlify/blobs';
import seed from './moiso-seed.json' with {type:'json'};
import {getProduct,idsFromXml,readPage,sitemap,rank,recommendIntent,budgetBounds} from './moiso-catalog.mjs';
const storeName='moiso-public-catalog-v1', partitions=24;
const useStore=()=>getStore({name:storeName,consistency:'eventual',fetch:(target,init)=>fetch(target,{...init,signal:AbortSignal.timeout(1800)})});
const rows=new Map(seed.items.map(p=>[p.id,p]));
let cached, cachedAt=0;
const checking=new Map();
function liveProduct(id){
 const existing=checking.get(id);
 if(existing&&Date.now()-existing.at<30000)return existing.promise;
 if(checking.size>512)for(const [key,value] of checking)if(Date.now()-value.at>=30000)checking.delete(key);
 const promise=getProduct(id).catch(e=>{checking.delete(id);throw e;});
 checking.set(id,{at:Date.now(),promise});return promise;
}
export async function catalog(){
 if(cached&&Date.now()-cachedAt<10*60*1000)return cached;
 cachedAt=Date.now();
 cached=(async()=>{
  const out=new Map(rows);
  try{
   const store=useStore();
   const shards=await Promise.allSettled(Array.from({length:partitions},(_,i)=>store.get('batch-'+i,{type:'json'})));
   for(const s of shards)if(s.status==='fulfilled'&&Array.isArray(s.value?.ids)&&Array.isArray(s.value?.items)){
    const {ids,items,shard}=s.value;
    if(!Number.isInteger(shard)||shard<0||shard>=partitions)continue;
    const active=new Set(ids);
    for(const id of out.keys())if(id%partitions===shard&&!active.has(id))out.delete(id);
    for(const p of items){if(active.has(p.id))out.set(p.id,p);}
   }
  }catch{}
  return [...out.values()];
 })();
 return cached;
}
export async function refresh(shard){
 const xml=await readPage(sitemap,5500);const ids=idsFromXml(xml||'').filter(id=>id%partitions===shard);
 if(!xml||idsFromXml(xml).length<10||!Number.isInteger(shard)||shard<0||shard>=partitions)throw Error('Cannot verify public sitemap');
 const store=useStore();
 const old=await store.get('batch-'+shard,{type:'json'}).catch(()=>null);
 const previous=new Map((old?.items||[]).map(p=>[p.id,p]));
 // Bound run time; missing entries are filled on the next pass, never invented.
 const candidates=ids.slice().sort((a,b)=>String(previous.get(a)?.checkedAt||'').localeCompare(String(previous.get(b)?.checkedAt||''))).slice(0,25);
 const until=Date.now()+18500;
 await Promise.all(Array.from({length:7},async()=>{while(candidates.length&&Date.now()<until-5300){
  const id=candidates.shift();
  try{const p=await getProduct(id);if(p)previous.set(id,p);else previous.delete(id);}catch{}
 }}));
 const items=ids.flatMap(id=>previous.has(id)?[previous.get(id)]:[]);
 await store.setJSON('batch-'+shard,{shard,ids,items,at:new Date().toISOString()});
 return {shard,known:ids.length,readable:items.length};
}
export async function lookup(question,selectedId){
 if(/(?:[$€£¥]\s*\d|\d[\d.,]*\s*(?:usd|dollars?|eur|euros?|jpy|yen|cny|yuan|위안|엔|달러|유로)\b)/iu.test(question))return {products:[],matched:0,foreignCurrency:true,source:'https://www.jejumoiso.com/ALL'};
 const items=await catalog(), id=Number(selectedId)||null;
 // Explicit IDs are never fetched unless present in the public catalogue.
 const picked=rank(items,question,id).slice(0,recommendIntent(question)&&!id?8:5);
 const {max,min}=budgetBounds(question);
 const rec=recommendIntent(question)&&!id;
 const verified=await Promise.allSettled(picked.map(p=>liveProduct(p.id)));
 const products=verified.flatMap(x=>x.status==='fulfilled'&&x.value?[x.value]:[])
  .filter(p=>!rec||['InStock','LimitedAvailability'].includes(p.stock))
  .filter(p=>max===undefined||(p.price!==null&&p.price<=max&&(min===undefined||p.price>=min)))
  .slice(0,rec?3:5);
 return {products, matched:picked.length, catalogCount:items.length, maxBudget:max??null,minBudget:min??null, live:true, source:'https://www.jejumoiso.com/ALL'};
}
