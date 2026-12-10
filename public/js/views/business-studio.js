import { h } from "../ui.js";

let v2 = null;
async function api(path, { method = "GET", body } = {}) {
  if (!v2) {
    const b = await fetch("/api/v2/bootstrap", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await b.json().catch(() => ({})); if (!b.ok) { v2 = null; throw Error(b.status === 401 ? "Please sign in again." : b.status >= 500 || b.status === 429 ? "The server is busy. Try again in a minute: you are still signed in." : (d.error || "Could not start. Reload and try again.")); }
    v2 = d;
  }
  const response = await fetch(`/api/v2${path}`, { method, credentials: "same-origin", headers: { "Content-Type": "application/json", ...(method !== "GET" ? { "X-V2-CSRF": v2.csrf, "Idempotency-Key": crypto.randomUUID() } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json(); if (!response.ok) throw Error(data.error || "Request failed."); return data;
}
const el = (tag, attrs, ...children) => h(tag, attrs || {}, ...children);
const fileData = (file) => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
const safe = (s) => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const exactKobo = (value, { signed = false, positive = true } = {}) => {
  const s = String(value ?? "").replace(/[₦,$\s]/g, "").replace(/,/g, "");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(s)) throw Error(`Invalid amount “${value}”. Use up to two decimal places.`);
  const neg=s.startsWith("-"), clean=s.replace(/^-/, ""), [naira, fraction = ""] = clean.split("."); let k = BigInt(naira) * 100n + BigInt((fraction + "00").slice(0, 2)); if(neg)k=-k;
  if ((!signed&&k<0n)||(positive&&k<=0n)||k>9000000000000n||k< -9000000000000n) throw Error("Transaction amount is out of range."); return Number(k);
};
const parseDate = (value) => {
  const s = String(value || "").trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;
  if (/^\d+(?:\.0+)?$/.test(s) && Number(s) > 20000 && Number(s) < 100000) { const d=new Date(Date.UTC(1899,11,30)+Number(s)*86400000); return d.toISOString().slice(0,10); }
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (m) { const a=Number(m[1]), b=Number(m[2]); const mm=a>12?b:a, dd=a>12?a:b; if(mm>12||dd>31)throw Error(`Ambiguous or invalid date: ${s}`); return `${m[3]}-${String(mm).padStart(2,"0")}-${String(dd).padStart(2,"0")}`; }
  throw Error(`Unrecognized transaction date: ${s}`);
};
function csvRows(text) {
  const rows=[]; let row=[], field="", quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i]; if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}else if(c==='"')quoted=true;else if(c===","){row.push(field);field="";}else if(c==="\n"){row.push(field.replace(/\r$/,""));rows.push(row);row=[];field="";}else field+=c;}
  if(field||row.length){row.push(field);rows.push(row);} return rows.filter(r=>r.some(c=>String(c).trim()));
}
export async function xlsxRows(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer); let p=0, parts=new Map();
  const decoder=new TextDecoder();
  while(p+30<bytes.length){if(view.getUint32(p,true)!==0x04034b50){p++;continue;}const method=view.getUint16(p+8,true), compressed=view.getUint32(p+18,true), n=view.getUint16(p+26,true), x=view.getUint16(p+28,true), name=decoder.decode(bytes.slice(p+30,p+30+n)), start=p+30+n+x, data=bytes.slice(start,start+compressed);let out=data;
    if(method===8){const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));out=new Uint8Array(await new Response(stream).arrayBuffer());}else if(method!==0)throw Error("This Excel workbook uses an unsupported compression method.");
    parts.set(name,out);p=start+compressed;
  }
  const xml=(name)=>parts.has(name)?decoder.decode(parts.get(name)):"";
  const shared=[...xml("xl/sharedStrings.xml").matchAll(/<si[\s\S]*?<\/si>/g)].map(m=>[...m[0].matchAll(/<t(?: [^>]*)?>([\s\S]*?)<\/t>/g)].map(t=>t[1].replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">")).join(""));
  const sheetName=[...parts.keys()].find(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)); if(!sheetName)throw Error("No worksheet found in this Excel file.");
  const xmlSheet=xml(sheetName), rows=[];
  for(const rowMatch of xmlSheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
    const cells=[];for(const cell of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)){
      const ref=/\br="([A-Z]+)\d+"/.exec(cell[1])?.[1]||"A", index=[...ref].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1, type=/\bt="([^"]+)"/.exec(cell[1])?.[1], v=/<v>([\s\S]*?)<\/v>/.exec(cell[2])?.[1]||"", inline=[...cell[2].matchAll(/<t(?: [^>]*)?>([\s\S]*?)<\/t>/g)].map(t=>t[1]).join("");
      cells[index]=type==="s"?shared[Number(v)]||"":type==="inlineStr"?inline:v;
    } rows.push(cells);
  } return rows;
}
function textFromSimplePdf(buffer) {
  const raw=new TextDecoder("latin1").decode(buffer); const out=[];
  for(const m of raw.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g))out.push(m[1].replace(/\\([()\\])/g,"$1").replace(/\\n/g,"\n"));
  for(const m of raw.matchAll(/\[((?:.|\n)*?)\]\s*TJ/g)){for(const t of m[1].matchAll(/\(((?:\\.|[^\\)])*)\)/g))out.push(t[1].replace(/\\([()\\])/g,"$1"));}
  return out.join(" ");
}
function detectRows(rows) {
  if(rows.length<2)throw Error("The statement has no transaction rows.");
  const head=rows[0].map(x=>String(x||"").toLowerCase().trim());
  const find=(tests)=>head.findIndex(x=>tests.some(t=>x.includes(t)));
  const di=find(["date","trans date","posting"]), desc=find(["description","narration","details","particulars","remark"]), debit=find(["debit","withdrawal","money out"]), credit=find(["credit","deposit","money in"]), amount=find(["amount","value"]), balance=find(["balance","running balance"]);
  if(di<0||desc<0||amount<0&&debit<0&&credit<0)throw Error("Could not identify date, description and amount columns. Use a spreadsheet with clear column headings, or enter the transactions manually below.");
  const parsed=[];
  for(const r of rows.slice(1)){
    const rawDate=r[di]; if(!rawDate)continue;
    try{const date=parseDate(rawDate), description=String(r[desc]||"Statement transaction").trim().slice(0,300);let direction, val;
      if(debit>=0||credit>=0){const d=String(r[debit]||"").trim(),c=String(r[credit]||"").trim();if(d&&Number(d.replace(/,/g,""))!==0){direction="out";val=d;}else if(c&&Number(c.replace(/,/g,""))!==0){direction="in";val=c;}else continue;}
      else{val=String(r[amount]||"");direction=/\b(debit|withdraw|payment|purchase|transfer out)\b/i.test(description)||val.trim().startsWith("-")?"out":"in";val=val.trim().replace(/^-/,"");}
      parsed.push({date,description,direction,amountKobo:exactKobo(val),balanceKobo:balance>=0&&String(r[balance]||"").trim()?exactKobo(String(r[balance]),{signed:true,positive:false}):null});
    }catch(e){throw Error(`Statement row ${parsed.length+2}: ${e.message}`);}
  }
  if(!parsed.length)throw Error("No valid transaction rows were found."); return parsed;
}
const download=(blob,name)=>{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);};

