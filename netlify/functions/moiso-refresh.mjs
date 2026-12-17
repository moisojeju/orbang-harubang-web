import {refresh} from '../lib/moiso-live.mjs';
export const config={schedule:'17 * * * *'};
export default async ()=> {
 const result=await refresh(new Date().getUTCHours());
 console.info('moiso_public_catalog_refresh',result);
 return new Response(null,{status:204});
};
