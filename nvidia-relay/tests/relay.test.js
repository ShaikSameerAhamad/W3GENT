import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import handler from '../api/chat/completions.js';
const MEND='https://mendwell-agentic.vercel.app';
const VOLT='https://voltparts-agentic.vercel.app';
const json={model:'nvidia/nemotron-3.5-super-vl-120b-a12b',messages:[{role:'user',content:'Hi'}],stream:true};
const key='Bearer nvapi-demo-fake-key';
class MockResponse extends EventEmitter {
  statusCode=200; headers={};chunks=[]; writableEnded=false;destroyed=false;headersSent=false;
  setHeader(k,v){this.headers[k.toLowerCase()]=v;}
  write(b){this.headersSent=true;this.chunks.push(Buffer.from(b));return true;}
  flushHeaders(){this.headersSent=true;}
  end(b){if(b)this.write(b);this.writableEnded=true;this.emit('close');}
  get text(){return Buffer.concat(this.chunks).toString();}
}
function req(headers={},body=json,method='POST'){return {method,headers:{origin:MEND,'content-type':'application/json','authorization':key,...headers},body};}
async function call(input){const res=new MockResponse();await handler(input,res);return res;}
test('CORS preflight for Mendwell and VoltParts', async()=>{
 for (const o of [MEND,VOLT]){
   const r=await call(req({origin:o},undefined,'OPTIONS'));
   assert.equal(r.statusCode,204);
   assert.equal(r.headers['access-control-allow-origin'],o);
   assert.match(r.headers['access-control-allow-headers'],/Authorization/);
 }
});
test('origin denied regardless of key',async()=>{
 const r=await call(req({origin:'https://attacker.test'}));
 assert.equal(r.statusCode,403);
 assert.ok(!r.headers['access-control-allow-origin']);
});
test('missing Origin denied',async()=>{
 const r=await call(req({origin:undefined}));assert.equal(r.statusCode,403);
});
test('missing key denied before contacting upstream',async()=>{
 const r=await call(req({authorization:undefined}));assert.equal(r.statusCode,401);
});
test('oversize and invalid data rejected',async()=>{
 const a=await call(req({'content-length':'600000'}));assert.equal(a.statusCode,413);
 const b=await call(req({}, {model:'not-a-real-model',messages:[]}));assert.equal(b.statusCode,400);
});
test('GET is not valid for completions',async()=>{
 const r=await call(req({},undefined,'GET'));assert.equal(r.statusCode,405);
});
test('NVIDIA SSE stream, tool calls and BYOK Authorization pass through unmodified',async()=>{
 const old=globalThis.fetch;
 const token='data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"tool1","function":{"name":"website_get_open_slots"}}]}}]}\n\ndata: [DONE]\n\n';
 let observed;
 globalThis.fetch=async(url,options)=>{
  observed={url,method:options.method,auth:options.headers.Authorization,content:JSON.parse(options.body)};
  return new Response(token,{status:200,headers:{'content-type':'text/event-stream'}});
 };
 try{
  const r=await call(req());
  assert.equal(r.statusCode,200);
  assert.equal(r.headers['content-type'],'text/event-stream; charset=utf-8');
  assert.equal(r.headers['access-control-allow-origin'],MEND);
  assert.equal(r.text,token);
  assert.equal(observed.url,'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(observed.auth,key);
  assert.deepEqual(observed.content,json);
 } finally {globalThis.fetch=old;}
});
test('upstream 403 shows meaningful NVIDIA-specific error, not CORS',async()=>{
 const old=globalThis.fetch;
 globalThis.fetch=async()=>new Response('{"detail":"Permission denied"}',{status:403});
 try{
  const r=await call(req());assert.equal(r.statusCode,403);
  assert.match(r.text,/NVIDIA denied access/);
  assert.doesNotMatch(r.text,/nvapi-demo-fake-key/);
 }finally{globalThis.fetch=old;}
});
test('upstream connection failure is a 502, not CORS',async()=>{
 const old=globalThis.fetch;
 globalThis.fetch=async()=>{throw Error('No network')};
 try{
  const r=await call(req());assert.equal(r.statusCode,502);
  assert.match(r.text,/Unable to reach NVIDIA/);
  assert.equal(r.headers['access-control-allow-origin'],MEND);
 }finally{globalThis.fetch=old;}
});
