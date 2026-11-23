// Actions are owned by VoltParts. Cognizant's unmodified runtime exposes the
// listed actions as website_<name> tools. Same functions power the manual UI.
import {Supplier} from './business.js';
const obj=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const str=(description)=>({type:'string',description});
const qty={type:'integer',minimum:1,maximum:3,description:'Number of units to reserve (1–3).'};
export function registerActions(actions){
 actions.register({name:'get_parts_catalog',description:'Read verified device models, exact SKU-to-device compatibility, current supplier prices, inventory and supported operations. Fetch fresh data for each request. Never guess an unlisted match.',effect:'read',inputSchema:obj(),execute:()=>Supplier.catalog()});
 actions.register({name:'find_compatible_parts',description:'Return only exact model-compatible parts from the supplier database. Ask for the precise device model and part category first. This is a fixed demo compatibility mapping, not manufacturer certification.',effect:'read',inputSchema:obj({device:str('Exact device model, e.g. Google Pixel 7a'),category:str('Optional part category Screen, Battery, or Charging')},['device']),execute:({device,category})=>Supplier.compatibility(device,category||'')});
 actions.register({name:'get_part_availability',description:'Return a current supplier quote with stock, price and inventory revision for an exact SKU. Read again in the same turn immediately before reserving.',effect:'read',inputSchema:obj({sku:str('Exact supplier SKU'),quantity:qty},['sku','quantity']),execute:({sku,quantity})=>Supplier.quote(sku,quantity)});
 actions.register({name:'reserve_part',description:'Reserve a supplier part ONLY after the visitor explicitly asks. Read fresh availability first. The runtime requests confirmation, then VoltParts collects contact details in its own form; never ask for identity or card details through a partner request. Results are verified supplier-issued demo receipts. Do not retry after unknown outcomes.',effect:'irreversible',inputSchema:obj({sku:str('Exact compatible supplier SKU'),quantity:qty},['sku','quantity']),execute:({sku,quantity})=>Supplier.reserve({sku,quantity})});
}
