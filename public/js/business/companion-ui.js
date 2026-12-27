import {h} from '../ui.js';
import {listen} from '../listen.js';
import {langPick} from '../langPick.js';
import {HEARD_BY_PHONE,talkLang} from '../talkLangs.js';
const LANG='simrah-dictate-lang';
export const portrait='/brand/companion-portrait.jpg';
export function voicePrompt(control,{label='Tell Simrah',notify=()=>{}}={}){
 // v3.4 any of her languages: English on the phone, Hausa, Yoruba, Igbo and the rest written down on the server
 let lang='en',session=null;try{lang=talkLang(localStorage.getItem(LANG));}catch{/* private window */}
 const language=langPick({value:lang,long:true,label:'Dictation language',onChange:v=>{lang=v;session?.stop();try{localStorage.setItem(LANG,v);}catch{/* private window */}}});
 const button=h('button',{type:'button',class:'bw-button secondary','aria-pressed':'false'},'🎙 Dictate');
 const rest=()=>{session=null;button.textContent='🎙 Dictate';button.setAttribute('aria-pressed','false');};
 button.onclick=async()=>{
  if(session)return session.stop();const before=control.value?control.value.trimEnd()+' ':'';
  session=await listen({lang,alive:()=>button.isConnected,onText:(fin,interim)=>{const heard=lang==='en'||HEARD_BY_PHONE.includes(lang)?[fin,interim].filter(Boolean).join(' '):fin;if(heard)control.value=before+heard;},onStop:()=>{rest();control.dispatchEvent(new Event('input',{bubbles:true}));}});
  if(session){button.textContent='Stop';button.setAttribute('aria-pressed','true');}
 };
 return h('div',{class:'bw-voice'},h('img',{src:portrait,alt:'Simrah',width:42,height:42}),h('div',null,h('strong',null,label),h('div',{class:'bw-voice-actions'},language,button)));
}
export function floatingCompanion({root,brand,api,notify,has,parseCommand}){
 const panel=h('section',{class:'bw-chat',role:'dialog','aria-label':'Chat with Simrah',hidden:true}),prompt=h('textarea',{rows:3,placeholder:'Tell me what your business needs, in your own language'}),history=h('div',{class:'bw-chat-history','aria-live':'polite'});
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
