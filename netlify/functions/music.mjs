const languages=Object.freeze({ko:'Korean',en:'English',zh:'Mandarin Chinese',ja:'Japanese',es:'Spanish',fr:'French',de:'German',vi:'Vietnamese',th:'Thai',id:'Indonesian',pt:'Portuguese',it:'Italian',ar:'Arabic',hi:'Hindi'});
const themes=Object.freeze({welcome:'welcoming visitors to Jeju, a bright friendly scene at the coast',greetings:'a short comforting greeting to a friend',celebration:'a cheerful celebration for a birthday or special occasion'});
export const musicReady=env=>env.ORBANG_MUSIC_ENABLED==='true'&&Boolean(env.ELEVENLABS_MUSIC_API_KEY);
export async function composeSong(args,key,fetcher=fetch){
 const {language,theme}=args||{};
 if(typeof language!=='string'||typeof theme!=='string'||!Object.hasOwn(languages,language)||!Object.hasOwn(themes,theme))return {status:400};
 const prompt='Create a completely original short vocal jingle. Theme: '+themes[theme]+'. Use clearly melodic singing entirely in '+languages[language]+', not narration, with a warm original singer voice and light acoustic accompaniment. Two short original lyric lines. No covers, named singer, imitation, quotation, or existing melody. Keep the recording family-friendly.';
 const r=await fetcher('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128',{method:'POST',headers:{'xi-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({prompt,model_id:'music_v2',music_length_ms:12000,force_instrumental:false,store_for_inpainting:false}),redirect:'error',signal:AbortSignal.timeout(23000)});
 if(!r.ok||!/^audio\/(?:mpeg|mp3)/i.test(r.headers.get('content-type')||''))return {status:502,upstreamStatus:r.status};
 const bytes=Buffer.from(await r.arrayBuffer());
 if(bytes.length<1024||bytes.length>1000000)return {status:502};
 return {status:200,body:bytes.toString('base64')};
}
