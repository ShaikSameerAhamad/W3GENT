import { ReservePart } from "./reserve-part-window.js";
const o=(p={},r=[])=>({type:'object',properties:p,required:r,additionalProperties:false}),s=d=>({type:'string',description:d});const get=async u=>{const v=await(await fetch(u,{cache:'no-store'})).json();if(v&&typeof v==='object'){v.currency='INR';v.priceUnits='whole Indian rupees';const money=n=>'₹'+Number(n).toLocaleString('en-IN');if(v.parts)v.parts=v.parts.map(p=>({...p,currency:'INR',priceDisplay:money(p.price)}));if(typeof v.total==='number')v.totalDisplay=money(v.total)}return v};export async function registerActions(x){
 x.register({name:'get_parts_catalog',description:'Public compatible part catalogue.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o(),execute:()=>get('/api/catalog')});
 x.register({name:'find_compatible_parts',description:'Exact public supplier part compatibility.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o({device:s('Device model')},['device']),execute:({device})=>get('/api/compatibility?device='+encodeURIComponent(device))});
 x.register({name:'get_part_availability',description:'Public live SKU price/stock.',effect:'read',availability:'bridge',callerOrigins:['*'],inputSchema:o({sku:s('SKU'),quantity:{type:'integer',minimum:1,maximum:3}},['sku','quantity']),execute:({sku,quantity})=>get('/api/quote?sku='+encodeURIComponent(sku)+'&quantity='+quantity)});
 // The shared write: made in this site's own window (see ReservePart).
 let skus;try{const c=await (await fetch('/api/catalog',{cache:'no-store'})).json();skus=c.parts?.map(p=>p.sku)}catch{}
 x.register(ReservePart.definition({skus}));
}
