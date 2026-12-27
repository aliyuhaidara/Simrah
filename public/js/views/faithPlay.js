// v2.92 Bible games: five quick ones, made from the Bible itself, with the best score kept.
import { api } from "../api.js";
import { go } from "../main.js";
import { confetti, h, icon } from "../ui.js";
import { MEMORY, QUIZ, SAID, TIMELINE } from "../faith/play.js";
import { BOOKS } from "../faith/books.js";
import { btn, lastData, link, loading, logDay, mySettings, page, refLink, row, setLocal, trouble } from "./faith.js";

const mix = (a) => { const l = [...a]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const words = async (refs) => (await api.get(`/api/faith/verses?v=${mySettings().version === "web" ? "web" : "kjv"}&refs=${encodeURIComponent(refs.join("|"))}`, { quiet: true })).verses;
const GAMES = [["quiz", "Bible quiz", "10 questions, getting harder. 20 seconds each", "bulb"], ["said", "Who said it?", "Hear the words, name the speaker", "chat"], ["blanks", "Fill the verse", "Put the missing word back", "pencil"], ["order", "What came first?", "Put the story in order", "map"], ["books", "Books in order", "Which book comes next?", "book"]];
export async function faithPlay(ctx) {
  const main = page(ctx, "Bible games", "/faith/learn"), best = lastData()?.best || {};
  main.replaceChildren(h("h1", null, "Bible games"), h("p", { class: "muted" }, "Two minutes each. Play alone, or read the questions out at fellowship."), ...GAMES.map(([id, t, s, ic]) => row(`/faith/play/${id}`, ic, t, best[id] ? `${s}. Your best: ${best[id]}` : s)));
}
export async function faithGame(ctx) {
  const g = GAMES.find((x) => x[0] === ctx.params.game); if (!g) return go("/faith/play", { replace: true }); const main = page(ctx, g[1], "/faith/play", "fa-game"); main.replaceChildren(loading()); let timer = 0; ctx.onCleanup?.(() => clearInterval(timer));
  const over = (score, outOf) => {
    clearInterval(timer); const before = lastData()?.best?.[g[0]] || 0; logDay({ learn: true }); api.post(`/api/faith/games/${g[0]}`, { score }, { noOffline: true }).then((r) => setLocal({ best: r.best })).catch(() => {}); if (score > before && score) confetti();
    main.replaceChildren(h("div", { class: "fa-card fa-done" }, icon("trophy"), h("h1", null, `${score} of ${outOf}`), h("p", null, score > before ? "Your best yet!" : score === outOf ? "Perfect again." : `Your best is ${before}.`), h("div", { class: "fa-btns" }, btn("Play again", "refresh", () => faithGame(ctx), ""), link("/faith/play", "Other games", "puzzle"))));
  };
  /** Questions one after another: { head, body, opts, right, after }. */
  const rounds = (qs, secs = 0) => {
    let i = 0, score = 0; const show = () => {
      if (i >= qs.length) return over(score, qs.length); const q = qs[i]; let left = secs, answered = false; const bar = secs ? h("progress", { max: secs, value: secs, "aria-label": "Time left" }) : null, after = h("div", { class: "fa-after", role: "status" });
      const pick = (t, el) => { if (answered) return; answered = true; clearInterval(timer); const ok = t === q.right; if (ok) score++; opts.forEach((o) => { o.disabled = true; if (o.dataset.t === q.right) o.classList.add("good"); }); if (el && !ok) el.classList.add("bad"); navigator.vibrate?.(ok ? 30 : [40, 40, 40]); after.replaceChildren(h("p", null, ok ? "Right! " : t === null ? "Time's up. " : "Not this time. ", q.ref ? refLink(q.ref) : null), btn(i + 1 < qs.length ? "Next" : "Finish", "next", () => { i++; show(); }, "")); after.querySelector("button").focus({ preventScroll: true }); };
      const opts = mix(q.opts).map((t) => { const b = h("button", { type: "button", class: "fa-opt", onclick: () => pick(t, b) }, t); b.dataset.t = t; return b; });
      main.replaceChildren(h("div", { class: "fa-score" }, h("span", null, `${i + 1} of ${qs.length}`), h("b", null, `${score} right`)), bar, h("p", { class: "fa-kick" }, q.head || ""), q.body, h("div", { class: "fa-opts" }, opts), after);
      clearInterval(timer); if (secs) timer = setInterval(() => { if (!main.contains(bar)) return clearInterval(timer); bar.value = --left; if (left <= 0) pick(null, null); }, 1000);
    }; show();
  };
  try {
    if (g[0] === "quiz") return rounds([1, 1, 1, 1, 2, 2, 2, 3, 3, 3].reduce((l, lv) => { const q = mix(QUIZ.filter((x) => x.level === lv && !l.includes(x)))[0]; return [...l, q]; }, []).map((q) => ({ head: ["", "Warm up", "Getting harder", "For scholars"][q.level], body: h("h1", null, q.q), opts: [q.a, ...q.w], right: q.a, ref: q.ref })), 20);
    if (g[0] === "said") { const set = mix(SAID).slice(0, 8), vs = await words(set.map((s) => s[1])); if (!main.isConnected) return; return rounds(set.map(([who, ref], i) => { const m = /[“"‘](.+)$/s.exec(vs[i].text), name = who.split(/[ ,]/)[0]; let t = (m ? m[1] : vs[i].text).replace(/[”"’]+\s*$/, ""); t = t.replace(new RegExp(`^.*?\\b${name}\\b[^,:]*[,:]\\s*`, "i"), ""); return { head: "Who said this?", body: h("blockquote", { class: "fa-big" }, t), opts: [who, ...mix(SAID.map((s) => s[0]).filter((x) => x !== who)).slice(0, 3)], right: who, ref }; })); }
    if (g[0] === "blanks") { const vs = await words(mix(MEMORY).slice(0, 8)); if (!main.isConnected) return; const pool = [...new Set(vs.flatMap((v) => v.text.toLowerCase().match(/[a-z]{5,}/g) || []))]; return rounds(vs.map((v) => { const c = [...new Set(v.text.match(/\b[a-zA-Z]{5,}\b/g) || v.text.match(/\b[a-zA-Z]{3,}\b/g))], w = mix(c)[0], right = w.toLowerCase(), [a, b] = [v.text.slice(0, v.text.indexOf(w)), v.text.slice(v.text.indexOf(w) + w.length)]; return { head: v.ref, body: h("blockquote", { class: "fa-big" }, a, h("u", null, "\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0"), b), opts: [right, ...mix(pool.filter((x) => x !== right && !v.text.toLowerCase().includes(x))).slice(0, 3)], right, ref: v.ref }; })); }
    if (g[0] === "books") return rounds(mix(BOOKS.slice(0, -1)).slice(0, 10).map((b) => { const right = BOOKS[b.i + 1].name, near = BOOKS.filter((x) => Math.abs(x.i - b.i) < 6 && x.name !== right && x !== b).map((x) => x.name); return { head: b.nt ? "New Testament" : "Old Testament", body: h("h1", null, `What comes after ${b.name}?`), opts: [right, ...mix(near).slice(0, 3)], right }; }));
    const step = Math.floor(Math.random() * 3), set = TIMELINE.filter((_, i) => i % 3 === step).slice(0, 6), left = mix(set); let n = 0, slips = 0; const out = h("ol", { class: "fa-line" }), box = h("div", { class: "fa-opts" }), say1 = h("p", { class: "fa-kick", role: "status" }, "Tap what happened first.");
    box.append(...left.map((x) => { const b = h("button", { type: "button", class: "fa-opt", onclick: () => { if (x === set[n]) { n++; b.remove(); out.append(h("li", null, h("small", null, x[1]), h("b", null, x[0]))); say1.textContent = n < set.length ? "Yes. What came next?" : "Done!"; if (n === set.length) setTimeout(() => over(Math.max(0, set.length - slips), set.length), 900); } else { slips++; b.classList.add("bad"); setTimeout(() => b.classList.remove("bad"), 500); say1.textContent = "Something came before that."; } } }, x[0]); return b; }));
    main.replaceChildren(h("h1", null, "What came first?"), say1, out, box);
  } catch (e) { main.replaceChildren(trouble(e, () => faithGame(ctx))); }
}
