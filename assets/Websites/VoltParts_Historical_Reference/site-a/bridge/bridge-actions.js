// Executed on VoltParts origin by the official Cognizant action bridge.
// Independent callers only receive these explicitly authorized capabilities.
import {BridgeReservation} from './reserve-window.js';
const B_ORIGIN='http://localhost:4102';
const schema=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const s=description=>({type:'string',description});
const asJson=async path=>{const r=await fetch(new URL(path,location.origin),{credentials:'same-origin',cache:'no-store'});return r.json();};
export function registerActions(actions){
 actions.register({name:'get_parts_catalog',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Read publicly listed device models, SKUs and current parts catalogue. No personal data.',inputSchema:schema(),execute:()=>asJson('/api/catalog')});
 actions.register({name:'find_compatible_parts',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Return exact verified part compatibility from VoltParts. No identity details.',inputSchema:schema({device:s('Device model'),category:s('Optional category')},['device']),execute:({device,category})=>asJson(`/api/compatibility?device=${encodeURIComponent(device)}&category=${encodeURIComponent(category||'')}`)});
 actions.register({name:'get_part_availability',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Read a current supplier quote and stock revision for one SKU and quantity.',inputSchema:schema({sku:s('Exact SKU'),quantity:{type:'integer',minimum:1,maximum:3}},['sku','quantity']),execute:({sku,quantity})=>asJson(`/api/quote?sku=${encodeURIComponent(sku)}&quantity=${quantity}`)});
 actions.register(BridgeReservation.definition());
}
