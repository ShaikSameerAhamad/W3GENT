import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('./public/flow.js',import.meta.url),'utf8');
function sandbox(type,href='https://voltparts-agentic.vercel.app/'){const elements={};const banner=[];
 const doc={body:{dataset:{type}},querySelector:s=>elements[s]||null,createElement:()=>({className:'',textContent:'',append(){}})};
 const win={W3VerifiedData:{devices:[{id:'SGS22',name:'Samsung Galaxy S22'},{id:'PXL7A',name:'Google Pixel 7a'}],services:[{id:'battery',name:'Battery replacement'}],parts:[]}};
 const ctx={window:win,document:doc,location:{href},Intl,URL,URLSearchParams,Date,console};vm.runInNewContext(code,ctx,{timeout:2000});return{doc,win,flow:win.W3Flow,elements,banner};}
const a=sandbox('parts');assert.equal(a.flow.ambiguous('Samsung').components[0].kind,'choice');
assert.equal(a.flow.ambiguous('Samsung Galaxy S22'),null);
a.flow.learn('Samsung');assert.equal(new URL(a.flow.link()).searchParams.has('device'),false);
a.flow.learn('Samsung Galaxy S22');assert.equal(new URL(a.flow.link()).searchParams.get('device'),'SGS22');
a.flow.learn('Battery replacement');assert.equal(new URL(a.flow.link()).searchParams.get('service'),'battery');
const tomorrow=a.flow.dates()[0];a.flow.learn('Book a battery replacement at 11:00 on '+tomorrow);
const link=new URL(a.flow.link());assert.equal(link.searchParams.get('time'),'11:00');assert.equal(link.searchParams.get('date'),tomorrow);
assert.equal(a.flow.offer('Mendwell booking available').components[0].kind,'html');assert.equal(a.flow.offer('Mendwell booking available'),null);
const b=sandbox('repair',link.href);for(const [n,values] of [['device',['PXL7A','SGS22']],['service',['screen','battery']],['date',[tomorrow]],['time',[]]])b.elements['#'+n]={value:'',options:values.map(value=>({value}))};
let prepended=0;b.elements['#action']={prepend(){prepended++;}};
await b.flow.applyMendwell(async()=>{b.elements['#time'].options=[{value:'11:00'}]},()=>{});
assert.equal(b.elements['#device'].value,'SGS22');assert.equal(b.elements['#service'].value,'battery');
assert.equal(b.elements['#date'].value,tomorrow);assert.equal(b.elements['#time'].value,'11:00');assert.equal(prepended,1);
const c=sandbox('parts');c.flow.learn('Book a battery replacement for my Google Pixel 7a at Mendwell on '+tomorrow+' at 14:00');assert.equal(c.flow.offer('Booking confirmed! Booking Reference: MW-B66C1B52. Battery replacement at Mendwell.'),null,'a confirmed Mendwell booking must not get the not-booked-yet hand-off');assert.equal(c.flow.offer('Mendwell can book this repair for you.')?.components[0].kind,'html');
const d=sandbox('repair');const plain=v=>JSON.parse(JSON.stringify(v??null));const asked=plain(d.flow.fallback('Free slots tomorrow: 09:30, 11:00, 14:00, or 16:30\n\nNext available date: Tomorrow, 2026-12-22\nWould you like me to book one of those slots for you? Just let me know which time works best'));
assert.deepEqual(asked?.components.map(x=>x.kind),['choice'],'listed free times become buttons, not an open time box');assert.deepEqual(asked.components[0].options.map(o=>[o.title,o.value]),[['09:30 IST','09:30 on 2026-12-22'],['11:00 IST','11:00 on 2026-12-22'],['14:00 IST','14:00 on 2026-12-22'],['16:30 IST','16:30 on 2026-12-22']]);
const pm=plain(d.flow.fallback('Free slots for 22 December: 09:30 AM, 11:00 AM, 02:00 PM and 4:30 pm. Which one would you like?'));assert.deepEqual(pm.components[0].options.map(o=>o.value),['09:30','11:00','14:00','16:30'],'AM/PM times keep their real hour');assert.equal(plain(d.flow.fallback('Open at 12:00 PM or 12:30 AM. Which time?')).components[0].options.map(o=>o.value).join(),'12:00,00:30');
assert.equal(d.flow.fallback('Booked! Reference MW-1A2B3C4D for 11:00 on 2026-12-22. Anything else?'),null,'a booked time is not offered again');
assert.equal(d.flow.fallback('Which time works best for you?'),null,'no times listed, no buttons');
for(const leaked of ['Free slots:\n<render_cruse>{"presentation":{"components":[]}}</render_cruse>\nWhich one?','Free slots:\n<render_cruse {"version":1,"components":[{"type":"choice"','Free slots:\n```json\n{"name":"render_cruse","arguments":{}}\n```\nWhich one?'])for(const site of ['repair','parts']){const shown=sandbox(site).flow.safeText(leaked);assert.ok(!/render_cruse|components|```/.test(shown),'tool markup never shows: '+shown);assert.ok(shown.startsWith('Free slots:'))}
assert.equal(sandbox('repair').flow.safeText('Labor is ₹549 <b>only</b>.'),'Labor is ₹549 <b>only</b>.','other text is left alone');
console.log('CRUSE handoff smoke tests passed: ambiguous models, exact-model memory, service/date/time, link safety, prefilling without writes');
