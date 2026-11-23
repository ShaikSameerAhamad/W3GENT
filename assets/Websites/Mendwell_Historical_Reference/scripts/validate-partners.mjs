import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const script=path.join(root,'vendor','agentic-web','skills','agentify-website','scripts','check_partner.mjs');
const cases=[['http://127.0.0.1:4101/parts_supply','http://localhost:4102'],['http://localhost:4102/repair_service','http://127.0.0.1:4101']];
let failures=0;for(const [url,origin] of cases){console.log(`Checking ${url} from ${origin}`);const r=spawnSync(process.execPath,[script,url,'--origin',origin],{stdio:'inherit'});if(r.status!==0)failures++}process.exitCode=failures?1:0;
