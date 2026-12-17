'use strict';
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http');
const root=path.resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.glb':'model/gltf-binary'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/api/realtime/status'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ready":true,"authenticated":true}');return;}
 if(u.pathname.startsWith('/api/')){res.writeHead(503);res.end();return;}
 const f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 try{const data=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:"});res.end(data)}catch{res.writeHead(404);res.end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 let b;try{
 b=await chromium.launch({headless:true,executablePath:process.env.AVATAR_CHROMIUM||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const page=await b.newPage({viewport:{width:1140,height:780}});const errors=[];
 page.on('console',m=>console.log(m.type(),m.text()));page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);const toggle=page.locator('#avatar3dToggle'),canvas=page.locator('#avatar3d canvas');
 await toggle.waitFor();
 await page.locator('#avatar3d[data-state="3d"]').waitFor({timeout:6500});assert(await canvas.isVisible());
 const angle=page.locator('#avatar3dAngle');assert.equal(await page.locator('#avatar3d').getAttribute('data-angle'),'front');
 await angle.click();assert.equal(await page.locator('#avatar3d').getAttribute('data-angle'),'angled');
 await angle.click();assert.equal(await page.locator('#avatar3d').getAttribute('data-angle'),'front');
 const pixels=await canvas.evaluate(el=>{const g=el.getContext('webgl2');const p=new Uint8Array(4);g.readPixels(el.width>>1,el.height>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,p);return {size:[el.width,el.height]};});assert(pixels.size.every(n=>n>10));
 await page.locator('#face').evaluate(el=>el.classList.add('talking'));
 await page.locator('#avatar3d[data-speaking="true"]').waitFor();
 await page.waitForFunction(()=>Number(document.querySelector('#avatar3d').dataset.mouth) > .2);
 await page.locator('#face').evaluate(el=>el.classList.remove('talking'));await page.locator('#avatar3d[data-speaking="false"]').waitFor();
 await toggle.click();assert.equal(await canvas.count(),0);assert(await page.locator('#face>svg').isVisible());
 await page.reload();await toggle.waitFor();assert.equal(await canvas.count(),0);
 await page.setViewportSize({width:390,height:844});
 await page.goto(url+'/?avatar=3d');await page.locator('#avatar3d[data-state="3d"]').waitFor();
 if(process.env.AVATAR_SCREENSHOT)await page.screenshot({path:process.env.AVATAR_SCREENSHOT});
 assert(await page.locator('#mic').isVisible());
 await page.route('**/avatar3d/harubang.glb',r=>r.abort());await page.goto(url+'/?avatar=3d');
 await page.getByText(/기존 캐릭터를 유지/).waitFor();assert(await page.locator('#face>svg').isVisible());
 assert.deepEqual(errors,[]);
 console.log('PASS: 3D load, speaking state, narrow viewport, one-click restore, failed-load fallback');
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
