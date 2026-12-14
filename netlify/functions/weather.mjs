const locations=[
 ['서귀포시',33.2541,126.5601,/서귀포/],['성산',33.4496,126.9165,/성산|일출봉/],['애월',33.4645,126.3184,/애월/],['우도',33.5058,126.9544,/우도/],
 ['제주시',33.4996,126.5312,/제주|모이소/],['서울',37.5665,126.978,/서울/],['부산',35.1796,129.0756,/부산/],['인천',37.4563,126.7052,/인천/],
 ['대구',35.8714,128.6014,/대구/],['대전',36.3504,127.3845,/대전/],['광주광역시',35.1595,126.8526,/광주광역시/],['울산',35.5384,129.3114,/울산/],['세종',36.4801,127.289,/세종/],
 ['수원',37.2636,127.0286,/수원/],['강릉',37.7519,128.8761,/강릉/],['전주',35.8242,127.148,/전주/],['청주',36.6424,127.489,/청주/],['춘천',37.8813,127.7298,/춘천/],['포항',36.019,129.3435,/포항/],['목포',34.8118,126.3922,/목포/]
];
const kst=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const api='https://api.openweathermap.org';
const source={title:'OpenWeather',url:'https://openweathermap.org/'};
const clock=86400000;
const weatherCache=new Map();
const cacheMs=180000;
const say=(result,sources=[])=>({result,sources});
const round=v=>Math.round(v*10)/10;
const allNums=(...n)=>n.every(Number.isFinite);
async function getJSON(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(4500),redirect:'error'});
 if(!r.ok)throw Object.assign(new Error('Weather service request failed'),{status:r.status});
 return r.json();
}
async function choose(location,key){
 const q=location.trim();
 if(!q)return locations[4];
 if(/^(?:한국|대한민국|전국|남한|제주 전역|광주)$/.test(q))return null;
 const matches=locations.filter(x=>x[3].test(q));
 const selected=matches.filter(x=>x[0]!=='제주시'||!matches.some(m=>['서귀포시','성산','애월','우도'].includes(m[0])));
 if(selected.length===1)return selected[0];
 if(selected.length>1||!/^[가-힣A-Za-z][가-힣A-Za-z .-]{0,27}$/.test(q))return null;
 if(!key)return null;
 const u=new URL('/geo/1.0/direct',api);
 u.search=new URLSearchParams({q:q+',KR',limit:'5',appid:key});
 const raw=await getJSON(u);
 const norm=v=>String(v||'').toLowerCase().replace(/[ .-]/g,'');
 const sameName=n=>norm(n)===norm(q)||norm(n).replace(/[시군구]$/,'')===norm(q).replace(/[시군구]$/,'');
 const candidates=Array.isArray(raw)?raw.filter(x=>x.country==='KR'&&allNums(x.lat,x.lon)&&(sameName(x.local_names?.ko)||sameName(x.name))):[];
 if(!candidates.length||candidates.some(x=>Math.hypot(x.lat-candidates[0].lat,x.lon-candidates[0].lon)>0.1))return null;
 const x=candidates[0];return [x.local_names?.ko||x.name,x.lat,x.lon];
}
function label(key,when){const [y,m,d]=key.split('-').map(Number);return y+'년 '+m+'월 '+d+'일 '+({current:'현재',today:'오늘',tomorrow:'내일',day_after:'모레'})[when];}
export async function getWeather(args,key,now=new Date()){
 const location=typeof args?.location==='string'?args.location.trim():'';
 const when=args?.when===undefined?'current':args.when;
 if(location.length>28||!['current','today','tomorrow','day_after'].includes(when))return say('국내 도시 이름과 오늘, 내일, 모레 중 언제인지 알려줍서.');
 let p;
 try{p=await choose(location,key);}catch{console.warn('weather_geocoding_unavailable');return say('지역을 확인하지 못했수다. 제주시나 서울처럼 가까운 도시 이름으로 다시 물어봅서.');}
 if(!p)return say('어느 도시 날씨가 궁금하우꽈? 제주시, 서귀포, 서울, 부산처럼 도시를 하나만 알려줍서.');
 const [name,lat,lon]=p;
 const day=kst.format(new Date(+now+({current:0,today:0,tomorrow:1,day_after:2})[when]*clock));
 const id=[name,lat,lon,when,day,key?'openweather':'fallback'].join('|');
 const saved=weatherCache.get(id);if(saved&&Date.now()-saved.at<cacheMs)return saved.data;
 const remember=data=>{data={...data,location:name};if(weatherCache.size>=64)weatherCache.delete(weatherCache.keys().next().value);weatherCache.set(id,{at:Date.now(),data});return data;};
 if(key)try{
  const u=new URL('/data/2.5/'+(when==='current'?'weather':'forecast'),api);
  u.search=new URLSearchParams({lat,lon,units:'metric',lang:'kr',appid:key});
  const d=await getJSON(u);
  if(when==='current'&&allNums(d.main?.temp,d.wind?.speed))return remember(say(label(day,when)+' '+name+' 날씨는 '+(d.weather?.[0]?.description||'기상 상태 미확인')+', 기온 '+round(d.main.temp)+'도, 바람 초속 '+round(d.wind.speed)+'미터우다. OpenWeather 기준이우다.',[source]));
  const hours=(Array.isArray(d.list)?d.list:[]).filter(x=>Number.isFinite(x.dt)&&kst.format(new Date(x.dt*1000))===day&&allNums(x.main?.temp,x.pop));
  if(!hours.length)throw Error('No forecast samples');
  const lows=hours.map(x=>x.main.temp), pops=hours.map(x=>x.pop);
  return remember(say(label(day,when)+' '+name+' 예보우다. 조회된 3시간 단위 예보 기준 기온 '+round(Math.min(...lows))+'도에서 '+round(Math.max(...lows))+'도, 가장 높은 강수확률은 '+Math.round(100*Math.max(...pops))+'퍼센트우다. OpenWeather 기준이우다.',[source]));
 }catch(e){console.warn('openweather_unavailable',{status:Number.isInteger(e.status)?e.status:null});}
 try{
  const u=new URL('https://api.open-meteo.com/v1/forecast');
  u.search=new URLSearchParams({latitude:lat,longitude:lon,current:'temperature_2m,wind_speed_10m',daily:'temperature_2m_min,temperature_2m_max,precipitation_probability_max',wind_speed_unit:'ms',timezone:'Asia/Seoul',forecast_days:'3'});
  const d=await getJSON(u);
  const credit=[{title:'Open-Meteo 대체 조회',url:'https://open-meteo.com/'}];
  const foot=' OpenWeather 대신 Open-Meteo 기준이우다.';
  if(when==='current'&&allNums(d.current?.temperature_2m,d.current?.wind_speed_10m))return remember(say(label(day,when)+' '+name+' 기온은 '+round(d.current.temperature_2m)+'도, 바람은 초속 '+round(d.current.wind_speed_10m)+'미터우다.'+foot,credit));
  const i=d.daily?.time?.indexOf(day)??-1;
  const lo=d.daily?.temperature_2m_min?.[i], hi=d.daily?.temperature_2m_max?.[i], pop=d.daily?.precipitation_probability_max?.[i];
  if(i<0||!allNums(lo,hi,pop))throw Error('No usable forecast');
  return remember(say(label(day,when)+' '+name+' 예보는 최저 '+round(lo)+'도, 최고 '+round(hi)+'도, 강수확률은 최대 '+Math.round(pop)+'퍼센트우다.'+foot,credit));
 }catch{return say('지금은 '+name+' 날씨 자료를 받지 못했수다. 잠시 뒤 다시 물어봅서.');}
}
