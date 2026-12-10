// Compatibility cleanup for cached 2.0.4/2.0.5 HTML. V2 navigation and admin links are retired.
document.querySelector("[data-v2-admin-entry]")?.remove();
document.querySelector("[data-simrah-v2]")?.remove();
document.querySelector(".tabbar")?.classList.remove("v2-legacy-nav-hidden");
document.body.classList.remove("simrah-v2-host-overlay");
document.body.style.removeProperty("padding-bottom");
