// Fetch exactly the audited Cognizant revision and copy the official, unmodified
// browser runtime into both provider websites. No custom agent loop is used.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
export const REPO='https://github.com/cognizant-ai-labs/agentic-web.git';
export const PIN='e34299792cb85f6eb27fed896fdedf65880b458b';
const vendor=path.join(root,'vendor','agentic-web');
function run(command,args,cwd=root){console.log('>',command,...args);const result=spawnSync(command,args,{cwd,stdio:'inherit',shell:false});if(result.error)throw result.error;if(result.status!==0)throw new Error(`${command} failed with exit ${result.status}`)}
export function setup(){
 if(!fs.existsSync(path.join(vendor,'.git'))){fs.mkdirSync(vendor,{recursive:true});run('git',['init',vendor]);run('git',['remote','add','origin',REPO],vendor)}
 run('git',['fetch','--depth','1','origin',PIN],vendor);
 run('git',['checkout','--force','--detach','FETCH_HEAD'],vendor);
 const commit=spawnSync('git',['rev-parse','HEAD'],{cwd:vendor,encoding:'utf8'}).stdout.trim();if(commit!==PIN)throw new Error(`Unexpected official runtime version ${commit}; expected ${PIN}`);
 const skill=path.join(vendor,'skills','agentify-website');
 for(const site of ['site-a','site-b']){
  const dst=path.join(root,site);const runtime=path.join(dst,'runtime');
  fs.rmSync(runtime,{recursive:true,force:true});fs.cpSync(path.join(skill,'runtime'),runtime,{recursive:true});
  fs.cpSync(path.join(root,'shared'),path.join(dst,'shared'),{recursive:true,force:true});
  console.log(`Copied official runtime and shared site files to ${site}`);
 }
 console.log('Running the official network generator and validator…');
 for(const [site,network] of [['site-a','parts_supply'],['site-b','repair_service']])run(process.execPath,[path.join(skill,'scripts','build_network.mjs'),path.join(root,site,`${network}.hocon`),'--manifest',path.join(root,site,'agent-manifest.json')]);
 console.log('\nOfficial runtime pinned and generated. Now run npm run validate:official and npm test.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{setup()}catch(e){console.error('\nOfficial setup could not complete:',e.message);console.error('Internet access to GitHub is required for this one-time step. We intentionally do NOT replace the official runtime with a mock or custom runner.');process.exitCode=1;}
}
