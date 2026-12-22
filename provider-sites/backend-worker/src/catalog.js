// Catalogue data and business rules, moved unchanged from the original single-file Worker.
// Made-up phone names (23 Dec 2026). The old names stay as aliases, so earlier links and chats still match.
export const DEVICES=[
{id:"PXL7A",name:"Zorvane 7A",aliases:["pixel7a","googlepixel7a","pixel 7a","google pixel 7a"]},
{id:"SGS22",name:"Tavrio S22",aliases:["s22","galaxys22","samsunggalaxys22","samsung s22"]},
{id:"IP13",name:"Quellix 13",aliases:["iphone13","appleiphone13","iphone 13"]},
{id:"OP11",name:"Pexalo 11",aliases:["oneplus11","oneplus 11","op11"]}];
export const SERVICES=[
{id:"screen",name:"Display replacement",category:"Screen",description:"A cracked or unresponsive display.",labor:899,duration:60,currency:"INR"},
{id:"battery",name:"Battery replacement",category:"Battery",description:"Short battery life or unexpected shutdowns.",labor:549,duration:45,currency:"INR"},
{id:"charging",name:"Charging port repair",category:"Charging",description:"Charging failures and loose connectors.",labor:649,duration:60,currency:"INR"},
{id:"diagnostic",name:"Device health check",category:"Diagnostic",description:"Unsure what needs repair? Begin with an inspection.",labor:299,duration:30,currency:"INR"}];
export const normalize=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
// What callers see: no aliases, so agents only read the current names.
export const publicDevices=()=>DEVICES.map(({id,name})=>({id,name}));
export const findDevice=s=>DEVICES.find(d=>[d.id,d.name,...d.aliases].some(x=>normalize(x)===normalize(s)))||null;
export const asPart=(p)=>({sku:p.sku,name:p.name,category:p.category,deviceId:p.device_id,deviceName:DEVICES.find(x=>x.id===p.device_id)?.name||p.device_id,price:p.price,stock:p.stock,description:p.description,kind:p.kind,visual:p.visual,revision:p.revision,updatedAt:p.updated_at});
export const validContact=(n,e)=>typeof n==="string"&&n.trim().length>=2&&n.length<=80&&typeof e==="string"&&e.length<=120&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const proof=()=>crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
export const id=(p)=>p+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
export const dates=()=>{const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));const start=Date.UTC(+parts.year,+parts.month-1,+parts.day);return Array.from({length:10},(_,i)=>new Date(start+(i+1)*86400000).toISOString().slice(0,10))};
export const allowedTimes=["09:30","11:00","14:00","16:30"];
export const qPart=async(db,sku,quantity)=>{const p=await db.prepare("SELECT * FROM parts WHERE sku=?").bind(String(sku||"").toUpperCase()).first();const n=Number(quantity);if(!p)return {ok:false,reason:"Unknown product SKU."};if(!Number.isInteger(n)||n<1||n>3)return {ok:false,reason:"Quantity must be 1–3."};if(p.stock<n)return {ok:false,reason:"Only "+p.stock+" available. No reservation was made.",sku:p.sku,available:p.stock};return {ok:true,sku:p.sku,name:p.name,quantity:n,unitPrice:p.price,total:p.price*n,currency:"INR",expectedRevision:p.revision,available:p.stock,priceIncludes:"Demo part only. No payment collected."}};
export const qRepair=(svc,device)=>{const s=SERVICES.find(x=>x.id===svc),d=findDevice(device);if(!s)return {ok:false,reason:"Unknown repair service."};if(!d)return {ok:false,reason:"Select a supported device model.",supportedDevices:DEVICES.map(x=>x.name)};return {ok:true,service:s,device:{id:d.id,name:d.name},estimatedLabor:s.labor,partCost:"not included",total:"pending part verification",currency:"INR",disclaimer:"Labor-only estimate. Parts, taxes and final repair are not confirmed.",demo:true}};
export async function slots(db,date,svc){const d=String(date||"");if(!dates().includes(d))return {ok:false,reason:"Select a date between tomorrow and ten days ahead.",validDates:dates()};if(svc&&!SERVICES.some(s=>s.id===svc))return {ok:false,reason:"Unknown repair service."};const result=await db.prepare("SELECT slot_at FROM appointments WHERE slot_at LIKE ? UNION SELECT slot_at FROM blocked_slots WHERE slot_at LIKE ?").bind(d+"%",d+"%").all();const busy=new Set(result.results.map(x=>x.slot_at));return {ok:true,date:d,slots:allowedTimes.map(time=>({time,at:d+"T"+time+":00",available:!busy.has(d+"T"+time+":00")})),demo:true,timezone:"Asia/Kolkata"}}
