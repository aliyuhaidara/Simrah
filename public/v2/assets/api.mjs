export let currentSession=null;
export async function loadSession(){
  let res;
  for(let attempt=0;attempt<3;attempt++){
    try{res=await fetch("/api/v2/bootstrap",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:"{}"});}
    catch{res=null;}
    if(res&&res.ok)break;
    if(res&&res.status<500&&res.status!==429)break;
    await new Promise(r=>setTimeout(r,600*(attempt+1)));
  }
  if(!res)throw new Error("No connection to the server. Check your data and try again.");
  if(!res.ok){currentSession=null;const d=await res.json().catch(()=>({}));throw new Error(res.status===401?"Sign in through your existing Simrah account.":res.status>=500||res.status===429?"The server is busy right now. Wait a minute and try again: you are still signed in.":(d.error||"Could not start. Reload the page and try again."));}
  return currentSession=await res.json();
}
export async function api(path,{method="GET",body,operationId=crypto.randomUUID()}={}){
  if(!currentSession)await loadSession();
  const response=await fetch(`/api/v2${path}`,{method,credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json",...(method!=="GET"?{"X-V2-CSRF":currentSession.csrf,"Idempotency-Key":operationId}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(100000)});
  const data=await response.json();
  if(!response.ok){const error=new Error(data.error||"Request failed.");error.status=response.status;error.data=data;throw error;}
  return data;
}
export function el(tag,attrs={},...children){
  const node=document.createElement(tag);
  for(const [key,value]of Object.entries(attrs)){if(key.startsWith("on")&&typeof value==="function")node.addEventListener(key.slice(2),value);else if(value!==false&&value!=null)node.setAttribute(key,value===true?"":String(value));}
  node.append(...children.filter(x=>x!==null&&x!==undefined));return node;
}
export function message(value){const output=document.querySelector("#v2-status");if(output)output.textContent=value;}
export function action(button,fn){button.addEventListener("click",async()=>{button.disabled=true;try{await fn();}catch(error){message(error.message);}finally{button.disabled=false;}});return button;}
