
const DEVICES=[
{id:"PXL7A",name:"Google Pixel 7a",aliases:["pixel7a","googlepixel7a","pixel 7a","google pixel 7a"]},
{id:"SGS22",name:"Samsung Galaxy S22",aliases:["s22","galaxys22","samsunggalaxys22","samsung s22"]},
{id:"IP13",name:"Apple iPhone 13",aliases:["iphone13","appleiphone13","iphone 13"]},
{id:"OP11",name:"OnePlus 11",aliases:["oneplus11","oneplus 11","op11"]}];
const SERVICES=[
{id:"screen",name:"Display replacement",category:"Screen",description:"A cracked or unresponsive display.",labor:899,duration:60,currency:"INR"},
{id:"battery",name:"Battery replacement",category:"Battery",description:"Short battery life or unexpected shutdowns.",labor:549,duration:45,currency:"INR"},
{id:"charging",name:"Charging port repair",category:"Charging",description:"Charging failures and loose connectors.",labor:649,duration:60,currency:"INR"},
{id:"diagnostic",name:"Device health check",category:"Diagnostic",description:"Unsure what needs repair? Begin with an inspection.",labor:299,duration:30,currency:"INR"}];
const normalize=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
const findDevice=s=>DEVICES.find(d=>[d.id,d.name,...d.aliases].some(x=>normalize(x)===normalize(s)))||null;
const asPart=(p)=>({sku:p.sku,name:p.name,category:p.category,deviceId:p.device_id,deviceName:DEVICES.find(x=>x.id===p.device_id)?.name||p.device_id,price:p.price,stock:p.stock,description:p.description,kind:p.kind,visual:p.visual,revision:p.revision,updatedAt:p.updated_at});
const json=(o,status=200,cors=false)=>new Response(JSON.stringify(o),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...(cors?{"access-control-allow-origin":"*"}:{})}});
const err=(reason,status=400)=>json({ok:false,reason},status);
const validContact=(n,e)=>typeof n==="string"&&n.trim().length>=2&&n.length<=80&&typeof e==="string"&&e.length<=120&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const proof=()=>crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
const id=(p)=>p+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
const dates=()=>{const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));const start=Date.UTC(+parts.year,+parts.month-1,+parts.day);return Array.from({length:10},(_,i)=>new Date(start+(i+1)*86400000).toISOString().slice(0,10))};
const allowedTimes=["09:30","11:00","14:00","16:30"];
const qPart=async(db,sku,quantity)=>{const p=await db.prepare("SELECT * FROM parts WHERE sku=?").bind(String(sku||"").toUpperCase()).first();const n=Number(quantity);if(!p)return {ok:false,reason:"Unknown product SKU."};if(!Number.isInteger(n)||n<1||n>3)return {ok:false,reason:"Quantity must be 1–3."};if(p.stock<n)return {ok:false,reason:"Only "+p.stock+" available. No reservation was made.",sku:p.sku,available:p.stock};return {ok:true,sku:p.sku,name:p.name,quantity:n,unitPrice:p.price,total:p.price*n,currency:"INR",expectedRevision:p.revision,available:p.stock,priceIncludes:"Demo part only. No payment collected."}};
const qRepair=(svc,device)=>{const s=SERVICES.find(x=>x.id===svc),d=findDevice(device);if(!s)return {ok:false,reason:"Unknown repair service."};if(!d)return {ok:false,reason:"Select a supported device model.",supportedDevices:DEVICES.map(x=>x.name)};return {ok:true,service:s,device:d,estimatedLabor:s.labor,partCost:"not included",total:"pending part verification",currency:"INR",disclaimer:"Labor-only estimate. Parts, taxes and final repair are not confirmed.",demo:true}};
async function slots(db,date,svc){const d=String(date||"");if(!dates().includes(d))return {ok:false,reason:"Select a date between tomorrow and ten days ahead.",validDates:dates()};if(svc&&!SERVICES.some(s=>s.id===svc))return {ok:false,reason:"Unknown repair service."};const result=await db.prepare("SELECT slot_at FROM appointments WHERE slot_at LIKE ?").bind(d+"%").all();const busy=new Set(result.results.map(x=>x.slot_at));return {ok:true,date:d,slots:allowedTimes.map(time=>({time,at:d+"T"+time+":00",available:!busy.has(d+"T"+time+":00")})),demo:true,timezone:"Asia/Kolkata"}}
export default {async fetch(request,env){
try{
 const u=new URL(request.url),p=u.pathname,db=env.DB,mode=env.MODE,method=request.method;
 if(method==="GET"&&p==="/health")return json({ok:true,service:mode==="a"?"voltparts":"mendwell",database:"D1",demo:true});
 const publicAvailability=mode==="a"&&p==="/api/public/availability.json"&&method==="GET";
 if(!publicAvailability&&request.headers.get("x-demo-auth")!==env.BACKEND_SECRET)return err("Unauthorized backend request.",403);
 if(publicAvailability){const [parts,meta]=await Promise.all([db.prepare("SELECT sku,stock,price,device_id,category,revision FROM parts ORDER BY sku").all(),db.prepare("SELECT value FROM meta WHERE key='inventory_revision'").first()]);return json({ok:true,currency:"INR",demo:true,revision:Number(meta.value),updatedAt:new Date().toISOString(),items:parts.results.map(x=>({sku:x.sku,stock:x.stock,price:x.price,deviceId:x.device_id,category:x.category,revision:x.revision}))},200,true)}
 if(method==="GET"&&mode==="a"){
  if(p==="/api/catalog"||p==="/api/parts"||p==="/api/compatibility"){let rows=(await db.prepare("SELECT * FROM parts ORDER BY sku").all()).results.map(asPart);
   if(p==="/api/catalog")return json({ok:true,devices:DEVICES,parts:rows,asOf:new Date().toISOString(),currency:"INR",demo:true,repairPartnerUrl:env.PARTNER});
   const query=u.searchParams,dev=query.get("device")||"",cat=query.get("category")||"",search=query.get("search")||"";
   const found=findDevice(dev);if(p==="/api/compatibility"&&!found)return err("Device not in this verified demo catalogue. Please select one of the listed models.");
   rows=rows.filter(x=>(!dev||(found&&x.deviceId===found.id))&&(!cat||x.category.toLowerCase()===cat.toLowerCase())&&(!search||[x.name,x.description,x.deviceName,x.sku].some(v=>v.toLowerCase().includes(search.toLowerCase()))));
   if(p==="/api/parts")return json({ok:true,parts:rows});return json({ok:true,device:found,parts:rows,grounding:"Explicit demo compatibility mapping, not manufacturer certification."});
  }
  if(p==="/api/quote")return json(await qPart(db,u.searchParams.get("sku"),u.searchParams.get("quantity")||1));
  if(p==="/api/reservations/verify"){const row=await db.prepare("SELECT * FROM reservations WHERE id=? AND proof=?").bind(u.searchParams.get("reference"),u.searchParams.get("proof")).first();return json(row?{ok:true,reference:row.id,sku:row.sku,quantity:row.quantity,total:row.total,currency:"INR",createdAt:row.created_at,status:"reserved",demo:true}:{ok:false,reason:"Reservation not found or proof incorrect."})}
 }
 if(method==="GET"&&mode==="b"){
  if(p==="/api/services")return json({ok:true,services:SERVICES,devices:DEVICES,partsPartnerUrl:env.PARTNER,demo:true});
  if(p==="/api/slots")return json(await slots(db,u.searchParams.get("date"),u.searchParams.get("serviceId")));
  if(p==="/api/estimate")return json(qRepair(u.searchParams.get("serviceId"),u.searchParams.get("device")));
  if(p==="/api/appointments/verify"){const row=await db.prepare("SELECT * FROM appointments WHERE id=? AND proof=?").bind(u.searchParams.get("reference"),u.searchParams.get("proof")).first();return json(row?{ok:true,reference:row.id,serviceId:row.service_id,deviceId:row.device_id,slotAt:row.slot_at,status:"confirmed",demo:true}:{ok:false,reason:"Appointment not found or proof incorrect."})}
 }
 if(method==="POST"&&p==="/api/reservations"&&mode==="a"){
  const x=await request.json();if(!validContact(x.contactName,x.contactEmail))return err("Enter a valid name and email in the supplier-owned form.");
  if(typeof x.idempotencyKey!=="string"||!/^[-a-zA-Z0-9_]{10,120}$/.test(x.idempotencyKey))return err("A valid request key is required.");
  const existing=await db.prepare("SELECT * FROM reservations WHERE idempotency=?").bind(x.idempotencyKey).first();if(existing)return json({ok:true,alreadyProcessed:true,reference:existing.id,proof:existing.proof,sku:existing.sku,quantity:existing.quantity,total:existing.total,currency:"INR",status:"reserved",demo:true});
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
   return json({ok:true,reference:rid,proof:token,sku:quote.sku,quantity:quote.quantity,total:quote.total,currency:"INR",status:"reserved",demo:true});
  }catch(e){if(String(e).includes("UNIQUE"))return err("Stock or request changed. Refresh the quote; do not retry an unknown outcome.");throw e}
 }
 if(method==="POST"&&p==="/api/appointments"&&mode==="b"){
  const x=await request.json();if(!validContact(x.contactName,x.contactEmail))return err("Enter a valid name and email in the repair-site form.");
  if(typeof x.idempotencyKey!=="string"||!/^[-a-zA-Z0-9_]{10,120}$/.test(x.idempotencyKey))return err("A valid request key is required.");
  const existing=await db.prepare("SELECT * FROM appointments WHERE idempotency=?").bind(x.idempotencyKey).first();if(existing)return json({ok:true,alreadyProcessed:true,reference:existing.id,proof:existing.proof,status:"confirmed",serviceId:existing.service_id,slotAt:existing.slot_at,demo:true});
  const estimate=qRepair(x.serviceId,x.device);if(!estimate.ok)return json(estimate);
  if(!dates().includes(x.date)||!allowedTimes.includes(x.time))return err("Choose an available date and listed appointment time.");
  const at=x.date+"T"+x.time+":00",rid=id("MW"),token=proof(),now=new Date().toISOString();
  try{await db.prepare("INSERT INTO appointments(id,proof,service_id,device_id,slot_at,customer_name,customer_email,idempotency,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(rid,token,x.serviceId,estimate.device.id,at,x.contactName.trim(),x.contactEmail.trim(),x.idempotencyKey,now).run();return json({ok:true,reference:rid,proof:token,status:"confirmed",serviceId:x.serviceId,serviceName:estimate.service.name,deviceId:estimate.device.id,slotAt:at,labor:estimate.service.labor,currency:"INR",partsIncluded:false,demo:true})}catch(e){if(String(e).includes("UNIQUE"))return err("The requested slot is booked or this request was already processed.");throw e}
 }
 return err("Unknown API endpoint.",404);
}catch(e){console.error(e);return err("Internal API error.",500)}
}};
