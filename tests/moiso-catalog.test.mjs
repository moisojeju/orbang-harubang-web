import assert from 'node:assert/strict';
import test from 'node:test';
import {budgetBounds,idsFromXml,parseProduct,rank} from '../netlify/lib/moiso-catalog.mjs';
import {consume,grouping} from '../netlify/lib/public-quota.mjs';
import seed from '../netlify/lib/moiso-seed.json' with {type:'json'};
const relevant=seed.items;
test('exact price and budget, including Korean speech numerals',()=>{
 for(const q of ['모이소 7천 원짜리 상품 추천해줘','칠천원짜리 상품 추천'])assert.deepEqual(budgetBounds(q),{min:7000,max:7000});
 const exact=rank(relevant,'모이소 7천 원짜리 상품 추천해줘');
 assert.ok(exact.some(p=>p.id===409));assert.ok(exact.every(p=>p.price===7000&&p.stock==='InStock'));
 const max=rank(relevant,'만원 이하 제주 선물 추천');
 assert.ok(max.length>2);assert.ok(max.every(p=>p.price<=10000&&p.stock==='InStock'));
});
test('exact names, multilingual search and follow-up photos stay on the same item',()=>{
 assert.equal(rank(relevant,'애기감귤 핸드크림 45mL 한 개 얼마야')[0]?.id,321);
 assert.equal(rank(relevant,'How much is the calendar?')[0]?.id,409);
 assert.equal(rank(relevant,'사진 보여줘',409)[0]?.id,409);
 assert.equal(rank(relevant,'사진 보여줘',9999999).length,0);
});
test('public merchant only, unsafe images rejected, no guessing mismatched prices',()=>{
 const json={ '@type':'Product',name:'제주 달력',image:['https://cdn.imweb.me/t.jpg','https://cdn.imweb.me.evil.example/i.png'],offers:{url:'https://jejumoiso.com/shop_view/?idx=409',price:7000,priceCurrency:'KRW',availability:'https://schema.org/InStock'}};
 const html='<script type="application/ld+json">'+JSON.stringify(json)+'</script><span class="real_price">8,000원</span>';
 const row=parseProduct(html,409);
 assert.equal(row.price,null);assert.deepEqual(row.images,['https://cdn.imweb.me/t.jpg']);
 assert.equal(parseProduct('<meta name="robots" content="noindex">'+html,409),null);
 assert.equal(parseProduct(html,405),null);
 assert.deepEqual(idsFromXml('<loc>https://www.jejumoiso.com/shop_view/409</loc><loc>https://evil.example/shop_view/405</loc>'),[409]);
});
test('quota caps by visitor and daily route, atomically rejecting lost writes',async()=>{
 const kv=new Map(); let v=0;
 const store={
  async getWithMetadata(k){const row=kv.get(k);return row?structuredClone(row):null;},
  async setJSON(k,data,opts){
   const row=kv.get(k);
   if(opts.onlyIfNew&&row||opts.onlyIfMatch&&row?.etag!==opts.onlyIfMatch)return {modified:false};
   kv.set(k,{data:structuredClone(data),etag:String(++v)});return {modified:true};
  }
 };
 assert.equal(grouping('/realtime/session','read-text'),'speech');
 const many=await Promise.all(Array.from({length:8},()=>consume('voice','anonymous-a','test-only-secret',store)));
 assert.ok(many.filter(x=>x==='ok').length<=6);
 for(let i=0;i<10;i++)await consume('voice','anonymous-a','test-only-secret',store);
 assert.equal(await consume('voice','anonymous-a','test-only-secret',store),'limit');
 assert.equal(await consume('voice','anonymous-b','test-only-secret',store),'ok');
 assert.equal(await consume('voice','unknown','test-only-secret',store),'unavailable');
 assert.ok(!JSON.stringify([...kv.values()]).includes('anonymous-a'));
});
