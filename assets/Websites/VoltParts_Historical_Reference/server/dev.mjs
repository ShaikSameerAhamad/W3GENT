import {createSiteServer} from './serve.mjs';
const a=createSiteServer({mode:'a',port:Number(process.env.PORT_A||4101)});
const b=createSiteServer({mode:'b',port:Number(process.env.PORT_B||4102)});
await Promise.all([a.listen(),b.listen()]);
console.log('\n  W3GENT independent provider sites\n');
console.log(`  A — VoltParts  http://127.0.0.1:${Number(process.env.PORT_A||4101)}`);
console.log(`  B — Mendwell   http://localhost:${Number(process.env.PORT_B||4102)}`);
console.log('\n  These intentionally use different loopback hostnames to avoid sharing the official runtime\'s development-only BYOK cookie across sites.\n');
process.on('SIGINT',async()=>{await Promise.all([a.close(),b.close()]);process.exit(0)});
