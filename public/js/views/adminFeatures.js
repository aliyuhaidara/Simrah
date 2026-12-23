import { api } from "../api.js";
import { superAdmin } from "../navroles.js";
import { h, icon, toast } from "../ui.js";
import { appCatalogue } from "./apps.js";

export async function adminFeatures({ main, setTitle }) {
  setTitle("Simrah features & services", "/admin"); main.className="main wide admin-features";
  if(!document.querySelector("#admin-features-style"))document.head.append(h("link",{id:"admin-features-style",rel:"stylesheet",href:"/css/admin-features.css?v=2.3.3"}));
  if(!superAdmin()){main.replaceChildren(h("div",{class:"empty"},h("h2",null,"Super admin access required"),h("p",{class:"muted"},"Switch back to your administrator account to manage Simrah features.")));return;}
  let data;try{data=await api.get("/api/admin/control");}catch(e){main.replaceChildren(h("div",{class:"empty"},h("h2",null,"Couldn’t load feature controls"),h("p",{class:"muted"},e.message)));return;}
  const groups=[{title:"Study & learning",keys:["school","uniCourses","tutor","photos","recordings","pastQuestions","watch","summary","certificates","threeDLab","classCount","logbook","recorder","fieldwork"]},{title:"Career & professional tools",keys:["career","proCentre","promotion","growth","coding","images","payslip"]},{title:"People & money",keys:["gist","wallet","chat","handshake","ajo"]},{title:"Safety & home",keys:["safe","scamShield","powerPlan"]},{title:"Community & engagement",keys:["nudges","invites","challenges","share"]},{title:"Faith & library services",keys:["myDeen","myFaith","islamicBooks"]}];
  const save=async(key,value,input)=>{input.disabled=true;try{data=await api.put("/api/admin/control",{features:{[key]:value}});toast(`${data.featureList.find(x=>x.id===key)?.label||key} ${value?"enabled":"disabled"}`);draw();}catch(e){input.checked=!value;input.disabled=false;toast(e.message);}};
  function draw(){const assigned=new Set(groups.flatMap(g=>g.keys));const extras=data.featureList.filter(f=>!assigned.has(f.id));main.replaceChildren(h("header",{class:"admfeat-head"},h("p",{class:"eyebrow"},"Super admin · Administration"),h("h2",null,"Simrah features, modules & services"),h("p",{class:"muted"},"Manage which learner-facing features are available across the app. Changes apply immediately; administrators retain access for support.")),...groups.map(g=>{const entries=g.keys.map(key=>data.featureList.find(f=>f.id===key)).filter(Boolean);return h("section",{class:"card admfeat-group"},h("h3",null,g.title),...entries.map(renderSwitch));}),extras.length?h("section",{class:"card admfeat-group"},h("h3",null,"Other features"),...extras.map(renderSwitch)):null,h("section",{class:"card admfeat-group"},h("h3",null,"Platform services"),h("p",{class:"muted"},"AI availability, maintenance, sign-ups, payments and connected providers use their dedicated controls."),h("a",{class:"btn ghost",href:"/admin/control","data-link":""},icon("settings"),"Open command centre"),h("a",{class:"btn ghost",href:"/admin/settings","data-link":""},icon("sliders"),"Open app settings")));}
  // v2.22 Business & Research access: which Simrah features their "All Simrah features" drawer offers.
  function envSection(){
    const cat=data.envCatalogue,apps=cat?.apps||[];if(!apps.length)return null;
    let env=sessionStorage.getItem("admfeat-env")||"business";
    const body=h("div",{class:"admfeat-env-body"});
    const tabs=h("div",{class:"admfeat-env-tabs",role:"tablist"},...Object.entries(cat.environments).map(([id,label])=>h("button",{type:"button",role:"tab",class:"chip"+(id===env?" on":""),"aria-selected":String(id===env),onclick:(e)=>{env=id;sessionStorage.setItem("admfeat-env",id);for(const b of tabs.children){b.classList.toggle("on",b===e.currentTarget);b.setAttribute("aria-selected",String(b===e.currentTarget));}paint();}},label)));
    const setAll=async(on)=>{const patch={[env]:Object.fromEntries(apps.map(a=>[a.id,on]))};try{data=await api.put("/api/admin/control",{envApps:patch});toast(on?"Every feature is now available here.":"Every feature is now hidden here.");paint();}catch(e){toast(e.message);}};
    function paint(){const now=data.envApps?.[env]||{};body.replaceChildren(h("div",{class:"row wrap",style:{gap:"8px",margin:"4px 0 12px"}},h("button",{type:"button",class:"btn ghost small",onclick:()=>setAll(true)},icon("check"),"Allow all"),h("button",{type:"button",class:"btn ghost small",onclick:()=>setAll(false)},icon("close"),"Hide all")),...cat.groups.map(([gid,gl,gs])=>{const list=apps.filter(a=>a.group===gid);return list.length?h("div",{class:"admfeat-env-group"},h("h4",null,gl,h("small",{class:"muted"}," · ",gs)),...list.map(a=>{const input=h("input",{type:"checkbox",role:"switch",checked:now[a.id]!==false,"aria-label":`${a.label} for ${cat.environments[env]}`});input.onchange=async()=>{input.disabled=true;try{data=await api.put("/api/admin/control",{envApps:{[env]:{[a.id]:input.checked}}});toast(`${a.label} ${input.checked?"available":"hidden"} in the ${cat.environments[env]}`);}catch(e){input.checked=!input.checked;toast(e.message);}input.disabled=false;};return h("label",{class:"admfeat-row"},h("span",null,h("b",null,a.label),h("small",{class:"muted"},a.sub)),input);})):null;}));}
    paint();
    return h("section",{class:"card admfeat-group admfeat-env"},h("h3",null,icon("apps")," Business & Research access"),h("p",{class:"muted"},"Business owners and academic researchers have their own environments. Choose which Simrah features appear in their “All Simrah features” drawer and which addresses they may open. A feature switched off for everyone above stays off here too."),tabs,body);
  }
  // v2.88 How the Apps screen looks to everyone: hide an app from it, or feature it in a row at the top.
  function screenSection(){
    const cat=appCatalogue(),cur=data.appsScreen||{hidden:[],featured:[]};
    const put=async(patch)=>{try{data=await api.put("/api/admin/control",{appsScreen:patch});toast("Saved");draw();}catch(e){toast(e.message);}};
    const rows=[];let last="";
    for(const a of cat){
      if(a.only==="admin")continue;
      if(a.section!==last){rows.push(h("h4",{style:{margin:"12px 0 4px"}},a.section));last=a.section;}
      const shown=!cur.hidden.includes(a.id),star=cur.featured.includes(a.id);
      const sw=h("input",{type:"checkbox",role:"switch",checked:shown,"aria-label":`Show ${a.label} on the Apps screen`});
      sw.onchange=()=>put({hidden:sw.checked?cur.hidden.filter(x=>x!==a.id):[...cur.hidden,a.id]});
      const st=h("button",{type:"button",class:"btn small "+(star?"":"ghost"),"aria-pressed":String(star),title:star?"Remove from Featured":"Feature at the top",onclick:()=>{if(!star&&cur.featured.length>=8)return toast("Up to 8 featured apps.");put({featured:star?cur.featured.filter(x=>x!==a.id):[...cur.featured,a.id]});}},icon("star"),star?"Featured":"Feature");
      rows.push(h("div",{class:"admfeat-row",style:{alignItems:"center",gap:"10px"}},h("span",{class:"grow"},h("b",null,a.label),a.only?h("small",{class:"muted"}," · only "+({student:"students",secondary:"secondary school",uni:"university",business:"Business members",research:"Research members"}[a.only]||a.only)):null),st,sw));
    }
    return h("section",{class:"card admfeat-group"},h("h3",null,icon("apps")," Apps screen"),h("p",{class:"muted"},"Choose what shows on everyone's Apps screen and what is featured at the top (up to 8). Switching an app off here only takes it off the screen; it still opens from links and search. To decide who can use an app at all (by learner type, plan or person), use the switches and Who sees what below. Administrators always see every app."),...rows);
  }
  const _draw=draw;draw=function(){_draw();const e=envSection();if(e)main.insertBefore(e,main.children[1]||null);const s=screenSection();main.insertBefore(s,main.children[1]||null);};
  function renderSwitch(f){const input=h("input",{type:"checkbox",role:"switch",checked:data.features[f.id]!==false,"aria-label":`${f.label} enabled`});input.onchange=()=>save(f.id,input.checked,input);return h("label",{class:"admfeat-row"},h("span",null,h("b",null,f.label),h("small",{class:"muted"},f.note)),input);}
  draw();
}
