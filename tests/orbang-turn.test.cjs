'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const box=vm.createContext({});
vm.runInContext(fs.readFileSync('public/realtime-turn.js','utf8'),box);
const p=box.orbangTurnPolicy;
const state=(values={})=>({phase:'answering',awaitingResponse:false,toolPending:false,responses:new Map(),cutResponses:new Set(),...values});
test('no listening during generation, playback or tool work',()=>{
 assert.equal(p.ready(state({awaitingResponse:true})),false);
 assert.equal(p.ready(state({toolPending:true})),false);
 assert.equal(p.ready(state({responses:new Map([['a',{done:false,audio:false}]])})),false);
 assert.equal(p.ready(state({responses:new Map([['a',{done:true,audio:true,drained:false}]])})),false);
});
test('drained audio reopens faster, inferred drain remains conservative',()=>{
 assert.equal(p.ready(state({responses:new Map([['a',{done:true,audio:true,drained:true}]])})),true);
 assert.equal(p.resumeDelay(state()),550);
 assert.equal(p.resumeDelay(state({recoveredDrain:true})),1200);
});
test('explicit interruption prevents old audio from taking the microphone again',()=>{
 const r=state({phase:'interrupting',cutUntil:650});
 assert.equal(p.suppressCutEvent(r,{type:'response.created',response:{id:'old'}},300),true);
 r.phase='listening';
 assert.equal(p.suppressCutEvent(r,{type:'output_audio_buffer.started',response_id:'old'},700),true);
 assert.equal(p.suppressCutEvent(r,{type:'input_audio_buffer.speech_started'},500),true);
 assert.equal(p.suppressCutEvent(r,{type:'input_audio_buffer.speech_started'},700),false);
 assert.equal(p.suppressCutEvent(r,{type:'response.created',response:{id:'new'}},900),false);
});
test('interruption stays off for detached, idle and tool-pending turns',()=>{
 assert.equal(p.canInterrupt(state({toolPending:true,awaitingResponse:true})),false);
 assert.equal(p.canInterrupt(state({phase:'listening',awaitingResponse:true})),false);
 assert.equal(p.canInterrupt(state({awaitingResponse:true})),true);
 assert.equal(p.canInterrupt(state({responses:new Map([['a',{done:true,audio:true,drained:true}]])})),false);
});
