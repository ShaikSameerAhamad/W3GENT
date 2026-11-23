import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createStore} from './data.mjs';

const ROOT=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const MIMES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.hocon':'text/plain; charset=utf-8','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.ico':'image/x-icon'};
const send=(res,status,data,headers={})=>{const isJSON=typeof data!=='string';const body=isJSON?JSON.stringify(data):data;res.writeHead(status,{'Content-Type':isJSON?'application/json; charset=utf-8':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(body);};
const sendJson=(res,data)=>send(res,data?.ok===false?400:200,data);
const fail=(res,status,message)=>send(res,status,{ok:false,reason:message});
const isPublicArtifact=p=> p==='/agent-manifest.json'||p==='/links.json'||p==='/agent-mcp.json'||p.endsWith('.network.json')||p.startsWith('/.well-known/');
function readBody(req){return new Promise((resolve,reject)=>{let size=0,chunks=[];req.on('data',chunk=>{size+=chunk.length;if(size>16_384){reject(Object.assign(new Error('Request too large'),{status:413}));req.destroy();return;}chunks.push(chunk)});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'))}catch{reject(Object.assign(new Error('Invalid JSON'),{status:400}))}});req.on('error',reject);});}
function sameOrigin(req,mode){const origin=req.headers.origin;const target=(mode==='a'?process.env.PUBLIC_A_ORIGIN:process.env.PUBLIC_B_ORIGIN)||`http://${req.headers.host}`;const sec=req.headers['sec-fetch-site'];return !!origin&&origin===target&&(!sec||sec==='same-origin'||sec==='none');}
function serveFile(res,dir,pathname){let safe;try{safe=decodeURIComponent(pathname)}catch{return fail(res,400,'Invalid path')};if(safe.includes('\\')||safe.includes('\0'))return fail(res,400,'Invalid path');let rel=safe.replace(/^\/+/, '');if(!rel||rel.endsWith('/'))rel+='index.html';const real=path.resolve(dir,rel);if(real!==dir&&!real.startsWith(dir+path.sep))return fail(res,403,'Invalid path');let stat;try{stat=fs.statSync(real)}catch{return fail(res,404,'File not found');}if(!stat.isFile())return fail(res,404,'File not found');const ext=path.extname(real);const headers={'Content-Type':MIMES[ext]||'application/octet-stream','Cache-Control':isPublicArtifact(pathname)?'no-store':'public, max-age=60','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
 if(isPublicArtifact(pathname))headers['Access-Control-Allow-Origin']='*';
 if(pathname==='/runtime/sandbox-worker.js')headers['Content-Security-Policy']="default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
 if(!pathname.startsWith('/bridge/'))headers['X-Frame-Options']='SAMEORIGIN';
 if(ext==='.html'){
  headers['Content-Security-Policy']=["default-src 'self'","img-src 'self' data:","script-src 'self'","style-src 'self' 'unsafe-inline'","font-src 'self'","connect-src 'self' https: http://127.0.0.1:* http://localhost:*","frame-src 'self' https: http://127.0.0.1:* http://localhost:*","object-src 'none'","base-uri 'self'","form-action 'self'","upgrade-insecure-requests"].filter(x=> !(x==='upgrade-insecure-requests' && process.env.NODE_ENV!=='production')).join('; ');
 }
 res.writeHead(200,headers);fs.createReadStream(real).pipe(res);
}
export function createSiteServer({mode='a',port,host,dbFile,adminToken=process.env.DEMO_ADMIN_TOKEN}={}){
 if(!['a','b'].includes(mode))throw new Error('Mode must be a or b');
 const siteDir=path.join(ROOT,mode==='a'?'site-a':'site-b');const dataFile=dbFile||path.join(ROOT,'data',`${mode}.sqlite`);
 const store=createStore(dataFile,{mode});
 const handle=async(req,res)=>{
  const url=new URL(req.url,'http://local.invalid'); const p=url.pathname;
  if(p==='/health')return send(res,200,{ok:true,service:mode==='a'?'voltparts':'mendwell',demo:true});
  if(p.startsWith('/api/')){
   if(req.method==='OPTIONS')return fail(res,405,'CORS preflight is not enabled on private APIs.');
   if(mode==='a'&&req.method==='GET'){
    if(p==='/api/catalog')return send(res,200,{...store.catalog(),repairPartnerUrl:process.env.PUBLIC_B_ORIGIN||'http://localhost:4102'});
    if(p==='/api/parts')return send(res,200,{ok:true,parts:store.listParts({device:url.searchParams.get('device')||'',category:url.searchParams.get('category')||'',search:url.searchParams.get('search')||''})});
    if(p==='/api/compatibility')return sendJson(res,store.compatibility({device:url.searchParams.get('device'),category:url.searchParams.get('category')||''}));
    if(p==='/api/quote')return sendJson(res,store.quotePart({sku:url.searchParams.get('sku'),quantity:Number(url.searchParams.get('quantity')||1)}));
    if(p==='/api/public/availability.json')return send(res,200,store.availability(),{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
    if(p==='/api/reservations/verify')return sendJson(res,store.verifyPartReservation({reference:url.searchParams.get('reference'),proof:url.searchParams.get('proof')}));
   }
   if(mode==='b'&&req.method==='GET'){
    if(p==='/api/services')return send(res,200,{ok:true,services:store.getServices(),devices:store.getDevices(),partsPartnerUrl:process.env.PUBLIC_A_ORIGIN||'http://127.0.0.1:4101',demo:true});
    if(p==='/api/slots')return sendJson(res,store.slots({date:url.searchParams.get('date'),serviceId:url.searchParams.get('serviceId')}));
    if(p==='/api/estimate')return sendJson(res,store.quoteRepair({serviceId:url.searchParams.get('serviceId'),device:url.searchParams.get('device')}));
    if(p==='/api/appointments/verify')return sendJson(res,store.verifyAppointment({reference:url.searchParams.get('reference'),proof:url.searchParams.get('proof')}));
   }
   if(req.method==='POST'){
    if(p==='/api/admin/stock'&&mode==='a'){
     if(!adminToken)return fail(res,403,'Stock admin endpoint is disabled. Set DEMO_ADMIN_TOKEN.');
     const supplied=(req.headers.authorization||'').replace(/^Bearer /,'');
     if(supplied.length!==adminToken.length||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(adminToken)))return fail(res,403,'Unauthorized.');
     const body=await readBody(req);return sendJson(res,store.setStock(body));
    }
    if(!sameOrigin(req,mode))return fail(res,403,'Cross-origin writes are prohibited. Use the provider-owned window.');
    const body=await readBody(req);
    if(p==='/api/reservations'&&mode==='a')return sendJson(res,store.reservePart(body));
    if(p==='/api/appointments'&&mode==='b')return sendJson(res,store.bookAppointment(body));
   }
   return fail(res,404,'Unknown API endpoint.');
  }
  if(p.startsWith('/shared/'))return serveFile(res,path.join(ROOT,'shared'),p.slice('/shared/'.length));
  return serveFile(res,siteDir,p);
 };
 const server=http.createServer((req,res)=>{handle(req,res).catch(err=>{console.error(`[${mode}]`,err);if(!res.headersSent)fail(res,err.status||500,err.status?err.message:'Internal server error');else res.destroy();});});
 function listen(){return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port||0,host,()=>{server.off('error',reject);resolve(server.address());});})}
 function close(){return new Promise(resolve=>server.close(()=>{store.close();resolve();}));}
 return {server,store,listen,close,mode};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const mode=process.argv[2]||'a';const port=Number(process.env.PORT|| (mode==='a'?4101:4102));const instance=createSiteServer({mode,port});await instance.listen();console.log(`${mode==='a'?'VoltParts':'Mendwell'} running at http://${mode==='a'?'127.0.0.1':'localhost'}:${port}`);
}
