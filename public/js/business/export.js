import {fonts,money} from './domain.js';
export async function imageFile(file,max=1280,{png=false}={}){if(!file||file.size>12*1024*1024)throw Error('Choose an image or PDF under 12 MB.');let source;if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){const {pdf}=await openPdf(file);const page=await pdf.getPage(1),v=page.getViewport({scale:Math.min(2,max/page.getViewport({scale:1}).width)}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await page.render({canvasContext:c.getContext('2d'),viewport:v}).promise;source=c.toDataURL('image/jpeg',.84);await pdf.destroy();return source;}if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('Choose PNG, JPG, WebP or PDF.');source=await new Promise((yes,no)=>{const r=new FileReader();r.onload=()=>yes(r.result);r.onerror=()=>no(Error('Could not read image.'));r.readAsDataURL(file);});const im=await loadImage(source),ratio=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*ratio;c.height=im.height*ratio;const g=c.getContext('2d');if(!png){g.fillStyle='white';g.fillRect(0,0,c.width,c.height);}g.drawImage(im,0,0,c.width,c.height);return c.toDataURL(png?'image/png':'image/jpeg',.82);}
export async function openPdf(file){const lib=await import('/vendor/business/pdfjs.mjs');lib.GlobalWorkerOptions.workerSrc='/vendor/business/pdf.worker.mjs';const bytes=await file.arrayBuffer();return {pdf:await lib.getDocument({data:bytes,useSystemFonts:true,isEvalSupported:false}).promise,bytes};}
export const loadImage=src=>new Promise((yes,no)=>{const im=new Image();im.onload=()=>yes(im);im.onerror=()=>no(Error('Image could not be opened.'));im.src=src;});
export function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export async function share(blob,name){const file=new File([blob],name,{type:blob.type});if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name});return;}catch(e){if(e.name==='AbortError')return;}}download(blob,name);}
function wrap(ctx,text,width){const result=[];for(const paragraph of String(text||'').split('\n')){let line='';for(const word of paragraph.split(/\s+/)){if(ctx.measureText((line?line+' ':'')+word).width>width&&line){result.push(line);line=word;}else line+=(line?' ':'')+word;}result.push(line);}return result;}
function fitted(ctx,text,x,y,width){let size=Number(/(\d+)px/.exec(ctx.font)?.[1]||24);while(ctx.measureText(text).width>width&&size>12){size--;ctx.font=ctx.font.replace(/\d+px/,size+'px');}ctx.fillText(text,x,y);}
// v2.25 every invoice, receipt and quotation ends with a signature section: the owner's saved signature (and the
// business stamp, when there is one) is added automatically, with their name, role and the date. When nothing is
// saved yet, or automatic signing is off, the section is left as a line to sign by hand.
let signer=null;
export function setDocumentSigner(s){signer=s||null;}
async function signatureBlock(g,doc,family,accent,line=1566){
 const x=780,w=390;let im=null,seal=null;
 if(signer?.auto!==false&&signer?.image)try{im=await loadImage(signer.image);}catch{}
 if(signer?.auto!==false&&signer?.seal)try{seal=await loadImage(signer.seal);}catch{}
 if(seal){const s=118;g.save();g.globalAlpha=.85;g.drawImage(seal,x-150,line-112,s,s*seal.height/seal.width>s?s:s*seal.height/seal.width);g.restore();}
 if(im){const hh=Math.min(86,(w-60)*im.height/im.width),ww=hh*im.width/im.height;g.drawImage(im,x+12,line-hh-4,Math.min(ww,w-40),hh);}
 g.strokeStyle='#8a99a4';g.lineWidth=1.5;g.beginPath();g.moveTo(x,line);g.lineTo(x+w,line);g.stroke();
 g.fillStyle='#132d3d';g.font=`bold 18px ${family}`;g.textAlign='left';
 const who=[signer?.name,signer?.role].filter(Boolean).join(' · ')||'Authorised signatory';
 fitted(g,who,x,line+24,w);g.font=`16px ${family}`;g.fillStyle='#526574';
 g.fillText(im?`Signed for ${String(doc.brand?.name||'').slice(0,34)} · ${doc.date}`:'Authorised signature & date',x,line+46);
 g.fillStyle=accent;g.fillRect(x,line-1,46,3);
}
/* v2.29 an uploaded template is never changed. With `templateBox` (the empty part of the template, as fractions of
   the page: {x, y, w, h}), the document is drawn on a transparent layer and scaled to fit inside that box over the
   untouched template. Without a box (older saved templates) it falls back to `contentTop`, still without painting
   over the template. */
