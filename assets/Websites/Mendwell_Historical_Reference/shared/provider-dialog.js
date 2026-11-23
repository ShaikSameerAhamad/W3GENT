// Provider-owned contact form: fields stay on the provider origin and never pass
// through a peer agent's chat context or CRUSE presentation.
export async function collectProviderDetails({title,explanation,summary=[],submitLabel='Confirm',submit,onCancel}={}){
 if(typeof document==='undefined')return {ok:false,reason:'Provider window unavailable.'};
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='provider-dialog';
  const body=document.createElement('form');body.className='provider-modal-body';body.method='dialog';
  const heading=document.createElement('h2');heading.textContent=title;heading.id=`provider-title-${crypto.randomUUID()}`;dialog.setAttribute('aria-labelledby',heading.id);
  const lead=document.createElement('p');lead.textContent=explanation;
  const details=document.createElement('div');details.className='modal-summary';for(const [key,value] of summary){const p=document.createElement('div');const strong=document.createElement('strong');strong.textContent=`${key}: `;p.append(strong,document.createTextNode(String(value)));details.append(p);}
  const name=document.createElement('input');name.type='text';name.name='contactName';name.maxLength=80;name.minLength=2;name.autocomplete='name';name.required=true;name.placeholder='Your name';const email=document.createElement('input');email.type='email';email.name='contactEmail';email.maxLength=120;email.autocomplete='email';email.required=true;email.placeholder='you@example.com';
  const field=(label,input)=>{const wrapper=document.createElement('label');wrapper.textContent=label;wrapper.append(input);return wrapper;};
  const error=document.createElement('div');error.className='error-line';error.setAttribute('role','alert');
  const acts=document.createElement('div');acts.className='modal-actions';const cancel=document.createElement('button');cancel.type='button';cancel.className='modal-secondary';cancel.textContent='Keep browsing';const confirm=document.createElement('button');confirm.type='submit';confirm.className='modal-primary';confirm.textContent=submitLabel;
  acts.append(cancel,confirm);body.append(heading,lead,details,field('Name',name),field('Email',email),error,acts);dialog.append(body);document.body.append(dialog);
  let settled=false;function finish(result){if(settled)return;settled=true;dialog.close();dialog.remove();resolve(result);}
  cancel.addEventListener('click',()=>finish({ok:false,reason:'Visitor cancelled the operation.'}));
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish({ok:false,reason:'Visitor cancelled the operation.'})});
  body.addEventListener('submit',async e=>{e.preventDefault();error.textContent='';confirm.disabled=true;confirm.textContent='Processing…';try{const result=await submit({contactName:name.value.trim(),contactEmail:email.value.trim()});if(result.ok)finish(result);else{error.textContent=result.reason||'Operation declined.';confirm.disabled=false;confirm.textContent=submitLabel;}}catch(e){error.textContent='Outcome unknown. Check your receipt before retrying.';confirm.disabled=false;confirm.textContent=submitLabel;}});
  dialog.showModal();name.focus();
 });
}
export function showReceipt({title,reference,rows=[],notice='This is a demonstration confirmation. No payment was taken.'}){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='provider-dialog';const div=document.createElement('div');div.className='provider-modal-body';const h=document.createElement('h2');h.textContent=title;const ico=document.createElement('div');ico.className='success-icon';ico.textContent='✓';const ref=document.createElement('div');ref.className='receipt-code';ref.textContent=reference;const s=document.createElement('div');s.className='modal-summary';for(const [k,v] of rows){const p=document.createElement('div');p.textContent=`${k}: ${v}`;s.append(p)}const note=document.createElement('p');note.textContent=notice;const done=document.createElement('button');done.className='modal-primary';done.textContent='Done';div.append(ico,h,ref,s,note,done);d.append(div);document.body.append(d);const cleanup=()=>{d.close();d.remove();resolve()};done.addEventListener('click',cleanup);d.addEventListener('cancel',e=>{e.preventDefault();cleanup()});d.showModal();
 });
}
