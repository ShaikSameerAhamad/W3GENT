import {collectProviderDetails,showReceipt} from '../shared/provider-dialog.js';
const request=async (url,options)=>{const res=await fetch(url,options);return res.json();};
export const Supplier={
 async catalog(){return request('/api/catalog')},
 async parts(filters={}){const u=new URL('/api/parts',location.href);for(const [k,v]of Object.entries(filters))if(v)u.searchParams.set(k,v);return request(u);},
 async compatibility(device,category=''){const u=new URL('/api/compatibility',location.href);u.searchParams.set('device',device);if(category)u.searchParams.set('category',category);return request(u);},
 async quote(sku,quantity=1){const u=new URL('/api/quote',location.href);u.searchParams.set('sku',sku);u.searchParams.set('quantity',quantity);return request(u);},
 async reserve({sku,quantity=1}){
  const quote=await this.quote(sku,quantity);if(!quote.ok)return quote;
  const idempotencyKey=crypto.randomUUID();
  const result=await collectProviderDetails({title:'Reserve your part',explanation:'Review current supplier stock and give your details here. No payment is collected.',summary:[['Item',quote.name],['Quantity',quantity],['Price',`₹${quote.total.toLocaleString('en-IN')}`],['Remaining stock',quote.available]],submitLabel:'Confirm reservation',submit:details=>request('/api/reservations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...details,sku,quantity,expectedRevision:quote.expectedRevision,idempotencyKey})})});
  if(result.ok){if(result.proof)try{localStorage.setItem(`voltparts-receipt-${result.reference}`,JSON.stringify(result))}catch{};await showReceipt({title:'Part reserved',reference:result.reference,rows:[['SKU',result.sku],['Quantity',result.quantity],['Demo total',`₹${result.total.toLocaleString('en-IN')}`]]});document.dispatchEvent(new Event('business-changed'))}return result;
 },
};
