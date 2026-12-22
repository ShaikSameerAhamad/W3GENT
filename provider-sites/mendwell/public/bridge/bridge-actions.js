import { wrapActions } from "./w3gent-calls.js";
import { BookAppointment } from "./book-appointment-window.js";
import { SAY_DAY, withDay } from "../slot-day.js";
// The four services, the same list as the page's own tools (site-actions.js), so callers can offer a choice.
export const SERVICE_IDS=['screen','battery','charging','diagnostic'];const svc={type:'string',description:'Service id from list_repair_services',enum:SERVICE_IDS};
const o=(p={},r=[])=>({type:'object',properties:p,required:r,additionalProperties:false});const s=d=>({type:'string',description:d});const get=async url=>(await fetch(url,{cache:'no-store'})).json();export function registerActions(x){x=wrapActions(x);
x.register({name:'list_repair_services',description:'Public labor-only repair offerings and supported devices.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o(),execute:()=>get('/api/services')});
x.register({name:'get_labor_quote',description:'Public repair labor-only estimate without parts.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o({serviceId:svc,device:s('Device')},['serviceId','device']),execute:({serviceId,device})=>get('/api/estimate?serviceId='+encodeURIComponent(serviceId)+'&device='+encodeURIComponent(device))});
x.register({name:'get_open_slots',description:'Public repair appointment availability by date. '+SAY_DAY,effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o({serviceId:svc,date:s('YYYY-MM-DD')},['serviceId','date']),execute:async({serviceId,date})=>withDay(await get('/api/slots?serviceId='+encodeURIComponent(serviceId)+'&date='+encodeURIComponent(date)))});
 // The shared write: made in this site's own window (see BookAppointment).
 x.register(BookAppointment.definition({ serviceIds: SERVICE_IDS }));
}
