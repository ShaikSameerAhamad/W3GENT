// This file runs only in VoltParts' own top-level action window for cross-site writes.
// Contact fields are collected there, never passed to the calling agent.
import {collectProviderDetails,showReceipt} from '../../shared/provider-dialog.js';
const B_ORIGIN='http://localhost:4102';
export class BridgeReservation{
 static definition(){return {name:'reserve_part',effect:'irreversible',availability:'bridge',callerOrigins:[B_ORIGIN],confirmsInWindow:true,description:'Open a supplier-owned window for a customer to confirm one compatible part reservation. Only SKU and quantity cross the agent bridge. The provider window requests contact details after user approval.',inputSchema:{type:'object',additionalProperties:false,required:['sku','quantity'],properties:{sku:{type:'string'},quantity:{type:'integer',minimum:1,maximum:3}}},execute:BridgeReservation.reserve};}
 static async reserve({sku,quantity}){
  const quoteResponse=await fetch(`/api/quote?sku=${encodeURIComponent(sku)}&quantity=${quantity}`,{cache:'no-store'});const quote=await quoteResponse.json();if(!quote.ok)return quote;
  const css=document.createElement('link');css.rel='stylesheet';css.href='/shared/provider-dialog.css';document.head.append(css);
  const idempotencyKey=crypto.randomUUID();
  const r=await collectProviderDetails({title:'Reserve at VoltParts',explanation:'You are now on the supplier’s own website. Your personal details stay with VoltParts, not the referring repair agent.',summary:[['Part',quote.name],['Quantity',quantity],['Price',`₹${quote.total.toLocaleString('en-IN')}`]],submitLabel:'Confirm demo reservation',submit:async details=>{
   const response=await fetch('/api/reservations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...details,sku,quantity,expectedRevision:quote.expectedRevision,idempotencyKey})});return response.json();}});
  if(r.ok){if(r.proof)try{localStorage.setItem(`voltparts-receipt-${r.reference}`,JSON.stringify(r))}catch{};await showReceipt({title:'Supplier reservation',reference:r.reference,rows:[['SKU',sku],['Quantity',quantity]],notice:'Demo reservation only. No payment was collected.'});}
  // Never disclose the private proof or identity values to the calling origin.
  return r.ok?{ok:true,reference:r.reference,sku:r.sku,quantity:r.quantity,total:r.total,currency:'INR',status:'reserved',demo:true}:{ok:false,reason:r.reason||'Reservation declined.'};
 }
}
