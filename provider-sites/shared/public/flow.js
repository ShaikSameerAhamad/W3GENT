(()=>{"use strict";
const DEVICE=[{id:"PXL7A",name:"Zorvane 7A",p:/\b(?:zorvane|(?:google )?pixel)\s*7a\b/i},{id:"SGS22",name:"Tavrio S22",p:/\b(?:tavrio|(?:samsung )?galaxy)\s*s22\b/i},{id:"IP13",name:"Quellix 13",p:/\b(?:quellix|(?:apple )?iphone)\s*13\b/i},{id:"OP11",name:"Pexalo 11",p:/\b(?:pexalo|one\s*plus)\s*11\b/i}];
const SERVICE=[{id:"screen",name:"Display replacement",p:/\b(?:screen|display)\s*(?:replacement|repair)\b/i},{id:"battery",name:"Battery replacement",p:/\bbattery\s*(?:replacement|repair)\b/i},{id:"charging",name:"Charging port repair",p:/\bcharging\s*(?:port\s*)?(?:replacement|repair)\b/i},{id:"diagnostic",name:"Device health check",p:/\b(?:device\s*)?(?:health\s*)?check\b|\bdiagnostic\b/i}];
const state={device:"",service:"",date:"",time:"",want:false,last:""};
const lookup=(list,x)=>list.find(a=>a.id.toLowerCase()===String(x||"").trim().toLowerCase()||a.name.toLowerCase()===String(x||"").trim().toLowerCase());
const dates=()=>{const q=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));const n=Date.UTC(+q.year,+q.month-1,+q.day);return Array.from({length:10},(_,i)=>new Date(n+(i+1)*86400000).toISOString().slice(0,10));};
function learn(text,interaction){const s=String(text||""),v=interaction?.values||{};
 if(/^\s*(?:no|not now|cancel|stop)\s*$/i.test(s))state.want=false;
 else if(/\b(book|repair|mendwell|appointment|technician|fix my)\b/i.test(s)&&!/\b(?:don't|do not)\b/i.test(s))state.want=true;
 const device=lookup(DEVICE,v.device||v.model)||DEVICE.find(x=>x.p.test(s));if(device)state.device=device.id;
 const service=lookup(SERVICE,v.service||v.serviceId)||SERVICE.find(x=>x.p.test(s));if(service)state.service=service.id;
 const date=String(v.date||"")||(s.match(/\b20\d{2}-\d{2}-\d{2}\b/)||[])[0]||"";
 if(dates().includes(date))state.date=date;
 const time=String(v.time||"")||(s.match(/\b(?:09:30|11:00|14:00|16:30)\b/)||[])[0]||"";
 if(["09:30","11:00","14:00","16:30"].includes(time))state.time=time;
}
function ambiguous(text){let q=String(text||"").trim().toLowerCase();const BRANDS={zorvane:"zorvane",google:"zorvane",pixel:"zorvane",tavrio:"tavrio",samsung:"tavrio",quellix:"quellix",apple:"quellix",iphone:"quellix",pexalo:"pexalo",oneplus:"pexalo","one plus":"pexalo",android:""};if(!Object.hasOwn(BRANDS,q))return null;
 const ds=window.W3VerifiedData?.devices||DEVICE;
 const brand=BRANDS[q];
 const candidates=ds.filter(x=>!brand||x.name.toLowerCase().replace(/\s/g,"").includes(brand)).map(x=>({title:x.name,value:x.name,subtitle:"Only select this if it is your exact device"}));
 candidates.push({title:"My model is not listed",value:"not-supported",subtitle:"Don't substitute a different device"});
 return{version:1,components:[{kind:"choice",id:"device-check",title:"Which exact device?",description:"Brand alone isn't enough for verified compatibility.",options:candidates}]};
}
function enhance(spec){if(spec?.kind!=="form"||!spec.schema?.properties)return spec;const s=JSON.parse(JSON.stringify(spec));for(const [k,f] of Object.entries(s.schema.properties)){if(f.enum)continue;
 if(/device|model/i.test(k)){f.enum=(window.W3VerifiedData?.devices||DEVICE).map(x=>x.name).concat("My model is not listed");f.title="Exact device model";}
 if(/service/i.test(k)&&document.body.dataset.type==="repair"){const svc=window.W3VerifiedData?.services||[];if(svc.length){f.enum=svc.map(x=>x.id);f["x-ui"]={enumLabels:svc.map(x=>x.name)};f.title="Repair service";}}
 }return s;}
function fallback(text){const s=String(text||""),c=[],data=window.W3VerifiedData||{};const parts=(data.parts||[]).filter(x=>s.includes(x.sku));
 if(parts.length===1&&!/\b(?:reserved|reference|confirmation)\b/i.test(s)){const p=parts[0];c.push({kind:"info",id:"part-info",title:p.name,description:"Verified supplier catalogue",fields:{"SKU":p.sku,"Price":"₹"+p.price.toLocaleString("en-IN"),"Stock":p.stock+" available","Device":p.deviceName}});}
 if(/which (?:device|model)|exact device model/i.test(s))c.push({kind:"choice",id:"choose-device",title:"Select your exact device",options:(data.devices||DEVICE).map(x=>({title:x.name,value:x.name})).concat({title:"My model is not listed",value:"not-supported"})});
 if(/which (?:repair )?service|choose (?:a )?service/i.test(s)&&data.services?.length)c.push({kind:"choice",id:"choose-service",title:"Select a repair service",options:data.services.map(x=>({title:x.name,value:x.id,subtitle:"₹"+x.labor.toLocaleString("en-IN")+" · "+x.duration+" min"}))});
 if(/\?|let me know|tell me/i.test(s)&&/\b(?:time|slot)s?\b/i.test(s)&&!/\b(?:reference|confirmed|booked)\b/i.test(s)){const times=[...new Set([...s.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)(?:\s*([ap])\.?m\b\.?)?/gi)].map(m=>{let h=+m[1]
const ap=(m[3]||"").toLowerCase()
if(ap&&(h<1||h>12))return""
if(ap==="p"&&h<12)h+=12
if(ap==="a"&&h===12)h=0
return String(h).padStart(2,"0")+":"+m[2]}).filter(Boolean))].slice(0,8)
const days=[...new Set(s.match(/\b20\d\d-\d\d-\d\d\b/g)||[])],on=days.length===1?" on "+days[0]:""
if(times.length>=2)c.push({kind:"choice",id:"choose-time",title:"Pick a time"+(days.length===1?" for "+days[0]:""),options:times.map(t=>({title:t+" IST",value:t+on}))})
}
 if(/(?:which|what|preferred) date|date would you/i.test(s)&&!c.length)c.push({kind:"form",id:"choose-date",title:"Choose a date",schema:{type:"object",properties:{date:{type:"string",format:"date",title:"Date (IST)"}},required:["date"]},submitLabel:"Check dates"});
 return c.length?{version:1,components:c}:null;}
