// Provider window only: no customer name/email is given to a partner network.
import {Repairs} from '../business.js';
const A_ORIGIN='http://127.0.0.1:4101';
export class BridgeBooking{
 static definition(){return {name:'book_appointment',effect:'irreversible',availability:'bridge',callerOrigins:[A_ORIGIN],confirmsInWindow:true,description:'Book a real demo technician slot in the repair provider’s own browser window. Never request identity details via an agent.',inputSchema:{type:'object',additionalProperties:false,required:['serviceId','device','date','time'],properties:{serviceId:{type:'string'},device:{type:'string'},date:{type:'string',format:'date'},time:{type:'string'}}},execute:BridgeBooking.execute};}
 static async execute(args){const css=document.createElement('link');css.rel='stylesheet';css.href='/shared/provider-dialog.css';document.head.append(css);const result=await Repairs.book(args);if(!result.ok)return result;return {ok:true,reference:result.reference,serviceId:result.serviceId,slotAt:result.slotAt,status:'confirmed',demo:true,partsIncluded:false};}
}
