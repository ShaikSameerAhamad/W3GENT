import { BookAppointment } from "./book-appointment-window.js";
const o=(p={},r=[])=>({type:'object',properties:p,required:r,additionalProperties:false});const s=d=>({type:'string',description:d});const get=async url=>(await fetch(url,{cache:'no-store'})).json();export async function registerActions(x){
x.register({name:'list_repair_services',description:'Public labor-only repair offerings and supported devices.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o(),execute:()=>get('/api/services')});
x.register({name:'get_labor_quote',description:'Public repair labor-only estimate without parts.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o({serviceId:s('Service'),device:s('Device')},['serviceId','device']),execute:({serviceId,device})=>get('/api/estimate?serviceId='+encodeURIComponent(serviceId)+'&device='+encodeURIComponent(device))});
x.register({name:'get_open_slots',description:'Public repair appointment availability by date.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o({serviceId:s('Service'),date:s('YYYY-MM-DD')},['serviceId','date']),execute:({serviceId,date})=>get('/api/slots?serviceId='+encodeURIComponent(serviceId)+'&date='+encodeURIComponent(date))});
 // The shared write: made in this site's own window (see BookAppointment).
 let serviceIds;try{const c=await (await fetch('/api/services',{cache:'no-store'})).json();serviceIds=c.services?.map(s=>s.id)}catch{}
 x.register(BookAppointment.definition({serviceIds}));
}