export async function renderDocument(doc,{pending=false,signatures=[]}={}){
 const b=doc.brand,images={};for(const k of ['logo','templateImage'])if(b[k])try{images[k]=await loadImage(b[k]);}catch{}
 const approved=await Promise.all(signatures.slice(0,2).map(async s=>({image:await loadImage(s.payload),signedAt:s.signed_at})).map(p=>p.catch(()=>null)));
 const uploaded=b.layout==='uploaded'&&images.templateImage, box=uploaded&&b.templateBox&&b.templateBox.w>.1&&b.templateBox.h>.1?b.templateBox:null;
 const pages=[],perPage=uploaded&&!box?Math.max(2,Math.floor((1050-1754*b.contentTop/100)/48)):11,totalPages=Math.max(1,Math.ceil(doc.lines.length/perPage));const accent=b.accent||'#147d72',family=fonts[b.font]||fonts.sans;
 for(let page=0;page<totalPages;page++){
 const pc=document.createElement('canvas');pc.width=1240;pc.height=1754;const pg=pc.getContext('2d');pg.fillStyle='white';pg.fillRect(0,0,1240,1754);
 let c=pc,g=pg,top=385;
 if(uploaded){pg.drawImage(images.templateImage,0,0,1240,1754);if(box){c=document.createElement('canvas');c.width=1240;c.height=1754;g=c.getContext('2d');top=120;}else top=Math.round(1754*b.contentTop/100);}
 else{g.fillStyle=b.layout==='bold'?accent:b.layout==='classic'?'#ffffff':'#f2f6f6';g.fillRect(0,0,1240,240);g.fillStyle=b.layout==='bold'?'white':accent;g.font=`bold 43px ${family}`;fitted(g,b.name,70,100,910);g.font=`21px ${family}`;g.fillText(b.address.slice(0,80),70,144);g.fillText([b.phone,b.email,b.website].filter(Boolean).join('  ·  ').slice(0,100),70,180);if(images.logo){g.fillStyle='white';g.fillRect(1050,55,125,125);g.drawImage(images.logo,1055,60,115,115);}g.fillStyle=accent;g.fillRect(70,270,64,5);}
 g.fillStyle='#132d3d';g.font=`bold 37px ${family}`;g.fillText(doc.type.toUpperCase(),70,top-60);g.font=`21px ${family}`;g.textAlign='right';g.fillText(doc.number,1170,top-60);g.fillText('Date: '+doc.date,1170,top-26);g.textAlign='left';g.font=`bold 25px ${family}`;g.fillText(doc.customer,70,top);g.font=`20px ${family}`;g.fillText((doc.customerAddress||doc.customerPhone||'').slice(0,75),70,top+32);if(doc.dueDate)g.fillText('Due: '+doc.dueDate,70,top+61);
 let y=top+103;g.fillStyle=accent;g.fillRect(70,y,1100,49);g.fillStyle='white';g.font=`bold 19px ${family}`;g.fillText('ITEM / DESCRIPTION',88,y+32);g.fillText('QTY',705,y+32);g.textAlign='right';g.fillText('UNIT PRICE',962,y+32);g.fillText('AMOUNT',1152,y+32);g.textAlign='left';y+=50;
 for(const [i,l]of doc.lines.slice(page*perPage,(page+1)*perPage).entries()){if(!uploaded||box||i%2===0){g.fillStyle=i%2?'#ffffff':'#f5f8f8';if(!(uploaded&&!box))g.fillRect(70,y,1100,48);}g.fillStyle='#203747';g.font=`21px ${family}`;fitted(g,l.description,88,y+31,590);g.font=`21px ${family}`;g.fillText(String(l.quantity),715,y+31);g.textAlign='right';g.fillText(money(l.unitKobo),962,y+31);g.fillText(money(l.totalKobo),1152,y+31);g.textAlign='left';g.fillStyle='#e3e9ee';g.fillRect(70,y+47,1100,1);y+=48;}
 if(page===totalPages-1){y+=35;g.font=`22px ${family}`;const rows=[['Subtotal',doc.subtotalKobo],...(doc.discountKobo?[['Discount',-doc.discountKobo]]:[]),...(doc.taxBps?[['Tax ('+(doc.taxBps/100)+'%)',doc.taxKobo]]:[])];for(const [label,value]of rows){g.fillStyle='#506474';g.fillText(label,790,y);g.textAlign='right';g.fillText(money(value),1152,y);g.textAlign='left';y+=33;}g.fillStyle=accent;g.fillRect(775,y-12,395,58);g.fillStyle='white';g.font=`bold 25px ${family}`;g.fillText(doc.type==='receipt'?'PAID':'TOTAL',790,y+25);g.textAlign='right';g.fillText(money(doc.totalKobo),1152,y+25);g.textAlign='left';y+=80;
 if(doc.type==='receipt'){g.fillStyle='#506474';g.font=`20px ${family}`;g.fillText('Payment method: '+doc.paymentMethod,70,y);}else if(b.bankName||b.bankAccount){g.fillStyle='#506474';g.font=`20px ${family}`;g.fillText([b.bankName,b.bankAccount,b.accountName].filter(Boolean).join(' · ').slice(0,95),70,y);}y+=34;g.fillStyle='#506474';g.font=`19px ${family}`;const notes=wrap(g,[doc.notes,b.terms].filter(Boolean).join('\n'),1000).slice(0,5);for(const line of notes){if(y>1432)break;g.fillText(line,70,y);y+=27;}
 const sigY=box?y+130:1510;approved.forEach((s,i)=>{if(!s)return;const im=s.image,x=i?700:70,w=190,hh=Math.min(85,w*im.height/im.width);g.drawImage(im,x,sigY,w,hh);g.fillStyle='#526574';g.font=`17px ${family}`;g.fillText(`${i?'Approver':'Initiator'} · ${new Date(s.signedAt).toLocaleDateString('en-NG')}`,x,sigY+105);});
 if(!approved.some(Boolean))await signatureBlock(g,doc,family,accent,box?y+130:1566);y=box?y+190:y;}
 if(box){g.fillStyle='#82909a';g.font=`17px ${family}`;g.fillText(`${pending?'Saved offline · pending sync  |  ':''}${doc.currency} · ${page+1}/${totalPages}`,70,y+20);
  const used=Math.min(1754,y+34),bx=box.x*1240,by=box.y*1754,bw=box.w*1240,bh=box.h*1754,s=Math.min(bw/1240,bh/used),dw=1240*s;pg.drawImage(c,0,0,1240,used,bx+(bw-dw)/2,by,dw,used*s);}
 else{g.fillStyle='#82909a';g.font=`18px ${family}`;if(!uploaded)g.fillText(b.footer.slice(0,100),70,1640);g.fillText(`${pending?'Saved offline · pending sync  |  ':''}${doc.currency} · ${page+1}/${totalPages}`,70,1680);g.textAlign='right';if(!uploaded)g.fillText(b.registration.slice(0,70),1170,1680);g.textAlign='left';}
 pages.push(pc);}
 return pages;
}
export async function pdfFromCanvases(canvases){const {PDFDocument}=await import('/vendor/business/pdf-lib.js'),pdf=await PDFDocument.create();for(const canvas of canvases){const image=await pdf.embedJpg(canvas.toDataURL('image/jpeg',.9)),page=pdf.addPage([595.28,841.89]);page.drawImage(image,{x:0,y:0,width:595.28,height:841.89});}return new Blob([await pdf.save()],{type:'application/pdf'});}
export async function exportDocument(doc,type='pdf',sharing=false,signatures=[]){const pages=await renderDocument(doc,{pending:doc.status!=='issued',signatures}),name=doc.number.replace(/[^a-z0-9_-]/gi,'-');if(type==='pdf'){const b=await pdfFromCanvases(pages);await (sharing?share:download)(b,name+'.pdf');}else{for(let i=0;i<pages.length;i++){const blob=await new Promise(r=>pages[i].toBlob(r,'image/png'));await (sharing?share:download)(blob,name+(pages.length>1?`-${i+1}`:'')+'.png');}}}
/* v2.29 letters. With an uploaded letterhead the letterhead is drawn unchanged and the letter is written inside its
   empty area (`letterheadBox`, fractions of the page; found when the letterhead was saved), page after page, with
   the signature at the end. Without one, Simrah's own simple header is drawn as before. */
