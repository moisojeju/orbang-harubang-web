'use strict';
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const root=path.resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.mp3':'audio/mpeg','.css':'text/css'};
const fixture=async (req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/api/realtime/status'){res.writeHead(200,{'Content-Type':'application/json'});return res.end('{"ready":true,"authenticated":true}');}
 if(url.pathname.startsWith('/api/')){res.writeHead(503);return res.end('Live API calls not permitted in CI');}
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(404);return res.end();}
 try{const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(body);}
 catch{res.writeHead(404);res.end();}
};
(async()=>{
 const srv=createServer((req,res)=>{fixture(req,res).catch(()=>res.destroy());});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+srv.address().port;
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage();
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.goto(origin+'/');
  assert.equal(await page.locator('#voiceBoost').inputValue(),'1.25');
  await page.locator('#voiceBoost').selectOption('1.5');await page.reload();
  assert.equal(await page.locator('#voiceBoost').inputValue(),'1.5');
  await page.getByText('🔒 내 기억·업무 요령',{exact:true}).click();
  await page.locator('#memoryId').fill('ci-test-profile');
  await page.locator('#memoryPass').fill('fixture-only-8472');
  await page.locator('#memoryConsent').check();
  await page.locator('#memoryCreate').click();
  await page.locator('#memoryNotes').fill('A fictional star notebook preference.');
  await page.locator('#memorySave').click();
  await page.getByText(/암호화해 저장했어요/).waitFor();
  await page.locator('#memoryLock').click();
  await page.reload();
  await page.getByText('🔒 내 기억·업무 요령',{exact:true}).click();
  await page.locator('#memoryId').fill('ci-test-profile');
  await page.locator('#memoryPass').fill('wrong-fixture-8472');
  await page.locator('#memoryOpen').click();
  await page.getByText(/개인 암호가 맞지 않거나/).waitFor();
  await page.locator('#memoryPass').fill('fixture-only-8472');
  await page.locator('#memoryOpen').click();
  await page.locator('#memoryNotes').waitFor();
  assert.equal(await page.locator('#memoryNotes').inputValue(),'A fictional star notebook preference.');
  await page.locator('#memoryLock').click();
  await page.getByText('⌨ 직접 입력하기',{exact:true}).click();
  await page.locator('#text').fill('일본어로 환영곡 틀어줘');
  await page.getByRole('button',{name:'보내기'}).click();
  const audio=page.locator('audio[aria-label="모이소 환영곡 · 日本語"]');
  await audio.waitFor();
  await page.waitForFunction(()=>!!document.querySelector('audio[aria-label="모이소 환영곡 · 日本語"]')?.ended,{},{timeout:16000});
  assert.equal(await audio.evaluate(x=>!!x.error),false);
  assert.equal(await page.locator('#cutAnswer').isVisible(),false);
  for(const lang of ['ko','en','zh','ja']){
   const r=await page.request.get(origin+'/songs/moiso-welcome-'+lang+'.mp3');
   assert.equal(r.ok(),true);assert.ok((await r.body()).length>10000);
  }
  console.log('PASS: encrypted memory reload, wrong-password rejection, all four tracks and Japanese playback. No live API used.');
 }finally{if(browser)await browser.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
