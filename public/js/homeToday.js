// v3.6 Two parts of Home that are worked out on the phone itself, so they are there with no internet:
//   what you were doing    chats, documents, sheets, slides, videos and voice notes from every app, newest first
//   the next prayer        for people who use My Deen, with a ring that closes as the time comes
import { state } from "./main.js";
import { h, icon } from "./ui.js";
import { hrefOn } from "./appSwitches.js";
import { seesIslamic } from "./profileRules.js";

const KIND = { chat: ["chat", "Chat", "#0f766e"], doc: ["scan", "Simrah Docs", "#0a5a9c"], word: ["pencil", "Writer", "#1d4ed8"], sheet: ["chart", "Sheets", "#15803d"], slides: ["layers", "Slides", "#c2410c"], video: ["video", "Simcut", "#7c3aed"] };
export const ago = (at, now = Date.now()) => { const m = Math.round((now - at) / 60000), H = Math.round(m / 60), d = Math.round(H / 24); return m < 1 ? "just now" : m < 60 ? `${m} minute${m === 1 ? "" : "s"} ago` : H < 24 ? `${H} hour${H === 1 ? "" : "s"} ago` : d === 1 ? "yesterday" : d < 7 ? `${d} days ago` : new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };

/** Everything opened lately on this device: { kind, title, at, href, pic (a Blob or nothing) }, newest first. One broken store never hides the rest. */
export async function lately(uid, limit = 6) {
  const f = state.config?.features || {}, out = [], from = async (go) => { try { await go(); } catch { /* nothing kept there */ } };
  await Promise.all([
    f.chat !== false && from(async () => { const { convos } = await import("./chat/convos.js"); for (const c of (await convos(uid).list()).filter((x) => x.messages?.length && !x.env).slice(0, limit)) out.push({ kind: "chat", title: c.title || "Chat with Simrah", at: c.updated, href: `/chat/${c.id}` }); }),
    from(async () => {
      const { docStore } = await import("./docs/store.js"), S = docStore(uid);
      for (const d of (await S.list()).slice(0, limit)) out.push({ kind: "doc", title: d.title || "Document", at: d.updated, href: `/docs/${d.id}`, pic: d.pages?.[0] ? await S.blob(`${d.pages[0].id}:th`).catch(() => null) : null });
      const list = await S.blob("office:index").then((b) => b?.text()).then((t) => JSON.parse(t || "[]")).catch(() => []);
      for (const x of list) { const at = x.updated || x.at || 0; if (at) out.push({ kind: x.kind === "sheet" ? "sheet" : x.kind === "slides" ? "slides" : "word", title: x.title || "Untitled", at, href: `/docs/${x.kind || "write"}?f=${x.id}` }); }
    }),
    hrefOn("/simcut", f) && indexedDB.databases && from(async () => { if (!(await indexedDB.databases()).some((d) => d.name === "simcut")) return; const { store } = await import("./cut/media.js"); for (const e of await store.all("projects")) if (e?.p?.main?.length || e?.p?.items?.length) out.push({ kind: "video", title: e.p.name, at: e.at, href: `/simcut/edit/${e.p.id}`, pic: e.cover }); }),
  ]);
  return out.filter((x) => hrefOn(x.href.split("?")[0], f)).sort((a, b) => b.at - a.at).slice(0, limit);
}

export async function carryOn(box) {
  const L = await lately(state.user?.id || "guest").catch(() => []); if (!L.length || !box.isConnected) return; const urls = [];
  box.replaceChildren(h("h2", { class: "hh-h", id: "hh-on" }, "Carry on"), h("div", { class: "hh-on", role: "list", "aria-labelledby": "hh-on" }, L.map((x) => { const [ic, app, tone] = KIND[x.kind]; let pic = null; if (x.pic instanceof Blob) { const u = URL.createObjectURL(x.pic); urls.push(u); pic = h("img", { src: u, alt: "", loading: "lazy" }); }
    return h("a", { class: "hh-card", role: "listitem", href: x.href, "data-link": "", style: { "--c": tone } }, h("span", { class: `hh-pic${pic ? "" : " none"}`, "aria-hidden": "true" }, pic || icon(ic)), h("b", null, x.title), h("small", null, `${app}, ${ago(x.at)}`)); })));
  if (urls.length) { const eye = new MutationObserver(() => { if (!box.isConnected) { eye.disconnect(); urls.forEach((u) => URL.revokeObjectURL(u)); } }); eye.observe(document.getElementById("app") || document.body, { childList: true, subtree: true }); }
}

/** The next prayer, from the place and method already chosen in My Deen. Nothing is shown to people who never opened it. */
export async function nextPrayer(box) {
  if (!seesIslamic(state.user?.profile, state.user?.role) || !hrefOn("/deen", state.config?.features || {})) return; let kept = null; try { kept = JSON.parse(localStorage.getItem("deen-hub")); } catch { /* none */ } const s = kept?.settings; if (!s?.place?.lat) return;
  const { today, PRAYERS, countdown, fmtTime } = await import("./deen/prayer.js"); let z = 0;
  const draw = () => {
    if (!box.isConnected) return clearInterval(z); const t = today(s.place, { method: s.method, asr: s.asr, adjust: s.adjust }), p = PRAYERS.find((x) => x.id === t.next.id); if (!p) return;
    const before = PRAYERS.map((x) => t.times[x.id]).filter((m) => m <= t.nowMin).pop() ?? t.times.isha - 1440, part = Math.max(0.02, Math.min(1, (t.nowMin - before) / Math.max(1, t.nowMin + t.next.inMin - before)));
    box.replaceChildren(h("a", { class: "hh-pray", href: "/deen", "data-link": "" }, h("span", { class: "hh-ring", style: { "--part": part.toFixed(3) }, "aria-hidden": "true" }, icon("crescent")), h("span", null, h("small", null, `${p.name} at ${fmtTime(t.next.at, s.h24)}`), h("b", null, countdown(t.next.inMin)), h("small", null, s.place.label || ""))));
  };
  draw(); z = setInterval(draw, 30000);
}

/** The last seven days of study as dots, and the days in a row. */
export function week(d) {
  const L = (d.heat || []).slice(-7); if (L.length < 7) return null; const n = d.streak?.current ?? d.streak?.days ?? 0;
  return h("div", { class: "hh-week", role: "img", "aria-label": `Studied on ${L.filter((x) => x.xp > 0).length} of the last 7 days${n > 1 ? `, ${n} days in a row` : ""}` }, L.map((x, i) => h("span", { class: x.xp > 0 ? "on" : "", "data-today": i === 6 ? "" : null }, h("i", null, x.xp > 0 ? icon("check") : null), new Date(`${x.day}T12:00`).toLocaleDateString(undefined, { weekday: "narrow" }))));
}
