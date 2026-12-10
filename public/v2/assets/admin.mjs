import {api,el,action,message,loadSession} from "./api.mjs";
import {telemetryPanel} from "./telemetry.mjs";
const TOOLS=["cv_review","exam_sprint","business_kit","grant_studio"];
function field(label,name,{type="text",value="",options,required=true}={}){
  const input=options?el("select",{name},...options.map(x=>el("option",{value:x},x))):el("input",{name,type,required,step:type==="number"?"1":undefined,min:type==="number"?"0":undefined,autocomplete:type==="password"?"current-password":"off"});
  input.value=String(value!==""?value:options?options[0]:"");return {input,label:el("label",{},label,input)};
}
function form(title,definitions,submit,help=""){
  const section=el("section",{class:"v2-card"},el("h2",{},title));if(help)section.append(el("p",{},help));
  const form=el("form"),fields={};
  for(const d of definitions){const f=field(d.label,d.name,d);fields[d.name]=f.input;form.append(f.label);}
  const output=el("pre",{"aria-live":"polite"}),button=el("button",{type:"submit"},"Confirm operation");
  form.append(button);form.addEventListener("submit",async event=>{event.preventDefault();button.disabled=true;try{
    const body=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.type==="number"?Number(input.value):input.value]));
    const result=await submit(body);output.textContent=JSON.stringify(result,null,2);message("Operation completed.");
  }catch(error){message(error.message);}finally{button.disabled=false;for(const input of Object.values(fields))if(input.type==="password")input.value="";}});
  section.append(form,output);return section;
}
const owner={name:"userId",label:"Target user ID"},reason={name:"reason",label:"Reason / supporting reference"},tool={name:"feature",label:"Tool",options:TOOLS};
export async function renderAdmin(root,session,{includeDebug=true}={}){
  let debug;
  const dispose=()=>debug?.dispose();
  root.replaceChildren(el("h2",{},"Business and premium controls"),el("p",{},"Manage business subscriptions, premium offers, Outcome Passes and ledger corrections from the existing Administration tools."));
  if(!session.capabilities.some(x=>["admin","developer"].includes(x))){root.append(el("p",{},"This account has no control-layer permission."));return dispose;}
  root.append(form("Confirm account",[{name:"password",label:"Current account password",type:"password"}],async body=>{
    const result=await api("/admin/step-up",{method:"POST",body});
    const fresh=await loadSession();dispose();await renderAdmin(root,fresh);return result;
  }));
  const grid=el("div",{class:"v2-grid"});root.append(grid);
  if(session.capabilities.includes("admin")){
    const {products}=await api("/admin/products");
    const productsBox=el("section",{class:"v2-card"},el("h2",{},"Product & price governor"),el("p",{},"These prices apply to new v2 checkouts. Existing purchases retain their captured price and entitlement."));
    const selection=field("Choose product","product",{options:["new-product",...products.map(x=>x.id)]}),editor=el("div");productsBox.append(selection.label,editor);
    function drawProduct(){
      const product=products.find(x=>x.id===selection.input.value);
      editor.replaceChildren(form("Edit v2 offer",[
        {name:"id",label:"Product ID",value:product?.id||""},{name:"name",label:"Name",value:product?.name||""},
        {name:"kind",label:"Type",options:["outcome","subscription"],value:product?.kind||"outcome"},
        {name:"priceKobo",label:"Price in integer kobo",type:"number",value:product?.price_kobo||50000},
        {name:"durationDays",label:"Validity in days",type:"number",value:product?.duration_days||30},
        {name:"features",label:"Features (comma-separated supported tool IDs)",value:product?.features.join(",")||"cv_review"},
        {name:"active",label:"Availability",options:["inactive","active"],value:product?.active?"active":"inactive"},reason
      ],async body=>{const id=body.id;delete body.id;const result=await api(`/admin/products/${encodeURIComponent(id)}`,{method:"POST",body:{...body,features:body.features.split(",").map(x=>x.trim()),active:body.active==="active",expectedVersion:product?.version||0}});dispose();await renderAdmin(root,await loadSession());return result;}));
    }
    selection.input.addEventListener("change",drawProduct);if(products[0])selection.input.value=products[0].id;drawProduct();grid.append(productsBox);
    grid.append(form("Mark invoice paid",[owner,{name:"invoiceId",label:"v2 invoice ID"},reason],body=>api(`/admin/invoices/${encodeURIComponent(body.invoiceId)}/paid`,{method:"POST",body}),"Posts the remaining balance as a manual payment entry. It does not fabricate a Paystack transaction."));
    grid.append(form("Add cashbook adjustment",[owner,{name:"amountKobo",label:"Amount in integer kobo",type:"number"},{name:"direction",label:"Direction",options:["in","out"]},reason],body=>api("/admin/cashbook",{method:"POST",body}),"Opening balances and corrections are new entries; prior records remain intact."));
    grid.append(form("Grant one Outcome Pass",[owner,tool,{name:"days",label:"Valid for days",type:"number",value:30},reason],body=>api("/admin/passes",{method:"POST",body})));
    grid.append(form("Revoke a grant",[{name:"id",label:"Grant ID"},reason],body=>api(`/admin/grants/${encodeURIComponent(body.id)}/revoke`,{method:"POST",body})));
  }
  if(session.capabilities.includes("admin")&&session.capabilities.includes("developer")){
    grid.append(form("Create scoped QA bypass",[owner,tool,reason],body=>api("/admin/bypass",{method:"POST",body}),"Test environments only. Token appears once, belongs to one user/tool, and expires after ten minutes."));
    grid.append(form("Revoke QA bypass",[{name:"id",label:"Bypass ID"},reason],body=>api(`/admin/bypass/${encodeURIComponent(body.id)}/revoke`,{method:"POST",body})));
  }
  if(includeDebug&&session.capabilities.includes("developer")&&session.stepUp){
    debug=telemetryPanel();root.append(debug.element);
    grid.append(form("Retry blocked payment verification",[{name:"reference",label:"v2 payment reference"},reason],body=>api(`/admin/debug/webhooks/${encodeURIComponent(body.reference)}/retry`,{method:"POST",body})));
  }
  return dispose;
}
