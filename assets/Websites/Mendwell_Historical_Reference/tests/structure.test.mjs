import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const read=(site,file)=>fs.readFileSync(path.join(root,site,file),'utf8');
test('both sites publish official-shaped manifest, HOCON source and links',()=>{for(const [dir,net] of [['site-a','parts_supply'],['site-b','repair_service']]){const m=JSON.parse(read(dir,'agent-manifest.json'));const n=JSON.parse(read(dir,`${net}.hocon`));const l=JSON.parse(read(dir,'links.json'));assert.equal(m.networks[0].name,net);assert.equal(m.networks[0].hocon,`./${net}.network.json`);assert.equal(n.tools.length,2);assert.deepEqual(n.metadata.sample_queries,m.networks[0].sample_queries);assert.ok(m.actions.module);assert.ok(m.actions.bridge);assert.ok(l.networks[net])}});
test('peer network references are explicit and allowed, peer policy is closed',()=>{const a=JSON.parse(read('site-a','agent-manifest.json')),b=JSON.parse(read('site-b','agent-manifest.json'));const an=JSON.parse(read('site-a','parts_supply.hocon')),bn=JSON.parse(read('site-b','repair_service.hocon'));assert.deepEqual(a.allowed_peers,['http://localhost:4102']);assert.deepEqual(b.allowed_peers,['http://127.0.0.1:4101']);assert.equal(a.peer_policy.mode,'closed');assert.equal(b.peer_policy.mode,'closed');assert.ok(an.tools[0].tools.includes('http://localhost:4102/repair_service'));assert.ok(bn.tools[0].tools.includes('http://127.0.0.1:4101/parts_supply'))});
test('both publisher bridges expose exact-origin irreversible writes',()=>{const a=read('site-a','bridge/reserve-window.js'),b=read('site-b','bridge/booking-window.js');assert.match(a,/callerOrigins:\[B_ORIGIN\]/);assert.match(b,/callerOrigins:\[A_ORIGIN\]/);assert.match(a,/confirmsInWindow:true/);assert.match(b,/confirmsInWindow:true/);});
test('UI is anchored to the bottom right with separate settings and fullscreen expansion',()=>{const css=read('shared','assistant-shell.css'),js=read('shared','assistant-shell.js');assert.match(css,/\.ai-launcher\{[^}]*right:26px;bottom:24px/);assert.match(css,/\.ai-workspace\.is-fullscreen/);assert.match(css,/\.ai-busy \.ai-edge/);assert.match(js,/data-ns-slot=\\?"settings/);assert.match(js,/data-ai-tab=\\?"settings/);assert.match(js,/this\.trace\?\.addEventListener/);});
test('official runtime is obtained from a pinned Cognizant SHA, not replaced by a custom runner',()=>{const source=read('scripts','setup-official.mjs');assert.match(source,/e34299792cb85f6eb27fed896fdedf65880b458b/);assert.match(source,/skills.*agentify-website/);assert.match(source,/fs\.cpSync\(path\.join\(skill,'runtime'\),runtime/)});
test('all publisher action modules import cleanly and register matching tool names',async()=>{
 for(const [site,net]of [['site-a','parts_supply'],['site-b','repair_service']]){
  const manifest=JSON.parse(read(site,'agent-manifest.json'));const module=await import(`../${site}/site-actions.js`);const registered=[];module.registerActions({register:definition=>registered.push(definition)});
  assert.deepEqual(new Set(registered.map(x=>x.name)),new Set(manifest.actions.agentTools));
  assert.equal(registered.filter(x=>x.effect==='irreversible').length,1);
  for(const a of registered){assert.equal(a.inputSchema.type,'object');assert.equal(typeof a.execute,'function');}
  const remote=await import(`../${site}/bridge/bridge-actions.js`);const bridged=[];remote.registerActions({register:definition=>bridged.push(definition)});
  assert.equal(bridged.filter(x=>x.effect==='irreversible').length,1);
  assert.ok(bridged.every(x=>x.availability==='bridge'));
  assert.ok(bridged.filter(x=>x.effect==='read').every(x=>x.callerOrigins.includes('*')));
  assert.ok(bridged.filter(x=>x.effect==='irreversible').every(x=>!x.callerOrigins.includes('*')));
  await import(`../${site}/site.js`); // No browser globals should be used during a Node import.
 }
});