export async function letterPages(brand,body,subject=''){
 const pages=[],family=fonts[brand.font]||fonts.sans,sheet=brand.letterheadImage?await loadImage(brand.letterheadImage).catch(()=>null):null;
 const bx=sheet&&brand.letterheadBox&&brand.letterheadBox.w>.2&&brand.letterheadBox.h>.2?brand.letterheadBox:null;
 const L=bx?Math.round(bx.x*1240+20):80,T=bx?Math.round(bx.y*1754+24):(sheet?300:230),R=bx?Math.round((bx.x+bx.w)*1240-20):1160,B=bx?Math.round((bx.y+bx.h)*1754-20):1600,W=Math.max(300,R-L);
 const size=bx&&W<800?22:25,lh=Math.round(size*1.32),probe=document.createElement('canvas').getContext('2d');probe.font=`${size}px ${family}`;
 const lines=wrap(probe,body,W),first=subject?2:0,signRoom=200,perPage=Math.max(6,Math.floor((B-T)/lh));
 let start=0,pageNo=0;
 do{const c=document.createElement('canvas');c.width=1240;c.height=1754;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
  if(sheet)g.drawImage(sheet,0,0,c.width,c.height);
  else{g.fillStyle=brand.accent;g.font=`bold 42px ${family}`;fitted(g,brand.name,80,100,900);if(brand.logo){try{const im=await loadImage(brand.logo);g.drawImage(im,1060,45,100,100);}catch{}}g.font=`20px ${family}`;g.fillText([brand.address,brand.phone,brand.email].filter(Boolean).join(' · ').slice(0,95),80,155);g.fillRect(80,185,1080,3);}
  let y=T;if(pageNo===0&&subject){g.fillStyle='#233849';g.font=`bold ${size+5}px ${family}`;fitted(g,subject.slice(0,120),L,y+size,W);y+=lh*2;}
  const room=perPage-(pageNo===0?first:0),chunk=lines.slice(start,start+room);
  g.fillStyle='#233849';g.font=`${size}px ${family}`;chunk.forEach((t,i)=>g.fillText(t,L,y+size+i*lh));y+=chunk.length*lh;start+=chunk.length;
  if(!sheet){g.font=`18px ${family}`;g.fillText(String(brand.footer||'').slice(0,100),80,1665);}
  const last=start>=lines.length;
  if(last&&B-y>=signRoom)await letterSign(g,y+40,family,brand.accent,L,B);
  pages.push(c);pageNo++;
  if(last&&B-y<signRoom){const c2=document.createElement('canvas');c2.width=1240;c2.height=1754;const g2=c2.getContext('2d');g2.fillStyle='white';g2.fillRect(0,0,1240,1754);if(sheet)g2.drawImage(sheet,0,0,1240,1754);await letterSign(g2,T+20,family,brand.accent,L,B);pages.push(c2);}
 }while(start<lines.length&&pageNo<60);
 return pages;
}
// v2.26 a letter ends with the sender's signature, stamp, name and role (when automatic signing is on).
async function letterSign(g,y,family,accent,x0=80,bottom=1640){if(!signer||signer.auto===false)return;y=Math.min(y,bottom-170);let im=null,seal=null;if(signer.image)try{im=await loadImage(signer.image);}catch{}if(signer.seal)try{seal=await loadImage(signer.seal);}catch{}g.fillStyle='#233849';g.font=`22px ${family}`;g.textAlign='left';g.fillText('Yours faithfully,',x0,y);if(seal){g.save();g.globalAlpha=.85;g.drawImage(seal,x0+250,y+4,112,112*seal.height/seal.width);g.restore();}if(im){const hh=Math.min(80,240*im.height/im.width);g.drawImage(im,x0,y+16,hh*im.width/im.height,hh);}g.strokeStyle='#8a99a4';g.lineWidth=1.5;g.beginPath();g.moveTo(x0,y+104);g.lineTo(x0+320,y+104);g.stroke();g.fillStyle=accent||'#147d72';g.fillRect(x0,y+103,40,3);g.fillStyle='#132d3d';g.font=`bold 21px ${family}`;g.fillText(String(signer.name||'').slice(0,40),x0,y+132);g.font=`18px ${family}`;g.fillStyle='#526574';g.fillText(String(signer.role||'').slice(0,50),x0,y+158);}
/** v2.26 the owner's saved signature, stamp, name and role, for documents and letters made on this device. */
export async function loadSigner(api,brand,user){const ok=v=>typeof v==='string'&&/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);let img=localStorage.getItem('business.signature')||'';try{const s=await api.read('/business/signature');if(ok(s?.payload))img=s.payload;}catch{}const seal=await api.get('studio:business-seal').catch(()=>null);const p=user?.profile||{};setDocumentSigner({auto:localStorage.getItem('business.autoSign')!=='off',image:ok(img)?img:'',seal:ok(seal)?seal:'',name:brand?.signatoryName||user?.name||'',role:brand?.signatoryTitle||p.businessRole||(p.businessOwnerId?'':'Owner')});return signer;}
