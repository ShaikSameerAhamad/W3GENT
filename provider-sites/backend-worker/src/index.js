import { json, err } from "./http.js";
import { publicDevices, SERVICES, findDevice, asPart, validContact, proof, id, dates, allowedTimes, qPart, qRepair, slots } from "./catalog.js";
import { safeEqual, receiptCheckToken } from "./crypto.js";
import { handleChat, handleModels } from "./llm.js";
import { handleAdmin } from "./admin.js";
import { handleEvents } from "./events.js";
import { demoOwnerStock } from "./demo-owner.js";
import { tellW3gent } from "./w3gent-changed.js";

// True when the request carries the backend key (a Worker secret) from the Vercel proxy.
export async function backendAuthorized(request, env) {
  const given = request.headers.get("x-demo-auth");
  return !!(given && env.BACKEND_KEY && (await safeEqual(given, env.BACKEND_KEY)));
}

export default {async fetch(request,env,ctx){return tellW3gent(request,env,ctx,await handle(request,env))}};

async function handle(request,env){
try{
 const u=new URL(request.url),p=u.pathname,db=env.DB,mode=env.MODE,method=request.method;
 if(method==="GET"&&p==="/health")return json({ok:true,service:mode==="a"?"voltparts":"mendwell",database:"D1",demo:true});
 const publicAvailability=mode==="a"&&p==="/api/public/availability.json"&&method==="GET";
 const publicSlots=mode==="b"&&p==="/api/public/slots.json"&&method==="GET";
 if(!publicAvailability&&!publicSlots&&!(await backendAuthorized(request,env)))return err("Unauthorized backend request.",403);
 if(p.startsWith("/admin/"))return handleAdmin(request,env);
 if(p==="/api/demo-owner/stock"&&mode==="a"&&method==="POST")return demoOwnerStock(request,env);
 if(p==="/api/w3gent/events"&&mode==="b"&&(method==="POST"||method==="GET"))return handleEvents(request,env);
 if(p==="/llm/v1/models"&&method==="GET")return handleModels(env);
 if(p==="/llm/v1/chat/completions"&&method==="POST")return handleChat(request,env);
 // Days until each repair service's next free slot, for W3GENT watches. 99 when none is free.
 if(publicSlots){const all=dates(),busy=new Set((await db.prepare("SELECT slot_at FROM appointments WHERE slot_at >= ? UNION SELECT slot_at FROM blocked_slots WHERE slot_at >= ?").bind(all[0],all[0]).all()).results.map(x=>x.slot_at)),at=all.findIndex(d=>allowedTimes.some(t=>!busy.has(d+"T"+t+":00"))),days=at<0?99:at+1;return json({ok:true,demo:true,updatedAt:new Date().toISOString(),items:SERVICES.map(s=>({serviceId:s.id,days_to_next_slot:days}))},200,true)}
 if(publicAvailability){const [parts,meta]=await Promise.all([db.prepare("SELECT sku,stock,price,device_id,category,revision FROM parts WHERE category<>'Demo' ORDER BY sku").all(),db.prepare("SELECT value FROM meta WHERE key='inventory_revision'").first()]);return json({ok:true,currency:"INR",demo:true,revision:Number(meta.value),updatedAt:new Date().toISOString(),items:parts.results.map(x=>({sku:x.sku,stock:x.stock,price:x.price,deviceId:x.device_id,category:x.category,revision:x.revision}))},200,true)}
 // W3GENT's receipt check link: status only, never names, emails, SKUs, totals or slots.
 if(method==="GET"&&p==="/api/receipts/check"){const ref=u.searchParams.get("reference")||"",given=u.searchParams.get("check")||"";const row=mode==="a"?await db.prepare("SELECT id,proof,created_at FROM reservations WHERE id=?").bind(ref).first():await db.prepare("SELECT id,proof,created_at FROM appointments WHERE id=?").bind(ref).first();if(!row||!(await safeEqual(given,await receiptCheckToken(row.proof))))return json({ok:false,reason:"Receipt not found."});return json({ok:true,reference:row.id,kind:mode==="a"?"reservation":"appointment",status:mode==="a"?"reserved":"confirmed",createdAt:row.created_at,demo:true})}
 if(method==="GET"&&mode==="a"){
  if(p==="/api/catalog"||p==="/api/parts"||p==="/api/compatibility"){let rows=(await db.prepare("SELECT * FROM parts WHERE category<>'Demo' ORDER BY sku").all()).results.map(asPart);
   if(p==="/api/catalog")return json({ok:true,devices:publicDevices(),parts:rows,asOf:new Date().toISOString(),currency:"INR",demo:true,repairPartnerUrl:env.PARTNER});
   const query=u.searchParams,dev=query.get("device")||"",cat=query.get("category")||"",search=query.get("search")||"";
   const found=findDevice(dev);if(p==="/api/compatibility"&&!found)return err("Device not in this verified demo catalogue. Please select one of the listed models.");
   rows=rows.filter(x=>(!dev||(found&&x.deviceId===found.id))&&(!cat||x.category.toLowerCase()===cat.toLowerCase())&&(!search||[x.name,x.description,x.deviceName,x.sku].some(v=>v.toLowerCase().includes(search.toLowerCase()))));
   if(p==="/api/parts")return json({ok:true,parts:rows});return json({ok:true,device:found,parts:rows,grounding:"Explicit demo compatibility mapping, not manufacturer certification."});
  }
  if(p==="/api/quote")return json(await qPart(db,u.searchParams.get("sku"),u.searchParams.get("quantity")||1));
  if(p==="/api/reservations/verify"){const row=await db.prepare("SELECT * FROM reservations WHERE id=? AND proof=?").bind(u.searchParams.get("reference"),u.searchParams.get("proof")).first();return json(row?{ok:true,reference:row.id,sku:row.sku,quantity:row.quantity,total:row.total,currency:"INR",createdAt:row.created_at,status:"reserved",demo:true}:{ok:false,reason:"Reservation not found or proof incorrect."})}
 }
 if(method==="GET"&&mode==="b"){
  if(p==="/api/services")return json({ok:true,services:SERVICES,devices:publicDevices(),partsPartnerUrl:env.PARTNER,demo:true});
  if(p==="/api/slots")return json(await slots(db,u.searchParams.get("date"),u.searchParams.get("serviceId")));
  if(p==="/api/estimate")return json(qRepair(u.searchParams.get("serviceId"),u.searchParams.get("device")));
  if(p==="/api/appointments/verify"){const row=await db.prepare("SELECT * FROM appointments WHERE id=? AND proof=?").bind(u.searchParams.get("reference"),u.searchParams.get("proof")).first();return json(row?{ok:true,reference:row.id,serviceId:row.service_id,deviceId:row.device_id,slotAt:row.slot_at,status:"confirmed",demo:true}:{ok:false,reason:"Appointment not found or proof incorrect."})}
 }
 if(method==="POST"&&p==="/api/reservations"&&mode==="a"){
  const x=await request.json();if(!validContact(x.contactName,x.contactEmail))return err("Enter a valid name and email in the supplier-owned form.");
  if(typeof x.idempotencyKey!=="string"||!/^[-a-zA-Z0-9_]{10,120}$/.test(x.idempotencyKey))return err("A valid request key is required.");
  const existing=await db.prepare("SELECT * FROM reservations WHERE idempotency=?").bind(x.idempotencyKey).first();if(existing)return json({ok:true,alreadyProcessed:true,reference:existing.id,proof:existing.proof,check:await receiptCheckToken(existing.proof),sku:existing.sku,quantity:existing.quantity,total:existing.total,currency:"INR",status:"reserved",demo:true});
  const quote=await qPart(db,x.sku,x.quantity);if(!quote.ok)return json(quote);
  if(!Number.isInteger(x.expectedRevision)||x.expectedRevision!==quote.expectedRevision)return err("Inventory changed. Refresh the quote before reserving.");
  const rid=id("VP"),token=proof(),now=new Date().toISOString();
  try{
   const result=await db.batch([
    db.prepare("UPDATE parts SET stock=stock-?,revision=revision+1,updated_at=? WHERE sku=? AND stock>=? AND revision=?").bind(quote.quantity,now,quote.sku,quote.quantity,quote.expectedRevision),
    db.prepare("INSERT INTO reservations(id,proof,sku,quantity,total,contact_name,contact_email,idempotency,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT revision FROM parts WHERE sku=?)=?").bind(rid,token,quote.sku,quote.quantity,quote.total,x.contactName.trim(),x.contactEmail.trim(),x.idempotencyKey,now,quote.sku,quote.expectedRevision+1),
    db.prepare("INSERT INTO stock_events(sku,previous_stock,next_stock,changed_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM reservations WHERE id=?)").bind(quote.sku,quote.available,quote.available-quote.quantity,now,rid),
    db.prepare("UPDATE meta SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='inventory_revision' AND EXISTS(SELECT 1 FROM reservations WHERE id=?)").bind(rid)
   ]);
   if(result[0].meta.changes!==1||result[1].meta.changes!==1)return err("Stock changed during reservation. Refresh availability.");
   return json({ok:true,reference:rid,proof:token,check:await receiptCheckToken(token),sku:quote.sku,quantity:quote.quantity,total:quote.total,currency:"INR",status:"reserved",demo:true});
  }catch(e){if(String(e).includes("UNIQUE"))return err("Stock or request changed. Refresh the quote; do not retry an unknown outcome.");throw e}
 }
 if(method==="POST"&&p==="/api/appointments"&&mode==="b"){
  const x=await request.json();if(!validContact(x.contactName,x.contactEmail))return err("Enter a valid name and email in the repair-site form.");
  if(typeof x.idempotencyKey!=="string"||!/^[-a-zA-Z0-9_]{10,120}$/.test(x.idempotencyKey))return err("A valid request key is required.");
  const existing=await db.prepare("SELECT * FROM appointments WHERE idempotency=?").bind(x.idempotencyKey).first();if(existing)return json({ok:true,alreadyProcessed:true,reference:existing.id,proof:existing.proof,check:await receiptCheckToken(existing.proof),status:"confirmed",serviceId:existing.service_id,slotAt:existing.slot_at,demo:true});
  const estimate=qRepair(x.serviceId,x.device);if(!estimate.ok)return json(estimate);
  if(!dates().includes(x.date)||!allowedTimes.includes(x.time))return err("Choose an available date and listed appointment time.");
  const at=x.date+"T"+x.time+":00",rid=id("MW"),token=proof(),now=new Date().toISOString();
  try{const ins=await db.prepare("INSERT INTO appointments(id,proof,service_id,device_id,slot_at,customer_name,customer_email,idempotency,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM blocked_slots WHERE slot_at=?)").bind(rid,token,x.serviceId,estimate.device.id,at,x.contactName.trim(),x.contactEmail.trim(),x.idempotencyKey,now,at).run();if(ins.meta.changes!==1)return err("That slot isn't available.");return json({ok:true,reference:rid,proof:token,check:await receiptCheckToken(token),status:"confirmed",serviceId:x.serviceId,serviceName:estimate.service.name,deviceId:estimate.device.id,slotAt:at,labor:estimate.service.labor,currency:"INR",partsIncluded:false,demo:true})}catch(e){if(String(e).includes("UNIQUE"))return err("The requested slot is booked or this request was already processed.");throw e}
 }
 return err("Unknown API endpoint.",404);
}catch(e){console.error(e);return err("Internal API error.",500)}
}
