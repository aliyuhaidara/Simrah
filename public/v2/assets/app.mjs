import {api,el,action,message,loadSession} from "./api.mjs";
import {updateNav} from "./shell.mjs";
import {parseInvoice} from "/v2/shared/invoice-parser.mjs";
import {parseNaira,formatKobo} from "/v2/shared/money.mjs";
import {scheduleDay} from "/v2/shared/planner.mjs";
import {enqueue,flushOutbox,installSyncTriggers,reviewEntry} from "./outbox.mjs";
import {entries,getSetting,setSetting,purgeOwner} from "./idb.mjs";
const root=document.querySelector("#v2-main");
let viewer,dispose=()=>{};
function input(label,type="text",value=""){
  const control=el("input",{type,required:true});control.value=value;
  return {control,label:el("label",{},label,control)};
}
function card(title,...children){return el("section",{class:"v2-card"},el("h2",{},title),...children);}
async function showQueue(container){
  const rows=await entries(viewer.user.id);container.replaceChildren(el("h3",{},`${rows.length} entries awaiting sync or review`));
  for(const row of rows){const item=el("div",{class:"v2-card"},el("p",{},`${row.type} · ${row.state} · ${row.lastError||"Saved on this device"}`));
    item.append(action(el("button",{type:"button"},"Review entry"),async()=>{
      const pre=el("pre",{},JSON.stringify(row.payload,null,2));item.append(pre);
      if(row.state==="conflict"||row.state==="blocked"){
        const edit=el("textarea",{"aria-label":"Corrected offline entry JSON",rows:6});edit.value=JSON.stringify(row.payload,null,2);
        item.append(edit,action(el("button",{type:"button"},"Save corrected entry"),async()=>{await reviewEntry(viewer.user.id,row.id,{payload:JSON.parse(edit.value)});await showQueue(container);}));
      }
    }));
    item.append(action(el("button",{type:"button"},"Retry unchanged entry"),async()=>{await reviewEntry(viewer.user.id,row.id);await flushOutbox();await showQueue(container);}));
    item.append(action(el("button",{type:"button"},"Discard this local entry"),async()=>{if(confirm("Discard this unsynchronised local entry?")){await reviewEntry(viewer.user.id,row.id,{discard:true});await showQueue(container);}}));
    container.append(item);
  }
}
async function renderWork(){
  root.replaceChildren(el("h1",{},"Simrah Work"));
  const grid=el("div",{class:"v2-grid"});root.append(grid);
  const instruction=input("Invoice instruction","text","Invoice Tunde ₦25,000 for website fix"),draftBox=el("div"),parseButton=el("button",{type:"button"},"Prepare draft");
  const quoteCard=card("Quote → Invoice",instruction.label,parseButton,draftBox);grid.append(quoteCard);
  let pending;
  parseButton.addEventListener("click",()=>{
    const draft=parseInvoice(instruction.control.value);
    if(!draft.ok){message(draft.error);return;}
    draftBox.replaceChildren(el("p",{},`${draft.customer} · ${draft.lines[0].description} · ${formatKobo(draft.totalKobo)}`));
    const signature=JSON.stringify(draft);
    if(pending?.signature!==signature)pending={signature,quoteOp:crypto.randomUUID(),invoiceOp:crypto.randomUUID()};
    draftBox.append(action(el("button",{type:"button"},"Confirm and issue invoice"),async()=>{
      const quote=await api("/work/quotes",{method:"POST",body:{customer:draft.customer,lines:draft.lines},operationId:pending.quoteOp});
      const invoice=await api(`/work/quotes/${quote.id}/invoice`,{method:"POST",body:{},operationId:pending.invoiceOp});
      message(`Invoice ${invoice.id} issued for ${formatKobo(invoice.total_kobo)}.`);await loadInvoices();
    }));
  });
  const amount=input("Cash amount in Naira","text"),note=input("Description"),direction=el("select",{"aria-label":"Cash direction"},el("option",{value:"in"},"Money received"),el("option",{value:"out"},"Money spent")),queue=el("div");
  const cash=card("Cashbook",amount.label,el("label",{},"Direction",direction),note.label);
  cash.append(action(el("button",{type:"button"},"Save cash entry"),async()=>{
    const amountKobo=parseNaira(amount.control.value);if(!amountKobo||!note.control.value.trim())throw new Error("Enter a positive amount and a description.");
    await enqueue(viewer.user.id,"cash",{amountKobo,direction:direction.value,note:note.control.value.trim()});
    amount.control.value="";note.control.value="";message("Entry saved on this device.");await flushOutbox().catch(()=>{});await showQueue(queue);
  }),action(el("button",{type:"button"},"Sync pending entries"),async()=>{message(JSON.stringify(await flushOutbox()));await showQueue(queue);}),queue);grid.append(cash);await showQueue(queue);
  const invoices=card("Your invoices"),list=el("div");invoices.append(list);grid.append(invoices);
  async function loadInvoices(){
    try{const data=await api("/work/invoices");list.replaceChildren();for(const invoice of data.invoices){const row=el("div",{class:"v2-card"},el("strong",{},invoice.customer),el("p",{},`${formatKobo(invoice.total_kobo)} · ${invoice.status} · ${invoice.id}`));
      if(invoice.remainingKobo)row.append(action(el("button",{type:"button"},"Record full remaining payment"),async()=>{const reason=prompt("Payment reference / evidence:");if(!reason)return;await api(`/work/invoices/${invoice.id}/payments`,{method:"POST",body:{amountKobo:invoice.remainingKobo,reason}});await loadInvoices();}));
      list.append(row);
    }}catch{list.textContent="Connect to view server invoice records. Unsynchronised cash entries remain visible above.";}
  }
  await loadInvoices();
  function displayResult(target,result){
    target.replaceChildren();
    function append(parent,value,label){
      if(label)parent.append(el("h3",{},label.replace(/([a-z])([A-Z])/g,"$1 $2").replaceAll("_"," ")));
      if(Array.isArray(value)){const list=el("ul");for(const item of value){const row=el("li");append(row,item);list.append(row);}parent.append(list);}
      else if(value&&typeof value==="object")for(const[k,v]of Object.entries(value)){if(!["id","courseId","kind","options"].includes(k))append(parent,v,k);else if(k==="options"&&Array.isArray(v))append(parent,v,"Options");}
      else if(value!==undefined&&value!==null)parent.append(el("p",{},String(value)));
    }
    append(target,result);
  }
  async function useTool(tool,body,output){
    try{displayResult(output,await api(`/tools/${tool}`,{method:"POST",body}));message("Your result is ready.");}
    catch(error){
      if(error.status!==402)throw error;output.replaceChildren(el("p",{},"Choose a pass or membership to continue."));
      if(!error.data.checkout.products.length)output.append(el("p",{},"Purchases are not active yet. Please contact Simrah support."));
      for(const product of error.data.checkout.products)output.append(action(el("button",{type:"button"},`${product.name} · ${formatKobo(product.amountKobo)}`),async()=>{const result=await api("/checkout",{method:"POST",body:{productId:product.id,expectedVersion:product.version}});if(result.url)location.assign(result.url);else message(`Order status: ${result.status}`);}));
    }
  }
  const cv=card("Review your CV"),cvText=el("textarea",{rows:6,"aria-label":"CV text",placeholder:"Paste your CV here"}),role=input("Target role"),upload=el("input",{type:"file",accept:".pdf,.docx,.txt","aria-label":"Upload CV"}),cvResult=el("div");
  upload.addEventListener("change",async()=>{
    const file=upload.files?.[0];if(!file)return;
    if(file.size>5*1024*1024){message("Choose a CV file under 5 MB.");return;}
    upload.disabled=true;
    try{const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});
      const response=await fetch("/api/career/cv-file",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:file.name,data:base64})}),result=await response.json();if(!response.ok)throw new Error(result.error||"CV could not be read.");cvText.value=result.text;message("CV text loaded. Review it before continuing.");
    }catch(error){message(error.message);}finally{upload.disabled=false;}
  });
  cv.append(el("label",{},"Upload a PDF, Word or text CV",upload),el("label",{},"CV text",cvText),role.label,action(el("button",{type:"button"},"Review CV"),()=>useTool("cv_review",{text:cvText.value,role:role.control.value},cvResult)),action(el("button",{type:"button"},"Review my saved CV"),()=>useTool("cv_review",{documentId:"saved-cv",role:role.control.value},cvResult)),cvResult);grid.append(cv);
  const exam=card("7-day exam sprint"),course=el("select",{"aria-label":"Choose your course"}),examResult=el("div");
  try{const data=await api("/work/courses");for(const p of data.courses)course.append(el("option",{value:p.id},p.title));}catch{}
  exam.append(el("label",{},"Choose a ready course",course),action(el("button",{type:"button"},"Prepare exam sprint"),async()=>{if(!course.value)throw new Error("Build or add a course first in Learn.");await useTool("exam_sprint",{courseId:course.value},examResult);}),examResult);grid.append(exam);
  const business=card("Business proposal kit"),name=input("Business name"),offer=input("What you offer"),customer=input("Your customers"),goal=input("What you want to achieve"),businessResult=el("div");
  business.append(name.label,offer.label,customer.label,goal.label,action(el("button",{type:"button"},"Prepare business kit"),()=>useTool("business_kit",{businessName:name.control.value,offer:offer.control.value,customer:customer.control.value,goal:goal.control.value},businessResult)),businessResult,el("a",{class:"v2-touch",href:"/v2/projects"},"Open Project & Grant Studio"));grid.append(business);
}
function renderDraft(target,result){
  target.replaceChildren();
  const labels={conceptNote:"Concept note",problemStatement:"Problem statement",goal:"Project goal",objectives:"Objectives",beneficiariesAndSelection:"Beneficiaries and selection",activitiesAndTimeline:"Activities and timeline",resultsFramework:"Results framework",monitoringAndEvaluation:"Monitoring and evaluation",sustainability:"Sustainability",riskRegister:"Risk register",budgetNarrative:"Budget narrative",applicationChecklist:"Application checklist",assumptionsToVerify:"Assumptions to verify",funderFit:"Funder fit"};
  for(const[key,value]of Object.entries(result)){if(key==="draftId"||key==="title"||key==="notice")continue;const section=el("section",{class:"v2-card"},el("h2",{},labels[key]||key));
    if(Array.isArray(value)){const list=el("ul");for(const item of value){const row=el("li");if(item&&typeof item==="object")for(const[k,v]of Object.entries(item))row.append(el("p",{},`${k.replace(/([a-z])([A-Z])/g,"$1 $2")}: ${Array.isArray(v)?v.join(", "):String(v??"")}`));else row.textContent=String(item);list.append(row);}section.append(list);}
    else section.append(el("p",{},String(value||"")));target.append(section);
  }
  if(result.notice)target.prepend(el("p",{role:"note"},result.notice));
}
async function renderProjectStudio(){
  root.replaceChildren(el("h1",{},"Project & Grant Application Studio"),el("p",{},"Shape a project, draft an application, and keep your working drafts together. Simrah flags missing evidence and assumptions for your review."));
  const form=card("Project brief"),fields={};
  const textField=(label,name,{area=false,required=false,rows=4,placeholder=""}={})=>{const control=area?el("textarea",{rows,placeholder}):el("input",{type:"text",placeholder});control.required=required;fields[name]=control;form.append(el("label",{},label,control));return control;};
  textField("Project title","projectName",{required:true});textField("Applicant organisation","organization",{required:true});textField("Target funder","funder",{placeholder:"Optional; check the funder's current call yourself"});
  textField("Country","country",{placeholder:"Nigeria"});textField("State / location","state");textField("Sector","sector",{placeholder:"Education, health, livelihoods…"});
  textField("Problem and evidence you have","problem",{area:true,required:true,rows:6,placeholder:"Describe the problem. Include only evidence you can verify."});
  textField("Target group and selection method","targetGroup",{area:true,required:true});textField("Planned activities","activities",{area:true,required:true,rows:5});
  textField("Evidence, partners or existing capacity","evidence",{area:true});textField("Sustainability after funding","sustainability",{area:true});
  textField("Funder call rules / application questions","funderGuidance",{area:true,placeholder:"Paste relevant questions or eligibility requirements; remove sensitive personal information."});
  const duration=el("input",{type:"number",min:"1",max:"60",value:"12"});fields.durationMonths=duration;form.append(el("label",{},"Duration in months",duration));
  const amount=el("input",{type:"text",inputmode:"decimal",placeholder:"Optional, in Naira"});fields.requestedAmount=amount;form.append(el("label",{},"Requested amount (₦, optional)",amount));
  const output=el("div"),saved=el("div"),generate=action(el("button",{type:"button"},"Draft project and grant application"),async()=>{
    const amountKobo=amount.value.trim()?parseNaira(amount.value):undefined;
    const payload={projectName:fields.projectName.value,organization:fields.organization.value,funder:fields.funder.value,country:fields.country.value,state:fields.state.value,sector:fields.sector.value,problem:fields.problem.value,targetGroup:fields.targetGroup.value,activities:fields.activities.value,evidence:fields.evidence.value,sustainability:fields.sustainability.value,funderGuidance:fields.funderGuidance.value,durationMonths:Number(duration.value),...(amountKobo===undefined?{}:{requestedAmountKobo:amountKobo})};
    const result=await api("/tools/grant_studio",{method:"POST",body:payload});renderDraft(output,result);await loadDrafts();message("Draft created and saved to your Simrah account.");
  });
  form.append(generate,el("p",{},"The studio creates a draft only. It does not submit applications, verify current calls or eligibility, or invent budget line-item costs."));
  const savedCard=card("Saved project drafts",saved),workspace=el("div",{class:"v2-grid"},form,savedCard,output);root.append(workspace);
  async function loadDrafts(){
    try{const {drafts}=await api("/projects/drafts");saved.replaceChildren();if(!drafts.length){saved.append(el("p",{},"Your generated drafts will appear here."));return;}
      for(const draft of drafts){const item=el("div",{class:"v2-card"},el("h3",{},draft.title),el("p",{},`Updated ${new Date(draft.updated_at).toLocaleString()}`));
        item.append(action(el("button",{type:"button"},"Open draft"),async()=>renderDraft(output,{draftId:draft.id,title:draft.title,...draft.result,notice:"Saved draft. Verify every fact and the funder's latest requirements."})),action(el("button",{type:"button"},"Print / save as PDF"),()=>{renderDraft(output,{draftId:draft.id,title:draft.title,...draft.result,notice:"Saved draft. Verify every fact and the funder's latest requirements."});setTimeout(()=>window.print(),100);}),action(el("button",{type:"button"},"Delete draft"),async()=>{if(confirm("Delete this saved project draft?")){await api(`/projects/drafts/${draft.id}`,{method:"DELETE"});await loadDrafts();}}));saved.append(item);
      }
    }catch(error){saved.replaceChildren(el("p",{},error.message));}
  }
  await loadDrafts();
}
async function renderPlanner(){
  root.replaceChildren(el("h1",{},"Prayer-aware planner"),el("p",{},"Use the five local calculated times from My Deen. Planning does not change your prayer settings."));
  const local=new Date(),date=input("Local date","date",`${local.getFullYear()}-${String(local.getMonth()+1).padStart(2,"0")}-${String(local.getDate()).padStart(2,"0")}`),zone=input("Time zone","text",Intl.DateTimeFormat().resolvedOptions().timeZone),form=card("Daily routines",date.label,zone.label);
  const prayers={};for(const name of["fajr","dhuhr","asr","maghrib","isha"]){const field=input(`${name} time`,"time");prayers[name]=field.control;form.append(field.label);}
  const name=input("Routine name","text","Study"),duration=input("Duration in minutes","number","30"),earliest=input("Earliest start","time","08:00"),latest=input("Finish by","time","18:00"),output=el("pre");form.append(name.label,duration.label,earliest.label,latest.label);
  const loadPrayers=async()=>{const p=await api(`/planner/prayers?date=${encodeURIComponent(date.control.value)}`);zone.control.value=p.timeZone;for(const[k,v]of Object.entries(p.prayerTimes))prayers[k].value=`${String(Math.floor(v/60)).padStart(2,"0")}:${String(v%60).padStart(2,"0")}`;message(`Prayer times loaded from your My Deen settings (${p.place}).`);};
  form.append(action(el("button",{type:"button"},"Use my Deen prayer settings"),loadPrayers),action(el("button",{type:"button"},"Plan without collisions"),async()=>{output.textContent=JSON.stringify(scheduleDay({date:date.control.value,timeZone:zone.control.value,prayerTimes:Object.fromEntries(Object.entries(prayers).map(([k,v])=>[k,v.value])),routines:[{id:name.control.value,duration:Number(duration.control.value),earliest:earliest.control.value,latest:latest.control.value}]}),null,2);}),output);root.append(form);
  if(!viewer.offline)await loadPrayers().catch(error=>message(error.message));
}
async function boot(){
  updateNav(document.querySelector("#v2-nav"));
  try{viewer=await loadSession();await setSetting("lastOwner",{id:viewer.user.id,name:viewer.user.name});}
  catch(error){
    const old=!navigator.onLine&&await getSetting("lastOwner");
    if(old)viewer={user:old,capabilities:[],offline:true};
    else{root.replaceChildren(el("h1",{},"Sign in to Simrah"),el("p",{},error.message),el("a",{href:"/login",class:"v2-touch"},"Open existing sign-in"));return;}
  }
  installSyncTriggers({onResult:result=>{if(result.synced)message(`${result.synced} entries synchronised.`);}});
  if("serviceWorker"in navigator)navigator.serviceWorker.register("/v2/sw.js",{scope:"/v2/",type:"module",updateViaCache:"none"}).catch(()=>message("Offline shell unavailable; online tools remain usable."));
  if(location.pathname.startsWith("/v2/admin")){location.replace("/admin");return;}
  if(location.pathname.startsWith("/v2/deen"))await renderPlanner();
  else if(location.pathname.startsWith("/v2/projects"))await renderProjectStudio();
  else if(location.pathname.startsWith("/v2/work"))await renderWork();
  else root.replaceChildren(el("h1",{},`Hello, ${viewer.user.name||"learner"}`),el("p",{},"Your v2 companion layer"),el("div",{class:"v2-grid"},card("Work",el("p",{},"Quotes, invoices and a connected cashbook."),el("a",{class:"v2-touch",href:"/v2/work"},"Open Simrah Work")),card("Project & Grant Studio",el("p",{},"Build structured project and grant application drafts with a saved workspace."),el("a",{class:"v2-touch",href:"/v2/projects"},"Open the studio")),card("Plan your day",el("p",{},"Fit routines around prayer and existing commitments."),el("a",{class:"v2-touch",href:"/v2/deen"},"Open planner")),card("Learn",el("p",{},"Continue using your existing School Hub and courses."),el("a",{class:"v2-touch",href:"/library"},"Open learning"))));
  const reference=new URL(location.href).searchParams.get("payment");if(reference){try{message(JSON.stringify(await api(`/orders/${encodeURIComponent(reference)}/verify`,{method:"POST",body:{}})));}catch(error){message(error.message);}}
  root.append(action(el("button",{type:"button"},"Clear this account’s local pending entries"),async()=>{if(confirm("This removes unsynchronised v2 entries from this device. Continue?")){await purgeOwner(viewer.user.id);await setSetting("lastOwner",null);message("Local v2 entries cleared. Use the normal Simrah menu to sign out.");}}));
}
addEventListener("pagehide",()=>dispose(),{once:true});
boot().catch(error=>message(error.message));
