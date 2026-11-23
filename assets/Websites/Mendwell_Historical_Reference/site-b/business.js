import {collectProviderDetails,showReceipt} from '../shared/provider-dialog.js';
const req=async(u,o)=>{const r=await fetch(u,o);return r.json()};
export const Repairs={
 services:()=>req('/api/services'),
 slots:({date,serviceId})=>req(`/api/slots?date=${encodeURIComponent(date)}&serviceId=${encodeURIComponent(serviceId)}`),
 quote:({serviceId,device})=>req(`/api/estimate?serviceId=${encodeURIComponent(serviceId)}&device=${encodeURIComponent(device)}`),
 async book({serviceId,device,date,time}){
  const q=await this.quote({serviceId,device});if(!q.ok)return q;
  const slot=await this.slots({date,serviceId});if(!slot.ok)return slot;
  if(!slot.slots.find(s=>s.time===time)?.available)return {ok:false,reason:'That slot is not available. Refresh and choose another.'};
  const idempotencyKey=crypto.randomUUID();
  const result=await collectProviderDetails({title:'Confirm a repair visit',explanation:'This appointment books a technician visit. It does not reserve or guarantee any replacement component.',summary:[['Service',q.service.name],['Device',q.device.name],['Time',`${date} at ${time} IST`],['Labor estimate',`₹${q.estimatedLabor.toLocaleString('en-IN')} (parts excluded)`]],submitLabel:'Confirm appointment',submit:details=>req('/api/appointments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...details,serviceId,device,date,time,idempotencyKey})})});
  if(result.ok){if(result.proof)try{localStorage.setItem(`mendwell-appointment-${result.reference}`,JSON.stringify(result))}catch{};await showReceipt({title:'Visit confirmed',reference:result.reference,rows:[['Service',result.serviceName||q.service.name],['When',`${date} · ${time} IST`],['Labor estimate',`₹${q.estimatedLabor.toLocaleString('en-IN')}`]],notice:'This confirms a demo technician appointment only. Parts and repairs are not guaranteed.'});document.dispatchEvent(new Event('repair-booked'));}
  return result;
 }
};
