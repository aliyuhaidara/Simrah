import {el} from "./api.mjs";
const items=[["today","🏠","Today","/"],["learn","📚","Learn","/library"],["work","💼","Work","/v2/work"],["deen","🕌","Deen","/deen"]];
export function updateNav(nav,path=location.pathname){
  const active=/^\/(?:deen|v2\/deen)/.test(path)?"deen":/^\/(?:career|growth|promotion|v2\/(?:work|admin|projects))/.test(path)?"work":/^\/(library|school|ijmb|jamb|pack|v2\/learn)/.test(path)?"learn":"today";
  for(const link of nav.querySelectorAll("[data-v2-tab]")){if(link.dataset.v2Tab===active)link.setAttribute("aria-current","page");else link.removeAttribute("aria-current");}
}
/** Call only from an authenticated, opted-in HOST extension slot. Returns rollback. */
export function mountV2Navigation({mountPoint,legacyNavigation,navigate,onRouteChange}={}){
  if(!mountPoint||!legacyNavigation)throw new Error("Provide explicit host DOM elements; do not guess or delete existing navigation.");
  const root=el("div",{"data-simrah-v2":""}),nav=el("nav",{class:"v2-nav tw-grid tw-grid-cols-4","aria-label":"Primary navigation"});
  for(const[id,emoji,label,href]of items){const a=el("a",{class:"v2-nav-item tw-min-h-12",href,"data-v2-tab":id},el("span",{"aria-hidden":"true"},emoji),el("span",{},label));if(navigate)a.addEventListener("click",event=>{if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate(href);});nav.append(a);}
  root.append(nav);mountPoint.append(root);
  const hiddenBefore=legacyNavigation.classList.contains("v2-legacy-nav-hidden"),bodyBefore=document.body.classList.contains("simrah-v2-host-overlay");
  const previousPadding=mountPoint.style.paddingBottom,previousMinHeight=root.style.minHeight,previousBackground=root.style.background;
  // The overlay itself must not create another full-height page.
  root.style.minHeight="0";root.style.background="transparent";root.style.paddingBottom="0";
  mountPoint.style.paddingBottom="calc(76px + env(safe-area-inset-bottom))";
  legacyNavigation.classList.add("v2-legacy-nav-hidden");document.body.classList.add("simrah-v2-host-overlay");
  const sync=()=>updateNav(nav);sync();addEventListener("popstate",sync);
  const unsubscribe=onRouteChange?.(sync);
  return()=>{root.remove();mountPoint.style.paddingBottom=previousPadding;root.style.minHeight=previousMinHeight;root.style.background=previousBackground;if(!hiddenBefore)legacyNavigation.classList.remove("v2-legacy-nav-hidden");if(!bodyBefore)document.body.classList.remove("simrah-v2-host-overlay");removeEventListener("popstate",sync);unsubscribe?.();};
}
