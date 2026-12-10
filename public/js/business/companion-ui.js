import {h} from '../ui.js';
export const portrait='/brand/companion-portrait.jpg';
export function voicePrompt(control,{label='Tell Simrah',notify=()=>{}}={}){
 const language=h('select',{'aria-label':'Dictation language'},h('option',{value:'en-NG'},'English'),h('option',{value:'ha-NG'},'Hausa'));
 const button=h('button',{type:'button',class:'bw-button secondary',onclick:()=>{
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech){notify('Voice dictation is unavailable in this browser. Type in Hausa or English.',true);return;}
  const recognition=new Speech();recognition.lang=language.value;recognition.interimResults=false;recognition.onresult=e=>{control.value+=(control.value?' ':'')+e.results[0][0].transcript;control.dispatchEvent(new Event('input',{bubbles:true}));};
  recognition.onerror=e=>notify(e.error==='not-allowed'?'Allow microphone access in your browser settings.':'Could not hear that. Try again.',true);recognition.start();
 }},'🎙 Dictate');
 return h('div',{class:'bw-voice'},h('img',{src:portrait,alt:'Simrah',width:42,height:42}),h('div',null,h('strong',null,label),h('div',{class:'bw-voice-actions'},language,button)));
}
export function floatingCompanion({root,brand,api,notify,has,parseCommand}){
 const panel=h('section',{class:'bw-chat',role:'dialog','aria-label':'Chat with Simrah',hidden:true}),prompt=h('textarea',{rows:3,placeholder:'Tell me what your business needs in Hausa or English'}),history=h('div',{class:'bw-chat-history','aria-live':'polite'});
 const launch=h('button',{type:'button',class:'bw-companion','aria-label':'Open Simrah business chat','aria-expanded':'false'},h('img',{src:portrait,alt:'Simrah',width:48,height:48}));
 const toggle=()=>{panel.hidden=!panel.hidden;launch.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)prompt.focus();};launch.onclick=toggle;
 const ask=async()=>{const question=prompt.value.trim();if(!question)return;history.append(h('p',{class:'bw-chat-user'},question));prompt.value='';
  const match=/^(?:create\s+(?:an?\s+)?)?(invoice|receipt|quote)\b/i.test(question);
  if(match){try{await api.put('command:document',{id:crypto.randomUUID(),...parseCommand(question),date:new Date().toISOString().slice(0,10)});location.assign('/business/sales');}catch(e){notify(e.message,true);}return;}
  if(!navigator.onLine){history.append(h('p',null,'I can prepare invoice and receipt drafts offline. For other requests, reconnect and try again.'));return;}
  if(!has('ai_tools')){history.append(h('p',null,'Business AI is unavailable on this plan. Document drafts remain available.'));return;}
  try{send.disabled=true;const reply=await api.request('/business/ai/creative',{method:'POST',body:{purpose:'companion',prompt:question}});history.append(h('p',null,reply.text||reply.output||'No response yet.'));history.lastElementChild.scrollIntoView({block:'nearest'});}catch(e){notify(e.message,true);}finally{send.disabled=false;}
 };
 const send=h('button',{type:'button',class:'bw-button',onclick:ask},'Send');
 panel.append(h('header',null,h('img',{src:portrait,alt:'',width:42,height:42}),h('strong',null,'Simrah · business companion'),h('button',{type:'button',class:'bw-chat-close',onclick:toggle,'aria-label':'Close chat'},'×')),history,prompt,voicePrompt(prompt,{notify}),send);
 root.append(panel,launch);return()=>{panel.remove();launch.remove();};
}