function link(){const p=new URLSearchParams({handoff:"voltparts"});if(state.device)p.set("device",state.device);if(state.service)p.set("service",state.service);if(state.date&&dates().includes(state.date))p.set("date",state.date);if(state.time)p.set("time",state.time);return"https://mendwell-agentic.vercel.app/?"+p.toString()+"#action";}
function offer(text){if(document.body.dataset.type!=="parts"||!state.want||!/mendwell|repair|appointment|booking|technician/i.test(String(text||"")))return null;if(/\bMW-[0-9A-F]{8}\b/.test(String(text)))return null;const url=link();if(url===state.last)return null;state.last=url;const d=lookup(DEVICE,state.device)?.name,s=lookup(SERVICE,state.service)?.name;const context=[d,s,state.date,state.time?state.time+" IST":""].filter(Boolean).join(" · ");return{version:1,components:[{kind:"html",id:"repair-handoff",title:"Continue on Mendwell",description:"Your repair is not booked yet. Review and confirm there.",html:"<p>"+(context||"Repair appointment")+"</p><p><a href=\""+url+"\">Review booking on Mendwell ↗</a></p><p>Only selections are transferred; no contact details.</p>"}]};}
function stripToolMarkup(v){return String(v??"").replace(/<render_cruse[\s\S]*?(?:<\/render_cruse>|$)/gi,"").replace(/```(?:json)?\s*\{[^`]*"(?:render_cruse|presentation|components)"[\s\S]*?(?:```|$)/gi,"").replace(/\n{3,}/g,"\n\n").trim()}
function safeText(v){v=stripToolMarkup(v)
if(document.body.dataset.type!=="parts")return v;return String(v).replace(/\bYour repair details have been confirmed\b/gi,"Your repair preferences are ready (not booked)").replace(/\bYour (?:repair )?(?:appointment|booking) (?:is|was|has been) (?:booked|confirmed)\b/gi,"Your repair preferences are ready (not booked)");}
async function applyMendwell(loadSlots,status){if(document.body.dataset.type!=="repair")return;const p=new URL(location.href).searchParams;if(p.get("handoff")!=="voltparts")return;
 const d=lookup(DEVICE,p.get("device")),s=lookup(SERVICE,p.get("service"));const sel=x=>document.querySelector(x);
 if(d&&Array.from(sel("#device").options).some(o=>o.value===d.id))sel("#device").value=d.id;
 if(s&&Array.from(sel("#service").options).some(o=>o.value===s.id))sel("#service").value=s.id;
 const day=p.get("date")||"";if(dates().includes(day)&&Array.from(sel("#date").options).some(o=>o.value===day))sel("#date").value=day;
 await loadSlots();const time=p.get("time")||"";const available=Array.from(sel("#time").options).some(o=>o.value===time);
 if(available)sel("#time").value=time;const section=sel("#action");if(!section)return;
 const banner=document.createElement("div");banner.className="w3-handoff-note";const head=document.createElement("strong"),desc=document.createElement("p");head.textContent="From VoltParts — ready to review";desc.textContent=[d?.name||"Choose a device",s?.name||"Choose a repair",day&&dates().includes(day)?day:"",available?time+" IST":""].filter(Boolean).join(" · ")+". No appointment has been booked. Review and confirm below.";banner.append(head,desc);section.prepend(banner);}
function reset(){state.device='';state.service='';state.date='';state.time='';state.want=false;state.last='';}
window.W3Flow=Object.freeze({learn,ambiguous,enhance,fallback,offer,safeText,applyMendwell,dates,link,reset});})();
