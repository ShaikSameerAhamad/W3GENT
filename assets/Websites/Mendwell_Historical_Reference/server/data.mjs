import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const now = () => new Date().toISOString();
const rows = stmt => stmt.all().map(row=>({...row}));
const publicId = (prefix) => `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const same = (a,b) => String(a||'').toLowerCase().trim() === String(b||'').toLowerCase().trim();
const validateContact = (name,email)=> typeof name==='string' && name.trim().length>=2 && name.length<=80 && typeof email==='string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length<=120;
const normalizedDevice = text=>String(text||'').toLowerCase().replace(/[^a-z0-9]/g,'');

const devices = [
 ['PXL7A','Google Pixel 7a','pixel7a,googlepixel7a,pixel 7a,google pixel 7a'],
 ['SGS22','Samsung Galaxy S22','s22,galaxys22,samsunggalaxys22,samsung s22'],
 ['IP13','Apple iPhone 13','iphone13,appleiphone13,iphone 13'],
 ['OP11','OnePlus 11','oneplus11,oneplus 11,op11']
];
const parts = [
 ['SCR-PXL7A-01','Pixel 7a OLED screen','Screen','PXL7A',2490,0,'A precision-matched OLED replacement display.','Display','SEA GLASS'],
 ['BAT-PXL7A-01','Pixel 7a replacement battery','Battery','PXL7A',1250,8,'High-capacity cell with model-specific connector.','Battery','OCHRE'],
 ['SCR-S22-01','Galaxy S22 display assembly','Screen','SGS22',3890,5,'Full display assembly designed for Galaxy S22.','Display','LILAC'],
 ['BAT-S22-01','Galaxy S22 replacement battery','Battery','SGS22',1490,12,'Battery pack designed for the standard S22.','Battery','BLUSH'],
 ['SCR-IP13-01','iPhone 13 OLED display','Screen','IP13',3190,4,'Replacement OLED display for iPhone 13.','Display','ICE'],
 ['CHR-IP13-01','iPhone 13 charging connector','Charging','IP13',790,14,'Charging connector flex assembly for iPhone 13.','Connector','LIME'],
 ['SCR-OP11-01','OnePlus 11 screen assembly','Screen','OP11',2990,7,'Display assembly matched to OnePlus 11.','Display','SKY'],
 ['BAT-OP11-01','OnePlus 11 replacement battery','Battery','OP11',1390,9,'Power cell matched to OnePlus 11.','Battery','SAND']
];
const services=[
 ['screen','Display replacement','Screen','A cracked or unresponsive display.',899,60],
 ['battery','Battery replacement','Battery','Short battery life or unexpected shutdowns.',549,45],
 ['charging','Charging port repair','Charging','Charging failures and loose connectors.',649,60],
 ['diagnostic','Device health check','Diagnostic','Unsure what needs repair? Begin with an inspection.',299,30]
];

export function createStore(file,{mode='both'}={}){
 if(file!==':memory:') fs.mkdirSync(path.dirname(file),{recursive:true});
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 db.exec(`CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY,name TEXT NOT NULL,aliases TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
 if(mode!=='b')db.exec(`CREATE TABLE IF NOT EXISTS parts(sku TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,device_id TEXT NOT NULL,price INTEGER NOT NULL,stock INTEGER NOT NULL CHECK(stock>=0),description TEXT NOT NULL,kind TEXT NOT NULL,visual TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL,FOREIGN KEY(device_id) REFERENCES devices(id));
 CREATE TABLE IF NOT EXISTS stock_events(id INTEGER PRIMARY KEY AUTOINCREMENT,sku TEXT NOT NULL,previous_stock INTEGER NOT NULL,next_stock INTEGER NOT NULL,changed_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reservations(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL,sku TEXT NOT NULL,quantity INTEGER NOT NULL,total INTEGER NOT NULL,contact_name TEXT NOT NULL,contact_email TEXT NOT NULL,idempotency TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,FOREIGN KEY(sku) REFERENCES parts(sku));`);
 if(mode!=='a')db.exec(`CREATE TABLE IF NOT EXISTS services(id TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,labor INTEGER NOT NULL,duration INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS appointments(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL,service_id TEXT NOT NULL,device_id TEXT NOT NULL,slot_at TEXT NOT NULL,customer_name TEXT NOT NULL,customer_email TEXT NOT NULL,idempotency TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,FOREIGN KEY(service_id) REFERENCES services(id));
 CREATE UNIQUE INDEX IF NOT EXISTS unique_appointment_slot ON appointments(slot_at);`);
 const t=now();
 for (const [id,name,aliases] of devices) db.prepare('INSERT OR IGNORE INTO devices(id,name,aliases) VALUES (?,?,?)').run(id,name,aliases);
 if(mode!=='b')for(const [sku,name,cat,device,price,stock,desc,kind,visual] of parts)db.prepare('INSERT OR IGNORE INTO parts(sku,name,category,device_id,price,stock,description,kind,visual,revision,updated_at) VALUES(?,?,?,?,?,?,?,?,?,1,?)').run(sku,name,cat,device,price,stock,desc,kind,visual,t);
 if(mode!=='a')for (const [id,name,category,description,labor,duration] of services) db.prepare('INSERT OR IGNORE INTO services(id,name,category,description,labor,duration) VALUES(?,?,?,?,?,?)').run(id,name,category,description,labor,duration);
 if(!db.prepare("SELECT value FROM meta WHERE key='inventory_revision'").get())db.prepare('INSERT INTO meta(key,value) VALUES (?,?)').run('inventory_revision','1');

 function getDevices(){return rows(db.prepare('SELECT id,name,aliases FROM devices ORDER BY name')).map(({id,name,aliases})=>({id,name,aliases:aliases.split(',').map(x=>x.trim())}));}
 function resolveDevice(query){const key=normalizedDevice(query);return getDevices().find(d=>[d.id,d.name,...d.aliases].some(x=>normalizedDevice(x)===key))||null;}
 function listParts({device='',category='',search=''}={}){
  const p=rows(db.prepare('SELECT p.*,d.name AS device_name FROM parts p JOIN devices d ON d.id=p.device_id ORDER BY p.sku'));
  const found=resolveDevice(device);
  return p.filter(x=>(!device||(found&&x.device_id===found.id))&&(!category||same(x.category,category))&&(!search||[x.name,x.description,x.device_name,x.sku].some(s=>s.toLowerCase().includes(String(search).toLowerCase())))).map(x=>({sku:x.sku,name:x.name,category:x.category,deviceId:x.device_id,deviceName:x.device_name,price:x.price,stock:x.stock,description:x.description,kind:x.kind,visual:x.visual,revision:x.revision,updatedAt:x.updated_at}));
 }
 function getPart(sku){return listParts().find(p=>p.sku===String(sku||'').toUpperCase());}
 function catalog(){return {ok:true,devices:getDevices(),parts:listParts(),asOf:now(),currency:'INR',demo:true};}
 function compatibility({device='',category=''}={}){const resolved=resolveDevice(device);if(!resolved)return {ok:false,reason:'Device not in this verified demo catalogue. Please select one of the listed models.',supportedDevices:getDevices().map(d=>d.name)};return {ok:true,device:resolved,parts:listParts({device:resolved.id,category}),grounding:'Compatibility is verified against this explicit demo device-to-SKU mapping. This is not a real manufacturer compatibility certification.'};}
 function availability(){const rev=Number(db.prepare("SELECT value FROM meta WHERE key='inventory_revision'").get().value);return {ok:true,currency:'INR',demo:true,revision:rev,updatedAt:now(),items:listParts().map(({sku,stock,price,deviceId,category,revision})=>({sku,stock,price,deviceId,category,revision}))};}
 function quotePart({sku,quantity=1}){const p=getPart(sku),n=Number(quantity);if(!p)return {ok:false,reason:'Unknown product SKU.'};if(!Number.isInteger(n)||n<1||n>3)return {ok:false,reason:'Quantity must be 1–3.'};if(p.stock<n)return {ok:false,reason:`Only ${p.stock} available. No reservation was made.`,sku:p.sku,available:p.stock};return {ok:true,sku:p.sku,name:p.name,quantity:n,unitPrice:p.price,total:p.price*n,currency:'INR',expectedRevision:p.revision,available:p.stock,priceIncludes:'Demo part only. No payment collected.'};}
 function reservePart(payload){
  const {sku,quantity=1,expectedRevision,contactName,contactEmail,idempotencyKey}=payload||{};
  if(!validateContact(contactName,contactEmail))return {ok:false,reason:'Enter a valid name and email in the supplier-owned form.'};
  if(typeof idempotencyKey!=='string'||!/^[-a-zA-Z0-9_]{10,120}$/.test(idempotencyKey))return {ok:false,reason:'A valid idempotency key is required.'};
  try{
   db.exec('BEGIN IMMEDIATE');
   const old=db.prepare('SELECT * FROM reservations WHERE idempotency=?').get(idempotencyKey);
   if(old){db.exec('ROLLBACK');return {ok:true,alreadyProcessed:true,reference:old.id,sku:old.sku,quantity:old.quantity,total:old.total,currency:'INR',status:'reserved',demo:true};}
   const q=quotePart({sku,quantity});if(!q.ok){db.exec('ROLLBACK');return q;}
   if(!Number.isInteger(expectedRevision)||expectedRevision!==q.expectedRevision){db.exec('ROLLBACK');return {ok:false,reason:'Inventory changed. Refresh the quote before reserving.',currentRevision:q.expectedRevision};}
   const id=publicId('VP'),proof=crypto.randomBytes(24).toString('base64url');
   const result=db.prepare('UPDATE parts SET stock=stock-?,revision=revision+1,updated_at=? WHERE sku=? AND stock>=? AND revision=?').run(quantity,now(),q.sku,quantity,expectedRevision);
   if(result.changes!==1){db.exec('ROLLBACK');return {ok:false,reason:'Stock changed. Please recheck availability.'};}
   db.prepare('INSERT INTO reservations VALUES (?,?,?,?,?,?,?,?,?)').run(id,crypto.createHash('sha256').update(proof).digest('hex'),q.sku,q.quantity,q.total,contactName.trim(),contactEmail.trim(),idempotencyKey,now());
   db.prepare("UPDATE meta SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='inventory_revision'").run();
   db.prepare('INSERT INTO stock_events(sku,previous_stock,next_stock,changed_at) VALUES(?,?,?,?)').run(q.sku,q.available,q.available-q.quantity,now());
   db.exec('COMMIT');
   return {ok:true,reference:id,proof,sku:q.sku,quantity:q.quantity,total:q.total,currency:'INR',status:'reserved',demo:true};
  }catch(e){try{db.exec('ROLLBACK')}catch{} if(e.code==='SQLITE_CONSTRAINT_UNIQUE')return {ok:false,reason:'A booking already uses this request ID.'};throw e}
 }
 function verifyPartReservation({reference,proof}){const r=db.prepare('SELECT id,sku,quantity,total,token_hash,created_at FROM reservations WHERE id=?').get(reference);if(!r||!proof||!crypto.timingSafeEqual(Buffer.from(crypto.createHash('sha256').update(String(proof)).digest('hex')),Buffer.from(r.token_hash)))return {ok:false,reason:'Reservation not found or proof incorrect.'};return {ok:true,reference:r.id,sku:r.sku,quantity:r.quantity,total:r.total,currency:'INR',createdAt:r.created_at,status:'reserved',demo:true};}
 function setStock({sku,stock}){const p=getPart(sku),n=Number(stock);if(!p)return {ok:false,reason:'Unknown SKU.'};if(!Number.isInteger(n)||n<0||n>999)return {ok:false,reason:'Stock must be 0–999.'};db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE parts SET stock=?,revision=revision+1,updated_at=? WHERE sku=?').run(n,now(),p.sku);db.prepare("UPDATE meta SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='inventory_revision'").run();db.prepare('INSERT INTO stock_events(sku,previous_stock,next_stock,changed_at) VALUES(?,?,?,?)').run(p.sku,p.stock,n,now());db.exec('COMMIT');return {ok:true,sku:p.sku,previous:p.stock,stock:n,revision:p.revision+1}}catch(e){db.exec('ROLLBACK');throw e}}
 function getEvents({limit=20}={}){return db.prepare('SELECT * FROM stock_events ORDER BY id DESC LIMIT ?').all(Math.min(Math.max(limit,1),100)).map(x=>({...x}));}
 function getServices(){return rows(db.prepare('SELECT * FROM services ORDER BY labor')).map(x=>({id:x.id,name:x.name,category:x.category,description:x.description,labor:x.labor,duration:x.duration,currency:'INR'}));}
 function service(id){return getServices().find(s=>s.id===String(id));}
 function dates(){const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});const parts=Object.fromEntries(fmt.formatToParts(new Date()).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));const start=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)));return Array.from({length:10},(_,i)=>new Date(start.getTime()+i*86400000+86400000).toISOString().slice(0,10));}
 function slots({date,serviceId}={}){const d=String(date||'');if(!dates().includes(d))return {ok:false,reason:'Select a date between tomorrow and ten days ahead.',validDates:dates()};if(serviceId&&!service(serviceId))return {ok:false,reason:'Unknown repair service.'};const all=['09:30','11:00','14:00','16:30'];const busy=db.prepare('SELECT slot_at FROM appointments WHERE slot_at LIKE ?').all(`${d}%`).map(r=>r.slot_at);return {ok:true,date:d,slots:all.map(time=>({time,at:`${d}T${time}:00`,available:!busy.includes(`${d}T${time}:00`)})),demo:true,timezone:'Asia/Kolkata'};}
 function quoteRepair({serviceId,device}={}){const svc=service(serviceId),dev=resolveDevice(device);if(!svc)return {ok:false,reason:'Unknown repair service.'};if(!dev)return {ok:false,reason:'Select a supported device model.',supportedDevices:getDevices().map(d=>d.name)};return {ok:true,service:svc,device:dev,estimatedLabor:svc.labor,partCost:'not included',total:'pending part verification',currency:'INR',disclaimer:'This is a labor-only estimate. Parts, taxes and final repairs are not confirmed.',demo:true};}
 function bookAppointment(data){const {serviceId,device,date,time,contactName,contactEmail,idempotencyKey}=data||{};if(!validateContact(contactName,contactEmail))return {ok:false,reason:'Enter a valid name and email in the repair-site form.'};if(typeof idempotencyKey!=='string'||!/^[-a-zA-Z0-9_]{10,120}$/.test(idempotencyKey))return {ok:false,reason:'Valid request key required.'};const q=quoteRepair({serviceId,device});if(!q.ok)return q;const window=slots({date,serviceId});if(!window.ok)return window;const available=window.slots.find(s=>s.time===time);if(!available)return {ok:false,reason:'Choose a listed appointment time.'};try{db.exec('BEGIN IMMEDIATE');const old=db.prepare('SELECT * FROM appointments WHERE idempotency=?').get(idempotencyKey);if(old){db.exec('ROLLBACK');return {ok:true,alreadyProcessed:true,reference:old.id,status:'confirmed',serviceId:old.service_id,slotAt:old.slot_at,demo:true};}if(db.prepare('SELECT 1 FROM appointments WHERE slot_at=?').get(available.at)){db.exec('ROLLBACK');return {ok:false,reason:'That technician slot was booked. Choose another time.'};}const id=publicId('MW'),proof=crypto.randomBytes(24).toString('base64url');db.prepare('INSERT INTO appointments VALUES (?,?,?,?,?,?,?,?,?)').run(id,crypto.createHash('sha256').update(proof).digest('hex'),serviceId,q.device.id,available.at,contactName.trim(),contactEmail.trim(),idempotencyKey,now());db.exec('COMMIT');return {ok:true,reference:id,proof,status:'confirmed',serviceId,serviceName:q.service.name,deviceId:q.device.id,slotAt:available.at,labor:q.service.labor,currency:'INR',partsIncluded:false,demo:true};}catch(e){try{db.exec('ROLLBACK')}catch{}if(String(e.code||'').includes('CONSTRAINT'))return {ok:false,reason:'The requested slot has already been booked.'};throw e}}
 function verifyAppointment({reference,proof}={}){const r=db.prepare('SELECT * FROM appointments WHERE id=?').get(reference);if(!r||!proof||!crypto.timingSafeEqual(Buffer.from(crypto.createHash('sha256').update(String(proof)).digest('hex')),Buffer.from(r.token_hash)))return {ok:false,reason:'Appointment not found or proof incorrect.'};return {ok:true,reference:r.id,serviceId:r.service_id,deviceId:r.device_id,slotAt:r.slot_at,status:'confirmed',demo:true}}
 function close(){db.close()}
 return {db,close,getDevices,resolveDevice,listParts,getPart,catalog,compatibility,availability,quotePart,reservePart,verifyPartReservation,setStock,getEvents,getServices,service,dates,slots,quoteRepair,bookAppointment,verifyAppointment};
}
