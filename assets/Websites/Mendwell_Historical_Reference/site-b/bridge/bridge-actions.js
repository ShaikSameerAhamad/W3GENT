// Independent published bridge: VoltParts may read public repair services and slots.
import {BridgeBooking} from './booking-window.js';
const A_ORIGIN='http://127.0.0.1:4101';
const obj=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});const str=description=>({type:'string',description});
const get=async path=>{const response=await fetch(new URL(path,location.origin),{cache:'no-store'});return response.json()};
export function registerActions(actions){
 actions.register({name:'list_repair_services',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Read public Mendwell services, supported devices and labor-only prices.',inputSchema:obj(),execute:()=>get('/api/services')});
 actions.register({name:'get_labor_quote',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Return labor-only estimate for a supported device and service, parts not included.',inputSchema:obj({serviceId:str('Service id'),device:str('Device model')},['serviceId','device']),execute:({serviceId,device})=>get(`/api/estimate?serviceId=${encodeURIComponent(serviceId)}&device=${encodeURIComponent(device)}`)});
 actions.register({name:'get_open_slots',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Return live demo technician appointment slots for a selected date.',inputSchema:obj({serviceId:str('Service id'),date:{type:'string',format:'date'}},['serviceId','date']),execute:({serviceId,date})=>get(`/api/slots?date=${encodeURIComponent(date)}&serviceId=${encodeURIComponent(serviceId)}`)});
 actions.register(BridgeBooking.definition());
}
