import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
const ui=path.join(process.cwd(),'public','runtime','ui.js');let s=fs.readFileSync(ui,'utf8');
const changes=[
["engine.resetHistory();\n    currentBot = null;","engine.resetHistory();\n    window.W3Flow?.reset();\n    currentBot = null;"],
["const clean = window.W3Flow?.safeText(visibleText(result.text)) ?? visibleText(result.text);","const clean = window.W3Flow?.safeText(visibleText(result.text)) ?? visibleText(result.text);\n      if(document.body.dataset.type==='parts'&&window.W3VerifiedData){try{const c=await fetch('/api/catalog',{cache:'no-store'}).then(r=>r.json());if(c.ok&&Array.isArray(c.parts))window.W3VerifiedData.parts=c.parts;}catch{}}"]
];for(const [needle,value] of changes){if(!s.includes(needle))throw Error('Expected follow-up hook missing: '+needle.slice(0,50));s=s.replace(needle,value)}
fs.writeFileSync(ui,s);const r=spawnSync(process.execPath,['--check',ui],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);