// Read-only public catalogue. URLs are fixed to the merchant, never supplied by a visitor.
const root='https://www.jejumoiso.com';
export const sitemap=root+'/sitemap.xml';
export const productUrl=id=>root+'/shop_view/'+id;
const idOk=id=>/^[1-9][0-9]{0,8}$/.test(String(id));
const imageHosts=new Set(['cdn.imweb.me','cdn-optimized.imweb.me']);
function plain(x,n=500){
 return String(x??'').replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#[0-9]+|amp|nbsp|quot|apos|lt|gt|times);/gi,(_,a)=>{
  if(a[0]!=='#')return ({amp:'&',nbsp:' ',quot:'"',apos:"'",lt:'<',gt:'>',times:'×'})[a.toLowerCase()]||' ';
  const i=a[1].toLowerCase()==='x'?parseInt(a.slice(2),16):Number(a.slice(1));return i>31&&i<0x110000?String.fromCodePoint(i):' ';
 }).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
}
function image(x){try{const u=new URL(x);if(u.protocol==='https:'&&imageHosts.has(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.hash)return u.href.slice(0,500);}catch{}return '';}
function jsonLd(html){return [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{try{const j=JSON.parse(m[1]);return Array.isArray(j)?j:j['@graph']||[j];}catch{return [];}});}
const nodesOf=(nodes,t)=>nodes.filter(x=>x?.['@type']===t);
function attrMeta(html,name){
 for(const m of html.matchAll(/<meta\b[^>]*>/gi)){
  if(!new RegExp('(?:name|property)\\s*=\\s*["\']'+name+'["\']','i').test(m[0]))continue;
  return m[0].match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(x=>x!==undefined)||'';
 }
 return '';
}
export function idsFromXml(s){return [...new Set([...s.matchAll(/<loc>https:\/\/(?:www\.)?jejumoiso\.com\/shop_view\/([1-9][0-9]{0,8})<\/loc>/g)].map(m=>Number(m[1])))].sort((a,b)=>a-b);}
export function parseProduct(html,id){
 if(!idOk(id)||/noindex/i.test(attrMeta(html,'robots')))return null;
 const nodes=jsonLd(html);const p=nodesOf(nodes,'Product').find(p=>[p.offers].flat().some(o=>{
  try{const u=new URL(o.url);return ['jejumoiso.com','www.jejumoiso.com'].includes(u.hostname)&&(u.searchParams.get('idx')===String(id)||u.pathname==='/shop_view/'+id);}catch{return false;}
 }));
 if(!p||typeof p.name!=='string')return null;
 const o=Array.isArray(p.offers)?p.offers[0]:p.offers;
 const title=plain(p.name,160);if(!title)return null;
 const visible=html.match(/<[^>]+class=["'][^"']*\breal_price\b[^"']*["'][^>]*>\s*([0-9][0-9,]*)\s*원\s*</i);
 const offer=o?.price!==''&&o?.price!==null?Number(o?.price):NaN;
 const onPage=visible?Number(visible[1].replace(/,/g,'')):null;
 const price=o?.priceCurrency==='KRW'&&Number.isSafeInteger(offer)&&offer>=0&&(onPage===null||onPage===offer)?offer:null;
 const availability=String(o?.availability||'').split('/').pop();
 const stock=['InStock','OutOfStock','SoldOut','PreOrder','Discontinued','LimitedAvailability','BackOrder'].includes(availability)?availability:null;
 const photos=[...new Set([p.image].flat().map(x=>image(typeof x==='string'?x:x?.url||x?.contentUrl)).filter(Boolean))].slice(0,22);
 const categories=[...new Set(nodesOf(nodes,'BreadcrumbList').flatMap(b=>(b.itemListElement||[]).slice(0,-1).map(i=>plain(i.name,70))))].filter(x=>!['ALL','브랜드작가','Shop'].includes(x));
 const descriptions=[plain(attrMeta(html,'og:description'),330),plain(p.description,500)].filter((v,i,a)=>v&&a.indexOf(v)===i);
 const detailMarkup=html.match(/<template\b[^>]*id=["']prodDetailPC["'][^>]*>([\s\S]*?)<\/template>/i)?.[1]||'';
 const safeMarkup=detailMarkup.replace(/<(script|style|iframe|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const detailText=plain(safeMarkup.replace(/<img\b[^>]*>/gi,' '),1600);
 const detailImages=[...new Set([...safeMarkup.matchAll(/<img\b[^>]*\s(?:data-original|data-src|src)\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>image(m[1].startsWith('//')?'https:'+m[1]:m[1])).filter(u=>u&&!photos.includes(u)))].slice(0,18);

 const details={};
 for(const x of html.matchAll(/<p\b[^>]*class=["'][^"']*prod-detail-section__item[^"']*["'][^>]*>([\s\S]{0,700}?)<\/p>/gi)){
  if(/display\s*:\s*none/i.test(x[0].slice(0,x[0].indexOf('>'))))continue;
  const key=x[1].match(/<span[^>]*prod-detail-section__label[^>]*>([^<]+)<\/span>/i)?.[1];
  const value=plain(x[1],160);
  if(key&&['원산지','제조사','브랜드','무게'].includes(key.trim()))details[key.trim()]=value.slice(key.trim().length).trim();
  else if(/^(?:택배|직접배송|방문수령|[\d,]+원 이상 구매 시 무료배송)/.test(value))(details.shipping??=[]).push(value);
 }
 if(detailText)details.text=detailText;
 const options=Number(html.match(/"require_option_count":(\d+)/)?.[1]||0)+Number(html.match(/"require_input_option_count":(\d+)/)?.[1]||0);
 return {id:Number(id),name:title,brand:plain(p.brand?.name,90),price,stock,categories,description:descriptions.join(' ').slice(0,650),images:[...photos,...detailImages].slice(0,24),details,options:options>0,url:productUrl(id),checkedAt:new Date().toISOString()};
}
export async function readPage(url,ms=7000){
 const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(ms),headers:{accept:'text/html, application/xml', 'user-agent':'MOISO-Catalog/1.0 (public product inventory)'}});
 if(r.status===301||r.status===302||r.status===307||r.status===308){
  const next=new URL(r.headers.get('location'),url);
  if(!['www.jejumoiso.com','jejumoiso.com'].includes(next.hostname)||next.protocol!=='https:'||next.port||next.username||next.password)throw Error('unexpected redirect');
  if(new URL(url).pathname.endsWith('sitemap.xml')?next.pathname!=='/sitemap.xml':!/\/shop_view(?:\/\d+|\/?)$/.test(next.pathname)&&!/^\/[^/]+\/?$/.test(next.pathname))throw Error('unexpected path');
  return readFinal(await fetch(next,{redirect:'error',signal:AbortSignal.timeout(ms),headers:{accept:'text/html, application/xml'}}));
 }
 return readFinal(r);
}
async function readFinal(r){
 if([404,410].includes(r.status))return null;
 if(!r.ok||!r.body)throw Error('merchant unavailable');
 if(Number(r.headers.get('content-length'))>3000000){await r.body.cancel();throw Error('size');}
 const reader=r.body.getReader(), chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>3000000)throw Error('size');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(chunks).toString('utf8');
}
export async function getProduct(id){
 if(!idOk(id))return null;
 let page;
 try{page=await readPage(productUrl(id),5100);const product=page&&parseProduct(page,id);if(product)return product;}catch{}
 const alternate=await readPage(root+'/shop_view/?idx='+id,4300);
 if(alternate===null&&page===null)return null;
 const product=alternate&&parseProduct(alternate,id);
 if(!product)throw Error('unverified product');
 // Cards for products whose pretty link fails point to the official query URL.
 return {...product,url:root+'/shop_view/?idx='+id};
}
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const aliases=[
 [/hand\s*cream|ハンドクリーム|护手霜|護手霜|손크림/iu,'핸드크림'],
 [/lip\s*balm|リップ(?:バーム|クリーム)|润唇膏|潤唇膏/iu,'립밤'],
 [/calendar|カレンダー|日历|日曆|月曆|캘린더/iu,'달력'],
 [/key\s*(?:chain|ring)|キーホルダー|钥匙扣|鑰匙扣/iu,'키링 키홀더'],
 [/magnet|マグネット|冰箱贴|磁鐵/iu,'마그넷 냉장고자석'],
 [/postcard|ポストカード|明信片/iu,'엽서'],
 [/stationery|文房具|文具|문방구/iu,'문구'],
 [/tangerine|mandarin|みかん|橘子|柑橘/iu,'감귤'],
 [/camellia|椿|山茶/iu,'동백']
];
const stop=/^(?:뭐|무슨|어떤|있어|있나요|얼마|추천|추천해|추천해줘|알려줘|보여줘|사진|가격|이미지|제품|제품명|상품|상품명|자사몰|모이소|제주|기념품|선물|용|구매|방법|배송|옵션|재고|제품가격|온라인|shop|the|an?|for|how|much|what|price|gift|suggest|recommend|moiso|jeju|product|picture|photo|show|can|you|me|won|krw|is|do|this|that|and|my|please|under|less|than|below)$/iu;
export const recommendIntent=q=>/추천|골라|선물|기념품|recommend|suggest|gift|souvenir|おすすめ|お土産|プレゼント|推荐|推薦|紀念品|礼物|禮物/iu.test(q);
export const photoIntent=q=>/사진|이미지|picture|photo|image|写真|画像|图片|圖片/iu.test(q);
export const pointsBack=q=>/그거|그 상품|그 제품|아까|두\s*번째|첫\s*번째|마지막|that (?:one|product|item)|the (?:first|second)|それ|その商品|那[个個件]/iu.test(q);
export const productIntent=q=>!/(?:번역해|translate the|翻訳して)/iu.test(q)&&(/가격|얼마|상품|제품|핸드크림|립밤|달력|캘린더|키링|마그넷|가격대|배송비|사고 싶|price|how much|stock|product|shipping|値段|いくら|価格|商品|价格|價錢|多少钱|多少錢/iu.test(q)||aliases.some(([r])=>r.test(q))||recommendIntent(q));
function budget(q){
 const flat=q.replace(/,/g,'').replace(/(일|이|삼|사|오|육|칠|팔|구)(?=\s*(?:만|천|백)\s*원)/gu,(_,n)=>' 일이삼사오육칠팔구'.indexOf(n));
 // Korean voice transcription may omit the leading 1: '만원 이하'.
 const text=flat.replace(/(?<![\d가-힣])만원/gu,'1만원').replace(/(?<![\d가-힣])천원/gu,'1천원');
 const m=text.match(/(\d+(?:\.\d+)?)\s*(만|천|백)?\s*(?:원|₩|krw|won)/iu)||text.match(/(?:₩|krw)\s*(\d+(?:\.\d+)?)/iu)||text.match(/(\d+(?:\.\d+)?)\s*(만|천)\s*(?:이하|미만|이내|안쪽|이쪽|대|까지|넘지)/u);
 if(!m)return {};
 const n=Number(m[1])*({만:10000,천:1000,백:100}[m[2]]||1);
 if(!Number.isFinite(n)||n<0||n>100000000)return {};
 if(/원\s*짜리|(?:exactly|at exactly)\s+(?:₩|KRW\s*)?[\d,]+/iu.test(q))return {min:n,max:n};
 return {max:n-(/미만|less than|\bunder\b|\bbelow\b/iu.test(q)?1:0)+(/원\s*대|만\s*원?대|천\s*원?대/u.test(flat)?(m[2]==='만'?9999:999):0)};
}
export function rank(items,q,id){
 const clean=String(q||'').slice(0,300);
 const expanded=clean+' '+aliases.filter(([r])=>r.test(clean)).map(([,x])=>x).join(' ');
 const terms=[...new Set((expanded.toLowerCase().match(/[\p{L}][\p{L}\p{N}]*/gu)||[]).map(w=>w.replace(/(?:의|은|는|도|을|를|이랑|하고|인가요|까지)$/u,'')).filter(x=>x.length>1&&!stop.test(x)&&!/(?:만원|천원|이상|이하|미만|이내|예산|친구|여행|있나요|일본어|영어|중국어|주세요|해줘)/u.test(x)))];
 const {min,max}=budget(clean); const isRec=recommendIntent(clean)&&!id; const whole=norm(clean);
 const ranked=items.flatMap(p=>{
  if(id&&Number(id)!==p.id)return [];
  if(!p?.name||isRec&&p.stock!=='InStock'&&p.stock!=='LimitedAvailability'||max!==undefined&&(p.price===null||p.price>max||min!==undefined&&p.price<min))return [];
  const title=norm(p.name), brand=norm(p.brand), tags=norm(p.categories?.join(' ')), body=norm(p.description);
  const one=/한\s*개|1\s*(?:개입|개|p)\b|single/iu.test(clean), three=/세\s*개|3\s*(?:개입|개|p)\b/iu.test(clean);
  if(!id&&(one&&/3p|3개입|3종세트/.test(title)||three&&/1p|1개입/.test(title)))return [];
  const intentType=terms.filter(w=>/^(?:핸드크림|립밤|달력|키링|키홀더|마그넷|냉장고자석|엽서|문구)$/.test(w));
  if(!id&&intentType.length&&!intentType.some(w=>title.includes(w)||tags.includes(w)||w==='엽서'&&/카드엽서봉투/.test(tags)))return [];

  const exact=title.length>=4&&whole.includes(title);
  const t=terms.reduce((a,w)=>a+(title.includes(norm(w))?16:brand.includes(norm(w))?9:tags.includes(norm(w))?7:body.includes(norm(w))?3:0),0);
  if(!id&&!isRec&&!exact&&!t)return [];
  const generic=isRec&&!t&&/달력|엽서|마그넷|키링|핸드크림|립밤|스티커|문구/.test(p.name)?3:0;
  return [{p,score:(id?10000:0)+(exact?1000:0)+t+generic}];
 });
 ranked.sort((a,b)=>b.score-a.score||b.p.id-a.p.id);
 if(isRec&&terms.some(w=>/핸드크림|립밤|달력|키링|키홀더|마그넷|냉장고자석|엽서|문구/.test(w)))return ranked.filter(x=>x.score>=7).map(x=>x.p);
 return ranked.map(x=>x.p);
}
export const budgetBounds=budget;
