import {el} from "./api.mjs";
function approved(path){const url=new URL(path,location.origin);if(url.origin!==location.origin||!url.pathname.startsWith("/v2/diagrams/")||!/^\/(?:[^?#]+)\.(svg|avif|webp|png)$/.test(url.pathname))throw new Error("Use an approved, self-hosted diagram asset.");return url.href;}
/** Manifest must supply exact intrinsic dimensions, alt text, context and variants. */
export function renderDiagram({title,context,alt,width,height,preview,medium,full}){
  if(!title||!context||!alt||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>16000||height>16000)throw new Error("Diagram needs dimensions and meaningful context.");
  const img=el("img",{width,height,alt,loading:"lazy",decoding:"async",fetchpriority:"low",sizes:"(min-width: 900px) 900px, calc(100vw - 56px)"});
  const saveData=navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||"");
  const figure=el("figure",{class:"v2-diagram"},el("strong",{},title),img,el("figcaption",{},context));
  const load=()=>{if(img.dataset.loaded)return;img.dataset.loaded="true";img.src=approved(preview.url);if(!saveData&&medium)img.srcset=`${approved(preview.url)} ${preview.width}w, ${approved(medium.url)} ${medium.width}w`;};
  if("IntersectionObserver"in window){const observer=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting)){load();observer.disconnect();}},{rootMargin:"200px"});observer.observe(img);}else load();
  const zoom=el("button",{type:"button"},"Open detailed diagram");
  zoom.addEventListener("click",()=>{
    const dialog=el("dialog",{"aria-label":title}),close=el("button",{type:"button"},"Close diagram");
    close.addEventListener("click",()=>dialog.close());
    const detailed=el("img",{src:approved((full||medium||preview).url),width,height,alt,decoding:"async"});
    dialog.append(close,detailed,el("p",{},context));figure.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();zoom.focus();},{once:true});dialog.showModal();
  });
  img.addEventListener("error",()=>{img.alt=`${alt} — image could not load. ${context}`;});
  figure.append(zoom);return figure;
}
