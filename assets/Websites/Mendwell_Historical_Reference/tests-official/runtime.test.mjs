// Integration tests of Cognizant's ACTUAL runtime, not any rewritten runner.
// Run only after npm run setup:official. This deliberately fails when missing.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
if(!fs.existsSync(path.join(root,'site-a','runtime','kernel.js')))throw new Error('The official runtime has not been installed. Run npm run setup:official before test:official.');
const [{AgentNetwork,validateNetwork},{ActionRegistry},{websiteToolRefusal}]=await Promise.all([
 import('../site-a/runtime/kernel.js'),import('../site-a/runtime/actions.js'),import('../site-a/runtime/runner.js')
]);
const configs=[['site-a','parts_supply','http://127.0.0.1:4101','http://localhost:4102'],['site-b','repair_service','http://localhost:4102','http://127.0.0.1:4101']];
for(const [site,net,base,peer]of configs){
 test(`${site}: actual Cognizant validator accepts network and manifest`,()=>{
  const cfg=JSON.parse(fs.readFileSync(path.join(root,site,`${net}.network.json`),'utf8'));
  const manifest=JSON.parse(fs.readFileSync(path.join(root,site,'agent-manifest.json'),'utf8'));
  const network=new AgentNetwork(cfg,net);const validation=validateNetwork(network);
  assert.deepEqual(validation.errors||[],[]);assert.equal(manifest.networks[0].front_man,network.findFrontMan());assert.ok(manifest.allowed_peers.includes(peer));
 });
 test(`${site}: official registry exposes only specified publisher operations`,async()=>{
  const {registerActions}=await import(`../${site}/site-actions.js`);const scope={base,network:net};const registry=new ActionRegistry();registerActions({register:d=>registry.register(scope,d)});
  const manifest=JSON.parse(fs.readFileSync(path.join(root,site,'agent-manifest.json'),'utf8'));
  const actions=registry.catalog(scope);assert.deepEqual(new Set(actions.map(a=>a.name)),new Set(manifest.actions.agentTools));
  for(const action of actions)assert.equal(websiteToolRefusal({manifest,isTop:true,confirmWebsiteActions:async()=>true},action),'');
 });
 test(`${site}: official registry blocks bridge calls to local-only actions`,async()=>{
  const {registerActions}=await import(`../${site}/site-actions.js`);const registry=new ActionRegistry();const scope={base,network:net};registerActions({register:d=>registry.register(scope,d)});
  const manifest=JSON.parse(fs.readFileSync(path.join(root,site,'agent-manifest.json'),'utf8'));
  for(const action of registry.catalog(scope))assert.match(websiteToolRefusal({manifest,isTop:false},action),/bridge/);
 });
}
