// Runs SIMCODE out of sight inside the chat, so the Coding Agent can use it without the person leaving the conversation.
let box = null, users = 0, timer = null;
export function startSimcode() {
  users++; clearTimeout(timer);
  if (!box) {
    const el = box = document.createElement("div");
    el.setAttribute("inert", ""); el.setAttribute("aria-hidden", "true");
    // off screen rather than display:none, so the preview inside still loads and runs
    el.style.cssText = "position:fixed;left:-12000px;top:0;width:1000px;height:700px;overflow:hidden;pointer-events:none";
    document.body.append(el);
    import("../views/codeStudio.js").then((m) => (el.isConnected ? m.codeStudio({ main: el, setTitle: () => {}, agent: true }) : null)).catch((e) => console.warn("[simcode]", e));
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--users === 0) timer = setTimeout(() => { box?.remove(); box = null; }, 1500);
  };
}

/** Drops the hidden studio at once, so the next job reads the files as they are now. Only when nothing is using it. */
export function stopSimcodeNow() { if (!users) { clearTimeout(timer); box?.remove(); box = null; } }
