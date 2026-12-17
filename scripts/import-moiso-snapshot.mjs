// Import a reviewed snapshot from public sitemap downloads. Production refreshes via moiso-refresh.
import fs from 'node:fs';
import {parseProduct,idsFromXml} from '../netlify/lib/moiso-catalog.mjs';
const [xml,cache,out='netlify/lib/moiso-seed.json']=process.argv.slice(2);
if(!xml||!cache)throw Error('Usage: node scripts/import-moiso-snapshot.mjs sitemap.xml page-cache [output]');
const ids=idsFromXml(fs.readFileSync(xml,'utf8'));
const items=[], unknown=[];
for(const id of ids){
 let p=null;
 try{if(fs.readFileSync(cache+'/'+id+'.status','utf8')==='200')p=parseProduct(fs.readFileSync(cache+'/'+id,'utf8'),id);}catch{}
 if(p)items.push({...p,description:p.description.slice(0,150),images:p.images.slice(0,1),details:{}});else unknown.push(id);
}
if(!items.length)throw Error('No verified products');
fs.writeFileSync(out,JSON.stringify({snapshotAt:new Date().toISOString(),sitemapCount:ids.length,items})+'\n');
console.log(JSON.stringify({items:items.length,listed:ids.length,notParsed:unknown,missingPrices:items.filter(p=>p.price===null).length,missingImages:items.filter(p=>!p.images.length).length,stockUnknown:items.filter(p=>!p.stock).length}));
