// Shared by server and browser: all accounting uses integer kobo and BigInt intermediates.
export const MAX = 9_000_000_000_000;
export const fonts = { sans: 'Arial, sans-serif', serif: 'Georgia, serif', mono: 'Courier New, monospace' };
export function naira(value) {
  const s=String(value??'').trim().replace(/^(?:NGN|₦)\s*/i,'');
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))throw TypeError('Enter a naira amount with at most two decimal places.');
  const [w,f='']=s.replaceAll(',','').split('.'), n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));
  if(n>BigInt(MAX))throw TypeError('Amount is too large.');return Number(n);
}
export const money=n=>{const v=BigInt(n||0),a=v<0n?-v:v;return `${v<0n?'−':''}₦${(a/100n).toLocaleString('en-NG')}.${String(a%100n).padStart(2,'0')}`;};
export const amountInput=n=>(Number(n||0)/100).toFixed(2);
export const cleanText=(x,max=160)=>String(x??'').trim().slice(0,max);
export const day=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lagos'});
const integer=(n,max=MAX)=>{if(!Number.isSafeInteger(n)||n<0||n>max)throw TypeError('Use a non-negative whole number within the supported range.');return n;};
export function validDay(s){return /^\d{4}-\d{2}-\d{2}$/.test(s||'')&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;}
export function brandDefaults(p={}) {return {name:p.businessName||'My business',industry:p.businessIndustry||'',businessType:p.businessType||'',logo:p.businessLogo||'',accent:p.businessColor||'#147d72',font:'sans',layout:'modern',address:p.businessLocation||'',phone:p.businessPhone||p.phone||'',email:'',website:'',registration:p.businessRegistration||'',bankName:'',bankAccount:'',accountName:'',invoicePrefix:'INV',receiptPrefix:'RCT',footer:'Thank you for your business.',terms:'',signature:'',templateImage:'',contentTop:28,signatoryName:'',signatoryTitle:'',tagline:'',goals:p.businessGoals||[],customer:p.businessCustomer||''};}
export function cleanBrand(input={}) {
  const b=brandDefaults();for(const k of ['name','industry','businessType','address','phone','email','website','registration','bankName','bankAccount','accountName','invoicePrefix','receiptPrefix','footer','terms','customer','signatoryName','signatoryTitle','tagline'])b[k]=cleanText(input[k]??b[k],k==='terms'?1500:500);
  if(!b.name)throw TypeError('Business name is required.');
  b.accent=/^#[0-9a-f]{6}$/i.test(input.accent)?input.accent:'#147d72';b.font=fonts[input.font]?input.font:'sans';b.layout=['modern','classic','bold','uploaded'].includes(input.layout)?input.layout:'modern';
  for(const k of ['logo','signature','templateImage']){const v=input[k]||'';if(v&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)||v.length>1_500_000))throw TypeError(`${k}: use a compressed PNG or JPG image.`);b[k]=v;}
  b.contentTop=Math.max(18,Math.min(55,Number(input.contentTop)||28));const tb=input.templateBox,n=v=>Math.max(0,Math.min(1,Number(v)||0));b.templateBox=tb&&typeof tb==='object'&&n(tb.w)>.1&&n(tb.h)>.1?{x:n(tb.x),y:n(tb.y),w:Math.min(n(tb.w),1-n(tb.x)),h:Math.min(n(tb.h),1-n(tb.y))}:null;b.goals=Array.isArray(input.goals)?input.goals.map(x=>cleanText(x,150)).slice(0,10):[];return b;
}
export function calculate(lines,{discountKobo=0,taxBps=0}={}) {
  if(!Array.isArray(lines)||!lines.length||lines.length>100)throw TypeError('Add between 1 and 100 items.');
  const items=lines.map(l=>{const description=cleanText(l.description,180);if(!description)throw TypeError('Every item needs a name.');const quantity=integer(Number(l.quantity),1000000);if(quantity<1)throw TypeError('Quantity must be at least one.');const unitKobo=integer(l.unitKobo);const total=BigInt(quantity)*BigInt(unitKobo);if(total>BigInt(MAX))throw TypeError('Line total is too large.');return {description,quantity,unitKobo,totalKobo:Number(total),productId:cleanText(l.productId,80)};});
  const subtotal=items.reduce((s,l)=>s+BigInt(l.totalKobo),0n);integer(discountKobo);integer(taxBps,10000);if(BigInt(discountKobo)>subtotal)throw TypeError('Discount cannot exceed the subtotal.');
  const taxable=subtotal-BigInt(discountKobo),tax=(taxable*BigInt(taxBps)+5000n)/10000n,total=taxable+tax;
  if(total<=0n||total>BigInt(MAX))throw TypeError('Document total must be positive and within the supported range.');return {lines:items,subtotalKobo:Number(subtotal),discountKobo,taxBps,taxKobo:Number(tax),totalKobo:Number(total)};
}
export function cleanDocument(input,brand) {
  if(!/^[a-f0-9-]{36}$/i.test(input.id||''))throw TypeError('Document ID is invalid.');
  const type=['invoice','receipt','quote'].includes(input.type)?input.type:'invoice',customer=cleanText(input.customer,100);if(!customer)throw TypeError('Enter the customer name.');
  const date=input.date||day();if(!validDay(date))throw TypeError('Choose a valid document date.');if(input.dueDate&&!validDay(input.dueDate))throw TypeError('Choose a valid due date.');
  const number=cleanText(input.number||`${type==='receipt'?brand.receiptPrefix:type==='quote'?'QUO':brand.invoicePrefix}-${date.replaceAll('-','')}-${input.id.slice(0,6).toUpperCase()}`,64);if(!number)throw TypeError('Document number is required.');
  return {id:input.id,type,number,customer,customerPhone:cleanText(input.customerPhone,60),customerAddress:cleanText(input.customerAddress,400),date,dueDate:input.dueDate||'',notes:cleanText(input.notes,2000),paymentMethod:cleanText(input.paymentMethod||'Cash',60),sourceInvoiceId:type==='receipt'?cleanText(input.sourceInvoiceId,80):'',...calculate(input.lines,{discountKobo:input.discountKobo||0,taxBps:input.taxBps||0}),brand:cleanBrand(brand),currency:'NGN'};
}
export function parseCommand(command,catalog=[]) {
  let text=cleanText(command,6000),type=/^(?:create\s+(?:an?\s+)?)?receipt\b/i.test(text)?'receipt':/^(?:create\s+(?:an?\s+)?)?quote\b/i.test(text)?'quote':'invoice';
  text=text.replace(/^(?:create\s+(?:an?\s+)?)?(?:invoice|receipt|quote)(?:\s+(?:for|to))?\s*/i,'');
  const simple=/^(.+?)\s+(?:₦|NGN\s*)([\d,.]+)\s+for\s+(.+)$/i.exec(text);
  if(simple)return {type,customer:simple[1],lines:[{description:simple[3],quantity:1,unitKobo:naira(simple[2]),productId:''}]};
  const split=text.indexOf(':');if(split<1)throw TypeError('Use: Invoice Tunde: 2 laptops @ 350000; 1 mouse @ 5000. Or: Invoice Tunde ₦25000 for website repair.');
  const customer=text.slice(0,split).trim(),parts=text.slice(split+1).split(/[;\n]+/).filter(x=>x.trim());
  const lines=parts.map(part=>{const m=/^\s*(\d+)\s*(?:x\s+)?(.+?)(?:\s*(?:@|at)\s*(?:₦|NGN\s*)?([\d,.]+)(?:\s*each)?)?\s*$/i.exec(part);if(!m)throw TypeError(`Include quantity and price for “${part}”.`);const product=catalog.find(p=>p.name.toLowerCase()===m[2].trim().toLowerCase()||String(p.sku||'').toLowerCase()===m[2].trim().toLowerCase());if(!m[3]&&!product)throw TypeError(`Add @ price for “${m[2]}”, or save it in inventory first.`);return {description:product?.name||m[2],quantity:Number(m[1]),unitKobo:m[3]?naira(m[3]):product.unit_price_kobo,productId:product?.id||''};});
  calculate(lines);return {type,customer,lines};
}
export function csv(text) {const out=[];let row=[],v='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'&&text[i+1]==='"'){v+='"';i++;}else if(c==='"')q=false;else v+=c;}else if(c==='"')q=true;else if(c===','){row.push(v);v='';}else if(c==='\n'){row.push(v.replace(/\r$/,''));out.push(row);row=[];v='';}else v+=c;}if(q)throw TypeError('CSV has an unclosed quote.');if(v||row.length){row.push(v.replace(/\r$/,''));out.push(row);}return out.filter(r=>r.some(x=>x.trim()));}
export const INVENTORY_TEMPLATE='sku,name,category,description,quantity,unit_price_naira,cost_price_naira,reorder_level,track_stock\nITEM-001,USB Keyboard,Accessories,Compact keyboard,12,7500.00,5000.00,3,true\nITEM-002,Website setup,Services,One website package,0,85000.00,0.00,0,false\n';
export function inventoryCSV(source) {const rows=csv(source),heads=(rows.shift()||[]).map(x=>x.replace(/^\uFEFF/,'').trim().toLowerCase());for(const k of ['sku','name','quantity','unit_price_naira'])if(!heads.includes(k))throw TypeError(`The import needs the ${k} column. Download the inventory template.`);if(rows.length>1000)throw TypeError('Import up to 1,000 items at a time.');const seen=new Set();return rows.map((r,i)=>{const v=Object.fromEntries(heads.map((h,j)=>[h,r[j]||'']));if(!v.sku.trim()||seen.has(v.sku.trim().toLowerCase()))throw TypeError(`Row ${i+2}: SKU is missing or repeated.`);seen.add(v.sku.trim().toLowerCase());return cleanItem({name:v.name,sku:v.sku,category:v.category,description:v.description,quantity:Number(v.quantity),unitPriceKobo:naira(v.unit_price_naira),costPriceKobo:naira(v.cost_price_naira||'0'),reorderLevel:Number(v.reorder_level||0),trackStock:! /^(false|no|0)$/i.test(v.track_stock||'true')});});}
export function cleanItem(i) {const name=cleanText(i.name,100),sku=cleanText(i.sku,40);if(!name)throw TypeError('Item name is required.');const image=i.image||'';if(image&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)||image.length>600000))throw TypeError('Use a smaller product image.');return {id:cleanText(i.id,80),name,sku,category:cleanText(i.category,80),description:cleanText(i.description,500),quantity:integer(i.quantity,100000000),unitPriceKobo:integer(i.unitPriceKobo),costPriceKobo:integer(i.costPriceKobo||0),reorderLevel:integer(i.reorderLevel||0,100000000),image,trackStock:i.trackStock!==false,expectedUpdatedAt:i.expectedUpdatedAt??null};}
