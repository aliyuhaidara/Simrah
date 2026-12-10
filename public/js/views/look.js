// Make it yours: pick a colour skin, a wallpaper (or your own photo), a layout style, fonts and text size.
// Every choice shows on the app straight away and is remembered on this device and in the account.
import { go } from "../main.js";
import { OPTIONS, SCRIMS, SKINS, STYLES, WALLS, clearPhoto, getLook, getMode, hasPhoto, photoUrl, resetLook, setLook, setMode, setPhoto } from "../look.js";
import { h, icon, ring, toast } from "../ui.js";
import { portrait, portraitCfg, portraitDesigner, setUserLook } from "../portrait.js";

export async function look({ main, setTitle }) {
  setTitle("Make it yours", "/me");
  main.className = "main look-page";
  const body = h("div");
  main.replaceChildren(
    h("h2", { class: "page-title" }, "Make it yours"),
    h("p", { class: "lead" }, "Choose colours, a wallpaper and a layout. The app changes as you tap, so you can see it straight away."),
    body);

  const seg = (key, options, extra) => {
    const el = h("div", { class: "seg", role: "radiogroup" });
    const draw = () => el.replaceChildren(...options.map(([v, label]) => {
      const on = String(getLook()[key]) === String(v);
      const b = h("button", { type: "button", class: on ? "on" : "", role: "radio", "aria-checked": String(on) }, label);
      b.addEventListener("click", () => { setLook({ [key]: v, ...(extra?.(v) || {}) }); draw(); paint(); });
      return b;
    }));
    draw();
    return el;
  };

  function sample() {
    const l = getLook();
    return h("div", { class: "card look-sample" },
      h("div", { class: "ls-row" }, ring(68, "68%", ""), h("div", { class: "grow" }, h("b", null, "Your look, live"), h("p", { class: "muted small", style: { margin: "2px 0 0" } }, `${l.skin === "custom" ? "Your colours" : SKINS.find((s) => s.id === l.skin)?.name} · ${WALLS.find((w) => w.id === l.wall)?.name} wallpaper`))),
      h("div", { class: "bar" }, h("i", { style: { width: "68%" } })),
      h("div", { class: "ls-row" }, h("button", { class: "btn", type: "button" }, "Start learning"), h("button", { class: "btn soft", type: "button" }, "Practice"), h("span", { class: "chip on" }, "Chip"), h("span", { class: "chip-xp" }, icon("sparkle"), "+20 XP")));
  }

  function skins() {
    const l = getLook();
    const colours = h("div", { class: "look-colors", hidden: l.skin !== "custom" });
    const c1 = h("input", { type: "color", value: l.c1 || "#0879b9", "aria-label": "Main colour" });
    const ca = h("input", { type: "color", value: l.a || "#edab72", "aria-label": "Accent colour" });
    let raf = 0;
    const live = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { setLook({ skin: "custom", c1: c1.value, a: ca.value }); }); };
    c1.addEventListener("input", live); ca.addEventListener("input", live);
    colours.append(h("label", null, "Main colour", c1), h("label", null, "Accent colour", ca));
    const tiles = SKINS.map((s) => {
      const t = h("button", { type: "button", class: "skin-tile" + (l.skin === s.id ? " on" : ""), "aria-pressed": String(l.skin === s.id) }, h("span", { class: "sw" }), s.name);
      const sw = t.firstChild; sw.style.setProperty("--c1", s.c1); sw.style.setProperty("--c2", s.c2); sw.style.setProperty("--ca", s.a);
      t.addEventListener("click", () => { setLook({ skin: s.id }); paint(); });
      return t;
    });
    const custom = h("button", { type: "button", class: "skin-tile custom" + (l.skin === "custom" ? " on" : ""), "aria-pressed": String(l.skin === "custom") }, h("span", { class: "sw" }), "My colours");
    custom.addEventListener("click", () => { const cur = getLook(); setLook({ skin: "custom", c1: cur.c1 || c1.value, a: cur.a || ca.value }); paint(); });
    return h("div", null, h("div", { class: "skin-grid" }, tiles, custom), colours);
  }

  function walls() {
    const l = getLook();
    const input = h("input", { type: "file", accept: "image/*", hidden: true });
    input.addEventListener("change", async () => {
      const f = input.files?.[0];
      if (!f) return;
      try { await setPhoto(f); paint(); } catch (e) { toast(e.message || "That photo couldn't be used."); }
      input.value = "";
    });
    const tiles = WALLS.filter((w) => w.id !== "photo").map((w) => {
      const t = h("button", { type: "button", class: `wp-tile wp-${w.id}` + (l.wall === w.id ? " on" : ""), "aria-pressed": String(l.wall === w.id) }, h("i"), w.name);
      t.addEventListener("click", () => { setLook({ wall: w.id }); paint(); });
      return t;
    });
    const mine = h("button", { type: "button", class: "wp-tile" + (l.wall === "photo" ? " on" : ""), "aria-pressed": String(l.wall === "photo") }, h("i", { class: hasPhoto() ? "photo" : "up" }, hasPhoto() ? null : icon("image")), hasPhoto() ? "My photo" : "Add my photo");
    if (hasPhoto()) mine.firstChild.style.backgroundImage = `url("${photoUrl()}")`;
    mine.addEventListener("click", () => { if (hasPhoto()) { setLook({ wall: "photo" }); paint(); } else input.click(); });
    return h("div", null,
      h("div", { class: "wp-grid" }, tiles, mine),
      input,
      l.wall === "photo" && hasPhoto() ? h("div", { class: "field", style: { marginTop: "12px" } }, h("span", null, "Photo dimming (keeps the text easy to read)"), seg("scrim", SCRIMS)) : null,
      hasPhoto() ? h("div", { class: "row wrap", style: { gap: "8px", marginTop: "10px" } }, h("button", { class: "btn ghost small", type: "button", onclick: () => input.click() }, icon("camera"), "Change photo"), h("button", { class: "btn ghost small", type: "button", onclick: () => { clearPhoto(); paint(); } }, "Remove photo")) : null,
      h("p", { class: "small muted", style: { margin: "10px 0 0" } }, "Your photo stays on this phone; it is never uploaded."));
  }

  function styles() {
    const l = getLook();
    const active = STYLES.find((s) => s.corners === l.corners && s.cards === l.cards && s.density === l.density && s.font === l.font)?.id;
    return h("div", { class: "style-grid" }, STYLES.map((s) => {
      const t = h("button", { type: "button", class: "style-tile" + (active === s.id ? " on" : ""), "aria-pressed": String(active === s.id) }, h("span", { class: "st-prev" }, ""), h("span", null, s.name, h("small", null, s.note)));
      t.firstChild.style.borderRadius = s.corners === "sharp" ? "4px" : s.corners === "round" ? "18px" : "10px";
      t.addEventListener("click", () => {
        const wall = s.cards === "glass" && getLook().wall === "none" ? { wall: "aurora" } : {};
        setLook({ corners: s.corners, cards: s.cards, density: s.density, font: s.font, ...wall });
        paint();
      });
      return t;
    }));
  }

  // v2.39 Simrah's own look (shape, ring, tone, accessories), when the administrator lets people personalise her
  function simrahLook() {
    if (!portraitCfg().allowUser) return [];
    let ready = false;
    const d = portraitDesigner(h, portraitCfg(), { onChange: (c) => { if (!ready) return; const { show, allowUser, ...mine } = c; void show; void allowUser; setUserLook(mine); document.querySelector(".brand .pt")?.replaceWith(portrait({ size: 36, cls: "pt-head" })); } });
    ready = true;
    return [h("h3", { class: "section-title" }, "Simrah's look"), h("div", { class: "card" }, d.el, h("div", { class: "row", style: { marginTop: "12px" } }, h("button", { class: "btn ghost small", type: "button", onclick: () => { setUserLook(null); paint(); toast("Simrah is back to the app's look."); } }, "Use the app's look")))];
  }
  function paint() {
    const keepY = window.scrollY;
    const mode = getMode();
    const modeSeg = h("div", { class: "seg" }, [["light", "Light"], ["dark", "Dark"], ["auto", "Match my phone"]].map(([v, label]) => {
      const b = h("button", { type: "button", class: mode === v ? "on" : "" }, label);
      b.addEventListener("click", () => { setMode(v); paint(); });
      return b;
    }));
    body.replaceChildren(
      sample(),
      h("h3", { class: "section-title" }, "Colour skin"),
      h("div", { class: "card" }, skins(), h("div", { class: "field", style: { marginTop: "14px" } }, h("span", null, "Light or dark"), modeSeg)),
      h("h3", { class: "section-title" }, "Wallpaper"),
      h("div", { class: "card" }, walls()),
      h("h3", { class: "section-title" }, "Layout style"),
      h("div", { class: "card" }, styles(),
        h("div", { class: "look-opts", style: { marginTop: "14px" } },
          h("div", { class: "field" }, h("span", null, "Corners"), seg("corners", OPTIONS.corners)),
          h("div", { class: "field" }, h("span", null, "Cards"), seg("cards", OPTIONS.cards), h("small", { class: "muted" }, "Glass looks best over a wallpaper.")),
          h("div", { class: "field" }, h("span", null, "Spacing"), seg("density", OPTIONS.density)),
          h("div", { class: "field" }, h("span", null, "Text size"), seg("text", OPTIONS.text)),
          h("div", { class: "field" }, h("span", null, "Font"), seg("font", OPTIONS.font), h("small", { class: "muted" }, "Easy reading has clearer letters and more space between words and lines: kind to tired eyes, and a help with dyslexia.")),
          h("div", { class: "field" }, h("span", null, "Smooth mode"), seg("lite", OPTIONS.lite), h("small", { class: "muted" }, "Turns off wallpaper, blur and animation. Auto does this on slower phones.")))),
      ...simrahLook(),
      h("div", { class: "look-foot" },
        h("p", { class: "small muted", style: { margin: 0, flex: 1, minWidth: "200px" } }, "Saved on this phone and in your account, so it follows you to other devices (the wallpaper photo stays here)."),
        h("div", { class: "row", style: { gap: "8px" } },
          h("button", { class: "btn ghost", type: "button", onclick: () => { resetLook(); paint(); toast("Back to the original look"); } }, "Reset"),
          h("button", { class: "btn", type: "button", onclick: () => go("/me") }, icon("check"), "Done"))));
    window.scrollTo(0, keepY);
  }
  paint();
}
