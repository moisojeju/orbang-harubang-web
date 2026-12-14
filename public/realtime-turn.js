(function installTurnPolicy(root) {
 'use strict';
 const results = record => [...(record?.responses?.values() || [])];
 const ready = record => record?.phase==='answering' && !record.awaitingResponse && !record.toolPending &&
  results(record).every(x=>x.done&&(!x.audio||x.drained));
 const resumeDelay = record => record?.recoveredDrain?1200:550;
 const canInterrupt = record => record?.phase==='answering' && !record.toolPending && !record.expired && !record.goodbye &&
  (record.awaitingResponse || results(record).some(x=>!x.done||(x.audio&&!x.drained)));
 const suppressCutEvent = (record,event,now)=>{
  const id=event.response_id||event.response?.id;
  if(id&&record?.cutResponses?.has(id))return true;
  if(record?.phase==='interrupting'&&/^response\.|^output_audio_buffer\./.test(event.type)){
   if(id)record.cutResponses.add(id);
   return true;
  }
  return Number.isFinite(record?.cutUntil)&&now<record.cutUntil&&/^(?:input_audio_buffer\.)/.test(event.type);
 };
 root.orbangTurnPolicy=Object.freeze({ready,resumeDelay,canInterrupt,suppressCutEvent});
})(globalThis);
