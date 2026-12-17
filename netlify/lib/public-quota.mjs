import {createHmac} from 'node:crypto';
import {getStore} from '@netlify/blobs';
const caps={voice:[60,6],speech:[130,20],text:[240,30],web:[30,6],catalog:[450,45],weather:[100,20]};
export function grouping(route,purpose){return route==='/realtime/session'?(purpose==='read-text'?'speech':'voice'):route==='/web/search'?'web':route==='/moiso/catalog'?'catalog':route==='/weather'?'weather':'text';}
// Daily limits shared across all instances. Strong reads + conditional writes prevent quota races.
export async function consume(kind,ip,secret,backend){
 if(!caps[kind]||!ip||ip==='unknown'||!secret)return 'unavailable';
 const [totalCap,ipCap]=caps[kind];
 const now=new Date(Date.now()+9*3600000);
 const day=now.toISOString().slice(0,10);
 const store=backend||getStore({name:'orbang-public-quota-v1',consistency:'strong',fetch:(target,init)=>fetch(target,{...init,signal:AbortSignal.timeout(2000)})});
 const key='day-'+(Math.floor(now.getTime()/86400000)%3)+'-'+kind;
 const anon=createHmac('sha256',secret).update(day+':'+ip).digest('hex').slice(0,24);
 for(let i=0;i<5;i++){
  const state=await store.getWithMetadata(key,{type:'json'});
  const data=state?.data?.day===day?state.data:{day,total:0,actors:{}};
  if(data.total>=totalCap||(data.actors[anon]||0)>=ipCap)return 'limit';
  data.total++;
  data.actors[anon]=(data.actors[anon]||0)+1;
  const res=await store.setJSON(key,data,state?{onlyIfMatch:state.etag}:{onlyIfNew:true});
  if(res.modified)return 'ok';
 }
 return 'unavailable';
}