export function businessStudio({ profile = {}, features = [], userId = "local", onStatus = () => {}, initialTool = "" } = {}) {
  const signatureKey=`simrah-business-signature:${userId}`, plannerKey=`simrah-business-planner:${userId}`;
  const root=el("div",{class:"biz-studio"});
  const message=el("p",{class:"biz-muted",role:"status"});
  const brand=profile.businessName||"My business", logo=profile.businessLogo||"";
  const tools=[
    ["creative","Flyers & image ads","Design branded product and service adverts","flyer_studio"],
    ["video","Video ads","Make short caption-led campaign clips","ad_video"],
    ["letterhead","Letterhead & letters","Use your logo and insert your supplied wording","letterhead"],
    ["signature","Saved signature","Append your saved signature to a document copy","signature"],
    ["bank","Bank reconciliation","Review three months of transactions against your cashbook","bank_reconcile"],
    ["growth","Business planner","Track campaigns, follow-ups, stock checks and NGO projects","tasks"],
  ].filter(x=>features.includes(x[3]));
  const menu=el("div",{class:"biz-shortcuts"},...tools.map(([id,title,sub])=>el("button",{class:"biz-shortcut",type:"button",onclick:()=>open(id)},el("b",null,title),el("small",null,sub))));
  function section(title,desc,...children){return el("section",{class:"biz-card biz-form"},el("h2",null,title),desc?el("p",{class:"biz-muted"},desc):null,...children);}
  function input(placeholder,attrs={}){return el("input",{class:"biz-input",placeholder,...attrs});}
  function field(label,control){return el("label",{class:"biz-field"},el("span",null,label),control);}
  function button(label,fn){return el("button",{class:"biz-button",type:"button",onclick:fn},label);}
  function aiBox(purpose,label,source){if(!features.includes("ai_tools"))return el("p",{class:"biz-muted"},"Business AI drafting is not enabled for this account. Contact your administrator.");const prompt=el("textarea",{class:"biz-input",rows:5,placeholder:source});const out=el("pre",{class:"biz-ai-output"});return section(label,"Business AI uses its separately configured provider and budget. Review facts, figures and legal or grant terms before use.",field("Instructions for Simrah",prompt),button("Draft with Business AI",async()=>{try{const r=await api("/business/ai/creative",{method:"POST",body:{purpose,prompt:prompt.value}});out.textContent=r.text;onStatus(`${label} draft ready. Estimated provider cost: ₦${Number(r.metering.estimatedCostNgn||0).toFixed(2)}.`);}catch(e){onStatus(e.message);}}),out);}
  function open(id){
    message.textContent="";
    if(id==="creative")return drawCreative(); if(id==="video")return drawVideo(); if(id==="letterhead")return drawLetterhead(); if(id==="signature")return drawSignature(); if(id==="bank")return drawBank(); if(id==="growth")return drawGrowth();
  }
  function drawCreative(){
    const title=input("Offer or product headline",{value:brand}), subtitle=input("Short benefit or offer",{placeholder:"What should customers remember?"}), contact=input("Phone, WhatsApp or website",{value:profile.businessPhone||""}), canvas=el("canvas",{width:1080,height:1080,style:{width:"100%",maxWidth:"420px",borderRadius:"20px",background:"#f5f7f6"}}), ctx=canvas.getContext("2d");
    const render=async()=>{ctx.fillStyle=profile.businessColor||"#0f766e";ctx.fillRect(0,0,1080,1080);ctx.fillStyle="#ffffff";ctx.beginPath();ctx.roundRect(54,54,972,972,38);ctx.fill();ctx.fillStyle=profile.businessColor||"#0f766e";ctx.beginPath();ctx.roundRect(54,54,972,390,38);ctx.fill();ctx.fillStyle="#ffffff";ctx.font="700 48px system-ui";ctx.fillText(brand.slice(0,30),90,135);ctx.font="800 64px system-ui";wrap(ctx,title.value||"Your offer",90,215,850,78,3);ctx.fillStyle="#122b39";ctx.font="500 42px system-ui";wrap(ctx,subtitle.value||"Add a clear customer benefit",90,520,870,58,3);ctx.fillStyle=profile.businessColor||"#0f766e";ctx.font="700 34px system-ui";ctx.fillText(contact.value.slice(0,42),90,920);if(logo){try{const im=new Image();im.src=logo;await im.decode();ctx.drawImage(im,850,84,110,110);}catch{}}};
    function wrap(c,text,x,y,max,lineH,maxLines=3){let line="",n=0;for(const word of text.split(/\s+/)){const test=line?`${line} ${word}`:word;if(c.measureText(test).width>max&&line){c.fillText(line,x,y+n*lineH);line=word;n++;if(n>=maxLines-1)break;}else line=test;}if(n<maxLines)c.fillText(line,x,y+n*lineH);}
    const save=button("Download image ad (PNG)",async()=>{await render();canvas.toBlob(b=>b&&download(b,"business-image-ad.png"),"image/png");});[title,subtitle,contact].forEach(x=>x.addEventListener("input",render));render();root.replaceChildren(menu,section("Branded flyer & image advert","Create a square 1080 × 1080 advert with your business logo and brand colour. It is rendered locally in your browser.",canvas,field("Headline",title),field("Offer / benefit",subtitle),field("Contact",contact),save,aiBox("ad-copy","Generate advert copy","Describe your product, target customer, offer, and preferred tone.")));
  }
  function drawVideo(){
    const scenes=input("Ad message, separated by |",{value:`${brand}|What we offer|Contact us today`}), canvas=el("canvas",{width:720,height:1280,style:{width:"100%",maxWidth:"280px",borderRadius:"18px"}}),ctx=canvas.getContext("2d"), status=el("small",{class:"biz-muted"});
    const draw=async(text)=>{ctx.fillStyle=profile.businessColor||"#0f766e";ctx.fillRect(0,0,720,1280);ctx.fillStyle="white";ctx.textAlign="center";ctx.font="700 58px system-ui";const words=text.split(/\s+/);let line="",y=560;for(const w of words){const n=line?line+" "+w:w;if(ctx.measureText(n).width>590&&line){ctx.fillText(line,360,y);y+=78;line=w;}else line=n;}ctx.fillText(line,360,y);ctx.font="36px system-ui";ctx.fillText(brand,360,1130);if(logo)try{const im=new Image();im.src=logo;await im.decode();ctx.drawImage(im,290,110,140,140);}catch{}};
    const start=button("Create 15-second video ad",async()=>{try{if(!canvas.captureStream||!window.MediaRecorder)throw Error("Video export is not supported in this browser. Use the image advert download instead.");const mime=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));if(!mime)throw Error("This browser cannot export WebM video.");const stream=canvas.captureStream(24),rec=new MediaRecorder(stream,{mimeType:mime}),chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);rec.onstop=()=>{download(new Blob(chunks,{type:mime}),"business-video-ad.webm");stream.getTracks().forEach(t=>t.stop());status.textContent="Video saved. WebM format.";};rec.start();const list=scenes.value.split("|").map(s=>s.trim()).filter(Boolean);for(let i=0;i<5;i++){await draw(list[i%Math.max(list.length,1)]||brand);await new Promise(r=>setTimeout(r,3000));}rec.stop();status.textContent="Rendering video…";}catch(e){onStatus(e.message);}});
    draw(brand);root.replaceChildren(menu,section("Video advert","Create a lightweight, caption-led 15-second WebM video. Add photos in a later edit; this starter keeps rendering on-device to control data and provider costs.",canvas,field("Scenes, separated by |",scenes),start,status,aiBox("campaign","Video script & campaign plan","Describe the product, audience, call to action, and campaign goal.")));
  }
  function drawLetterhead(){
    const body=el("textarea",{class:"biz-input",rows:10,placeholder:"Paste the letter text here. It will be inserted exactly as typed."}), to=input("Recipient / subject (optional)"), preview=el("div",{class:"biz-letter-preview"});
    const render=()=>{preview.innerHTML=`<div class="biz-letter-head">${logo?`<img alt="" src="${safe(logo)}">`:""}<strong>${safe(brand)}</strong><small>${safe(profile.businessAddress||"")} · ${safe(profile.businessPhone||"")}</small></div>${to.value?`<h3>${safe(to.value)}</h3>`:""}<div class="biz-letter-body">${safe(body.value).replace(/\n/g,"<br>")}</div>`;};
    const exportHtml=()=>{render();const doc=`<!doctype html><html><meta charset="utf-8"><title>${safe(brand)} letter</title><style>@page{size:A4;margin:18mm}body{font:12pt Arial;color:#1d2933}.head{border-bottom:3px solid ${safe(profile.businessColor||"#0f766e")};padding-bottom:14px;margin-bottom:32px}.head img{max-width:70px;max-height:70px;vertical-align:middle;margin-right:14px}.head strong{font-size:20pt}.head small{display:block;margin-top:8px}.body{white-space:pre-wrap;line-height:1.7}</style><div class="head">${logo?`<img src="${safe(logo)}">`:""}<strong>${safe(brand)}</strong><small>${safe(profile.businessAddress||"")} ${safe(profile.businessPhone||"")}</small></div><h3>${safe(to.value)}</h3><div class="body">${safe(body.value)}</div></html>`;download(new Blob([doc],{type:"text/html;charset=utf-8"}),"business-letterhead.html");};
    body.addEventListener("input",render);to.addEventListener("input",render);render();root.replaceChildren(menu,section("Letterhead & text insertion","Paste the approved wording. It stays exactly as entered; download a printable HTML file or use your browser’s print dialog.",field("Recipient / subject",to),field("Letter text",body),button("Download letterhead document",exportHtml),button("Print letter",()=>{render();const w=window.open("","_blank");if(!w){onStatus("Allow pop-ups to print the document.");return;}w.document.write(preview.outerHTML);w.document.close();w.print();}),preview,aiBox("letterhead","Draft letter text","State the purpose, recipient, key details, and tone. Verify the draft before printing.")));
  }
  function drawSignature(){
    const canvas=el("canvas",{width:900,height:300,style:{width:"100%",border:"1px solid #ccd6d9",borderRadius:"12px",touchAction:"none",background:"white"}}),ctx=canvas.getContext("2d");ctx.strokeStyle="#17334a";ctx.lineWidth=6;ctx.lineCap="round";let drawing=false,last=null;
    const point=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};};canvas.addEventListener("pointerdown",e=>{drawing=true;last=point(e);canvas.setPointerCapture(e.pointerId);});canvas.addEventListener("pointermove",e=>{if(!drawing)return;const p=point(e);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;});canvas.addEventListener("pointerup",()=>drawing=false);canvas.addEventListener("pointercancel",()=>drawing=false);
    const clear=button("Clear signature",()=>ctx.clearRect(0,0,canvas.width,canvas.height));const save=button("Save signature on this device",()=>{localStorage.setItem(signatureKey,canvas.toDataURL("image/png"));onStatus("Signature saved on this device. It is not uploaded to Simrah servers.");});
    const file=el("input",{class:"biz-input",type:"file",accept:".txt,.html,.htm,.png,.jpg,.jpeg,.webp,.pdf"}),marker=el("input",{class:"biz-input",value:"[SIGNATURE]",placeholder:"Signature marker"}),result=el("div",{class:"biz-letter-preview"});
    const apply=button("Prepare signed copy",async()=>{try{const f=file.files?.[0];if(!f)throw Error("Choose a document first.");const data=localStorage.getItem(signatureKey);if(!data)throw Error("Save your signature on this device first.");const type=f.name.split(".").pop().toLowerCase();if(["png","jpg","jpeg","webp"].includes(type)){const inputImage=await fileData(f),im=new Image();im.src=inputImage;await im.decode();const c=document.createElement("canvas");c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext("2d").drawImage(im,0,0);const sig=new Image();sig.src=data;await sig.decode();const x=Math.floor(c.width*.63),y=Math.floor(c.height*.82),w=Math.floor(c.width*.25),hh=Math.floor(w*sig.height/sig.width);c.getContext("2d").drawImage(sig,x,y,w,hh);c.toBlob(b=>b&&download(b,`signed-${f.name.replace(/[^\w.-]/g,"_")}`));result.textContent="Signature placed in the lower-right area of the image. Review the downloaded copy.";return;}
      if(["txt","html","htm"].includes(type)){let text=await f.text();const markerText=marker.value||"[SIGNATURE]",i=text.indexOf(markerText);if(i>=0){const sig=`<img alt="Signature" style="max-width:240px;max-height:100px" src="${data}">`;if(type==="txt"){const plain=text.replace(markerText,"\n[Signed]\n");download(new Blob([plain],{type:"text/plain;charset=utf-8"}),`signed-${f.name}`);result.textContent="A text copy was prepared with a signature position marker; text formats cannot embed a handwritten image.";}else{const signed=text.replace(markerText,sig);download(new Blob([signed],{type:"text/html;charset=utf-8"}),`signed-${f.name.replace(/\.(?:html?)$/i,"")}.html`);result.textContent="Signature inserted at the exact marker. Open and review the signed copy before sending.";}return;}}
      if(type==="pdf"){result.textContent="PDF upload recognized. To preserve the original layout exactly, this browser build cannot safely edit arbitrary PDF geometry. Convert the target page to PNG or place [SIGNATURE] in an editable HTML document, then review the signed copy.";return;}
      throw Error("Use a text, HTML, PDF or image document.");}catch(e){onStatus(e.message);}});
    const restore=localStorage.getItem(signatureKey);if(restore){const im=new Image();im.onload=()=>ctx.drawImage(im,0,0,canvas.width,canvas.height);im.src=restore;}
    root.replaceChildren(menu,section("Saved signature & document signing","Draw once and keep the signature in this browser on this device. It never leaves the device unless you choose to download a signed copy. For precise placement, HTML documents need the [SIGNATURE] marker; image documents receive a lower-right placement for review.",canvas,el("div",{class:"biz-shortcuts"},clear,save),field("Choose file (.txt, .html, image, or PDF)",file),field("Exact insertion marker",marker),apply,result));
  }
  async function drawBank(){
    const acct=input("Account label, e.g. Business current"), upload=el("input",{class:"biz-input",type:"file",accept:".csv,.xlsx,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),manual=el("textarea",{class:"biz-input",rows:5,placeholder:"For PDFs or scanned statements: date | description | amount | in/out | balance\n2026-01-01 | Sale | 1000.00 | in | 5000.00"}),parsed=el("div",{class:"biz-letter-preview"}),status=el("p",{class:"biz-muted"});let transactions=[];
    const parse=button("Parse and review statement",async()=>{try{const f=upload.files?.[0];if(!f)throw Error("Choose a PDF, Excel workbook or CSV export.");if(f.size>8*1024*1024)throw Error("Statement file must be under 8 MB.");let rows;
      if(/\.csv$/i.test(f.name))rows=csvRows(await f.text());else if(/\.xlsx$/i.test(f.name))rows=await xlsxRows(f);else{const {openPdf}=await import("../business/export.js");const {pdf}=await openPdf(f);let text="";for(let n=1;n<=Math.min(pdf.numPages,200);n++){const page=await pdf.getPage(n),items=(await page.getTextContent()).items;text+=items.map(x=>x.str+(x.hasEOL?"\n":" ")).join("")+"\n";}await pdf.destroy();manual.value=text;status.textContent=text?"PDF text extracted locally. Format each transaction below as date | description | amount | in/out | balance, then review. A CSV/Excel export imports columns automatically.":"This PDF is scanned or uses compressed text. Enter rows in the reviewed table format below; no statement file is uploaded.";rows=null;}
      if(rows){transactions=detectRows(rows);manual.value=transactions.map(t=>`${t.date} | ${t.description} | ${(t.amountKobo/100).toFixed(2)} | ${t.direction} | ${t.balanceKobo===null?"":(t.balanceKobo/100).toFixed(2)}`).join("\n");}
      else transactions=[];renderRows();}catch(e){status.textContent=e.message;onStatus(e.message);}});
    const renderRows=()=>{try{transactions=manual.value.split(/\r?\n/).map((line,i)=>{if(!line.trim())return null;const [date,description,amount,direction,balance=""]=line.split("|").map(x=>x.trim());if(!date||!description||!direction)throw Error(`Row ${i+1} needs date, description and in/out.`);const dir=/^(in|credit|cr)$/i.test(direction)?"in":/^(out|debit|dr)$/i.test(direction)?"out":null;if(!dir)throw Error(`Row ${i+1}: direction must be in or out.`);return{date:parseDate(date),description,direction:dir,amountKobo:exactKobo(amount),balanceKobo:balance?exactKobo(balance,{signed:true,positive:false}):null};}).filter(Boolean);const n=transactions.length;parsed.textContent=n?`${n} transaction rows ready for review. First date ${transactions.map(x=>x.date).sort()[0]}, last date ${transactions.map(x=>x.date).sort().at(-1)}. Amounts are stored as whole kobo.`:"No transactions to review yet.";}catch(e){parsed.textContent=e.message;transactions=[];}};
    manual.addEventListener("input",renderRows);
    const reconcile=button("Save reviewed rows & reconcile",async()=>{try{renderRows();if(!transactions.length)throw Error("Parse or enter transactions first.");const f=upload.files?.[0],fileName=f?.name||"manually-entered-statement",digest=await crypto.subtle.digest("SHA-256",await (f?f.arrayBuffer():new TextEncoder().encode(manual.value)));const hash=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");const r=await api("/business/statements",{method:"POST",body:{accountName:acct.value||"Business bank account",fileName,digest:hash,transactions}});status.textContent=`Reconciled ${r.transactionCount} rows: ${r.matched} matched to cashbook, ${r.unmatched} still to review. Original statement file is not uploaded or retained.`;}catch(e){status.textContent=e.message;onStatus(e.message);}});
    root.replaceChildren(menu,section("Bank statement reconciliation","Accepts CSV, Excel .xlsx and PDF statements up to 8 MB. We do not send or retain the raw statement; only rows you review are saved. At least 90 days of statement dates are required. Scanned PDFs require manual transcription or a bank CSV export.",field("Bank account",acct),field("Statement file",upload),parse,status,field("Reviewed transactions — date | description | naira amount | in/out | optional balance",manual),parsed,reconcile,el("p",{class:"biz-muted"},"Every amount is converted to integer kobo. Matching uses exact amount, direction and a three-day date window; unmatched rows stay visible for manual follow-up.")));
  }
  function drawGrowth(){
    const box=el("div",{class:"biz-shortcuts"});const labels=["Customer follow-up","Campaign calendar","Stock and reorder review","NGO grant milestone","Beneficiary / partner follow-up","Daily priority"];
    const saved=JSON.parse(localStorage.getItem(plannerKey)||"[]");for(const t of saved){const row=el("div",{class:"biz-invoice-row"},el("span",null,t),el("button",{class:"biz-text-button",onclick:()=>{const arr=JSON.parse(localStorage.getItem(plannerKey)||"[]").filter(x=>x!==t);localStorage.setItem(plannerKey,JSON.stringify(arr));drawGrowth();}},"Done"));box.append(row);}
    const note=input("Add a business task or NGO milestone",{maxlength:150}), add=button("Add to my plan",()=>{if(!note.value.trim())return;const list=JSON.parse(localStorage.getItem(plannerKey)||"[]");list.unshift(note.value.trim());localStorage.setItem(plannerKey,JSON.stringify(list.slice(0,100)));drawGrowth();});
    root.replaceChildren(menu,section("Business & NGO growth planner","A lightweight on-device planner for follow-ups, campaigns, inventory, deliverables, grant milestones, beneficiaries and partners. This list stays on this browser; it is not a cloud project-management system.",field("Task or milestone",note),add,box,el("p",{class:"biz-muted"},`Suggested prompts: ${labels.join(" · ")}`),aiBox("grant-draft","Grant and project application studio","Describe the NGO, problem, target community, proposed activities, outcomes, budget assumptions and funder requirements. Simrah will draft a structure; verify eligibility and figures before submission.")));
  }
  root.replaceChildren(menu,el("section",{class:"biz-card"},el("h2",null,"Business studio"),el("p",{class:"biz-muted"},`Tools tailored for ${brand}. Choose a tool to begin. Your brand colour, name and uploaded logo are used in exports.`)));
  if(initialTool)open(initialTool);
  return root;
}
