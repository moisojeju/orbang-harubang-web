const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {resolve,extname}=require('node:path');
const {chromium}=require(process.env.MOISO_PLAYWRIGHT||'playwright');
const shop='https://www.jejumoiso.com/shop_view/409';
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json'};
const server=createServer(async (req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;
 const json=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));};
 if(p==='/api/realtime/status')return json({ready:true,authenticated:true,public:true});
 if(p==='/api/chat')return json({reply:'달력은 자사몰 기본가 7,000원이우다.',products:[{id:409,url:shop,name:'탐나는친구들 2027 달력',price:7000,images:['https://cdn.imweb.me/shop.png']}]});
 if(p.startsWith('/api/'))return json({error:'Fixture only'},503);
 const file=resolve('public','.'+(p==='/'?'/index.html':p));if(!file.startsWith(resolve('public')+'/'))return res.writeHead(404).end();
 try{const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.MOISO_CHROMIUM?{executablePath:process.env.MOISO_CHROMIUM}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.imweb.me/shop.png',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'}));
  await page.goto(origin);
  await page.getByText('암호 없이 상품 안내·음성 대화 이용 가능').waitFor();
  assert.equal(await page.locator('#accessOpen').isVisible(),false);
  await page.getByText('⌨ 직접 입력하기',{exact:true}).click();
  await page.locator('#text').fill('모이소 7천 원짜리 상품 추천해줘');
  await page.getByRole('button',{name:'보내기'}).click();
  const card=page.locator('.catalog-card');
  await card.getByText('₩7,000').waitFor();
  assert.equal(await card.getAttribute('href'),shop);
  assert.ok(await card.getByRole('img').isVisible());
  assert.deepEqual(errors,[]);
  console.log('PASS: mobile view, public mode without password, typed current price, product photo and original link.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
