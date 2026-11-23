// Layout integration for Cognizant's unmodified runtime, NOT an agent runner.
const icon=(name)=>{
 const icons={spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',expand:'<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',minimize:'<path d="M8 3v5H3M16 3v5h5M3 16h5v5M21 16h-5v5"/>',close:'<path d="M5 5l14 14M19 5L5 19"/>',settings:'<path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="m19.4 15 .1.1 1.3 1.1-1.8 3.1-1.6-.6a8 8 0 0 1-1.6.9l-.3 1.7H8.5l-.3-1.7a8 8 0 0 1-1.6-.9l-1.6.6-1.8-3.1 1.3-1.1a8 8 0 0 1 0-2.2L3.2 12l1.8-3.1 1.6.6a8 8 0 0 1 1.6-.9l.3-1.7h7l.3 1.7a8 8 0 0 1 1.6.9l1.6-.6 1.8 3.1-1.3 1.1a8 8 0 0 1 0 2.2Z"/>',minus:'<path d="M5 12h14"/>'};return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
};
export class AssistantShell{
 constructor({brand='Website',label='AI assistant',partner='Partner website'}={}){
  this.brand=brand;this.partner=partner;this.label=label;this.opened=false;this.expanded=false;this.busy=0;this.active='chat';this.render();this.bind();this.boot();
 }
 render(){
  document.body.insertAdjacentHTML('beforeend',`<div class="ai-edge" aria-hidden="true"></div>
  <button class="ai-launcher" id="ai-launcher" type="button" aria-label="Open ${this.label}" aria-controls="ai-workspace" aria-expanded="false">${icon('spark')}<span class="launch-dot"></span></button>
  <section class="ai-workspace" id="ai-workspace" aria-label="${this.label}" role="region" hidden>
   <header class="ai-topbar"><span class="ai-brand-dot">✦</span><div class="ai-title"><strong>${this.label}</strong><small>${this.brand} · Browser agent</small></div><div class="ai-spacer"></div><button class="ai-control" id="ai-max" title="Expand to full screen" aria-label="Expand chatbot">${icon('expand')}</button><button class="ai-control" id="ai-close" title="Close chat" aria-label="Close chatbot">${icon('close')}</button></header>
   <nav class="ai-navigation" aria-label="Assistant views"><button class="ai-tab" type="button" data-ai-tab="chat" aria-selected="true">Chat</button><button class="ai-tab" type="button" data-ai-tab="activity" aria-selected="false">Agent activity</button><button class="ai-tab" type="button" data-ai-tab="settings" aria-selected="false">Settings</button></nav>
   <div id="agent-app"><div class="ai-panel ai-panel-chat" data-ai-panel="chat"><div data-ns-slot="header"></div><div data-ns-slot="chat"></div></div><div class="ai-panel ai-panel-activity" data-ai-panel="activity" hidden><div data-ns-slot="agents"></div></div><div class="ai-panel ai-panel-settings" data-ai-panel="settings" hidden><div class="ai-settings-intro"><strong>AI provider &amp; privacy</strong><p>Use your own provider key or connect with OpenRouter. Settings stay outside the chat conversation.</p></div><details open><summary class="sr-only">AI model setup</summary><div data-ns-slot="settings"></div></details><div class="ai-permission-card"><strong>Cross-website connections</strong><p>Before this assistant contacts ${this.partner}, the official runtime asks for your permission. The destination can share only explicitly authorized actions. A reservation or appointment needs separate provider confirmation. You can decline a connection without losing this website.</p></div></div></div>
  </section>`);
  this.launcher=document.getElementById('ai-launcher');this.workspace=document.getElementById('ai-workspace');
 }
 bind(){
  this.launcher.addEventListener('click',()=>this.open());document.getElementById('ai-close').addEventListener('click',()=>this.close());document.getElementById('ai-max').addEventListener('click',()=>this.expand());
  for(const t of document.querySelectorAll('[data-ai-tab]'))t.addEventListener('click',()=>this.panel(t.dataset.aiTab));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&this.opened&&!document.querySelector('dialog[open]')){if(this.expanded)this.expand(false);else this.close();}});
  document.querySelectorAll('[data-open-agent]').forEach(el=>el.addEventListener('click',()=>this.open()));
  document.querySelectorAll('[data-open-ai-settings]').forEach(el=>el.addEventListener('click',()=>this.showSettings()));
 }
 open(){this.opened=true;this.workspace.hidden=false;this.launcher.hidden=true;this.launcher.setAttribute('aria-expanded','true');this.workspace.querySelector('.ai-tab[aria-selected="true"]')?.focus({preventScroll:true});}
 close(){this.opened=false;this.workspace.hidden=true;this.launcher.hidden=false;this.launcher.setAttribute('aria-expanded','false');this.launcher.focus({preventScroll:true});}
 expand(force){this.expanded=force===undefined?!this.expanded:Boolean(force);this.workspace.classList.toggle('is-fullscreen',this.expanded);const button=document.getElementById('ai-max');button.innerHTML=icon(this.expanded?'minimize':'expand');button.title=this.expanded?'Return to compact widget':'Expand to full screen';button.setAttribute('aria-label',button.title);}
 panel(name){this.active=name;for(const p of this.workspace.querySelectorAll('[data-ai-panel]'))p.hidden=p.dataset.aiPanel!==name;for(const t of this.workspace.querySelectorAll('[data-ai-tab]'))t.setAttribute('aria-selected',String(t.dataset.aiTab===name));}
 showSettings(){this.open();this.panel('settings');}
 focusChat(){this.open();this.panel('chat');this.workspace.querySelector('#ns-input')?.focus();}
 setBusy(on){this.busy=Math.max(0,this.busy+(on?1:-1));document.body.classList.toggle('ai-busy',this.busy>0);}
 async boot(){
  try{
   const {boot}=await import('/runtime/index.js');
   const result=await boot('#agent-app',{originUrl:new URL('/',location.href).href,sandboxWorkerUrl:new URL('/runtime/sandbox-worker.js',location.href).href});
   this.engine=result.engine;this.trace=result.trace;
   const active=new Set();
   const events=(e)=>{const x=e.detail||{};if(x.kind!=='run')return;if(x.phase==='start'&&!active.has(x.id)){active.add(x.id);this.setBusy(true);}if(['end','fail'].includes(x.phase)&&active.delete(x.id))this.setBusy(false);};
   this.trace?.addEventListener('event',events);
   // The official runtime owns all inference, chat context, provider settings,
   // consent dialogs and origin-checked website action dispatch.
   window.__w3gentAgentReady=true;
  }catch(e){
   this.panel('chat');const slot=this.workspace.querySelector('[data-ns-slot="chat"]');slot.textContent='';const box=document.createElement('div');box.style='padding:22px;font-size:13px;line-height:1.8;color:#5c6f69';box.innerHTML='<strong>AI runtime not installed yet.</strong><p>The main website works normally. Run <code>npm run setup:official</code> to install Cognizant’s pinned, unmodified browser runtime and generate its network files. Then reload.</p>';slot.append(box);console.warn('Official runtime not loaded:',e.message);
  }
 }
}
export function mountAssistant(opts){window.W3GENT_ASSISTANT=new AssistantShell(opts);return window.W3GENT_ASSISTANT;}
