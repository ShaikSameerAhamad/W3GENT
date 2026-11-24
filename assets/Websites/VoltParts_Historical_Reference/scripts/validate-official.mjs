import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const skill=path.join(root,'vendor','agentic-web','skills','agentify-website');
const builder=path.join(skill,'scripts','build_network.mjs');
if(!fs.existsSync(builder)){console.error('Official Cognizant validator missing. Run npm run setup:official while online first.');process.exitCode=1;}else{
 let error=false;for(const [site,network] of [['site-a','parts_supply'],['site-b','repair_service']]){
  console.log(`\nOfficial validation: ${site}/${network}`);
  const result=spawnSync(process.execPath,[builder,path.join(root,site,`${network}.hocon`),'--manifest',path.join(root,site,'agent-manifest.json'),'--check'],{stdio:'inherit'});
  if(result.status!==0||result.error){error=true;console.error(`Failed official validation for ${site}`)}
 }
 if(error)process.exitCode=1;else console.log('Both official network checks passed. This does not replace live-model or browser verification.');
}
