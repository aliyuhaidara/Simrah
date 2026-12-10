// Interactive lesson steps. Each builder returns a DOM node; `ctx` gives access to the player (Continue button, activity, topic).
import { api } from "../api.js";
import { h, icon, md, mdEl, speak, toast } from "../ui.js";
import { questionView } from "./question.js";

const shuffled = (a) => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const kicker = (text, ic) => h("div", { class: "bite-kicker" }, ic ? icon(ic) : null, text);

export const BITES = {
  intro: (b) => h("div", { class: "bite-hero" },
    kicker("New lesson", "sparkle"), h("h3", null, b.title), mdEl(b.body || ""),
    b.minutes ? h("p", { class: "muted small" }, b.minutes >= 8 ? `About ${b.minutes} minutes · read at your own pace, with quick checks along the way` : `About ${b.minutes} minutes · a few short steps`) : null),

  why: (b) => h("div", { class: "bite-card why" }, kicker("Why this matters", "bulb"), h("p", { class: "lead-text" }, b.body)),

  learn: (b) => {
    let body = b.body;
    if (b.highlight && body.includes(b.highlight)) body = body.replace(b.highlight, `==${b.highlight}==`);
    return h("div", null, kicker(b.title || "Learn", "book"), mdEl(body),
      h("button", { class: "btn ghost small", onclick: () => speak(b.body) }, icon("speaker"), "Read to me"));
  },

  // Think first, learn second: a curiosity question before the explanation.
  predict: (b, ctx) => {
    ctx.lock();
    const wrap = h("div", { class: "question" }, kicker("Think first", "compass"), h("h3", null, b.question), h("p", { class: "muted small" }, "No pressure — a guess is fine. Reasoning it out is what makes the next step stick."));
    const box = h("div", { class: "options" });
    b.options.forEach((o, i) => {
      const btn = h("button", { class: "option" }, h("span", { class: "key" }, "ABCD"[i]), h("span", { class: "label" }, o));
      btn.addEventListener("click", () => {
        box.querySelectorAll(".option").forEach((x, j) => { x.disabled = true; if (j === b.answer) x.classList.add("right"); else if (x === btn) x.classList.add("wrong"); });
        wrap.append(h("div", { class: "feedback " + (i === b.answer ? "good" : "bad") },
          h("h4", null, i === b.answer ? "Good instinct!" : "Interesting — here's the thing:"), b.reveal ? mdEl(b.reveal, "prose small") : null));
        ctx.unlock();
      });
      box.append(btn);
    });
    wrap.append(box);
    return wrap;
  },

  realworld: (b) => h("div", { class: "bite-card real" }, kicker("In real life", "globe"), h("h3", null, b.title),
    mdEl(b.scenario), b.insight ? h("div", { class: "insight" }, icon("bulb"), h("span", null, b.insight)) : null),

  analogy: (b) => h("div", null, kicker("Make it click", "sparkle"), h("h3", null, b.title), h("div", { class: "callout analogy" }, mdEl(b.body))),

  // Put the steps in order by tapping them one after another.
  order: (b, ctx) => {
    ctx.lock();
    const correct = b.steps;
    const items = shuffled(correct.map((text, i) => ({ text, i })));
    let want = 0, misses = 0;
    const slots = h("ol", { class: "order-done" });
    const pool = h("div", { class: "order-pool" });
    const hint = h("p", { class: "muted small" }, "Tap the steps in the order they happen.");
    const finish = () => {
      pool.remove();
      hint.textContent = "Nicely sequenced.";
      ctx.unlock();
    };
    const place = (item, btn) => {
      slots.append(h("li", { class: "pop" }, item.text));
      btn.remove();
      want++;
      if (want === correct.length) finish();
    };
    items.forEach((item) => {
      const btn = h("button", { class: "chip big-chip" }, item.text);
      btn.addEventListener("click", () => {
        if (item.i === want) return place(item, btn);
        btn.classList.remove("shake");
        void btn.offsetWidth;
        btn.classList.add("shake");
        if (++misses >= 3) { hint.textContent = "Here's the order:"; items.filter((x) => x.i >= want).sort((a, b2) => a.i - b2.i).forEach((x) => slots.append(h("li", { class: "pop" }, x.text))); finish(); }
      });
      pool.append(btn);
    });
    return h("div", null, kicker("Put it in order", "layers"), h("h3", null, b.prompt), hint, slots, pool);
  },

  // Match each term to its meaning.
  match: (b, ctx) => {
    ctx.lock();
    const pairs = b.pairs;
    let picked = null, done = 0;
    const left = h("div", { class: "match-col" });
    const right = h("div", { class: "match-col" });
    const mk = (kind, i, text) => {
      const btn = h("button", { class: "match-item " + kind, "data-i": i }, text);
      btn.addEventListener("click", () => {
        if (btn.classList.contains("done")) return;
        if (!picked || picked.kind === kind) {
          picked?.btn.classList.remove("sel");
          picked = { kind, i, btn };
          btn.classList.add("sel");
          return;
        }
        const ok = picked.i === i;
        const other = picked.btn;
        if (ok) {
          [btn, other].forEach((x) => { x.classList.remove("sel"); x.classList.add("done"); });
          picked = null;
          if (++done === pairs.length) { ctx.unlock(); ctx.cheer?.(); }
        } else {
          [btn, other].forEach((x) => { x.classList.add("shake"); setTimeout(() => x.classList.remove("shake", "sel"), 400); });
          picked = null;
        }
      });
      return btn;
    };
    shuffled(pairs.map((p, i) => ({ i, t: p.term }))).forEach((x) => left.append(mk("term", x.i, x.t)));
    shuffled(pairs.map((p, i) => ({ i, t: clip(p.definition, 120) }))).forEach((x) => right.append(mk("def", x.i, x.t)));
    return h("div", null, kicker("Match them up", "puzzle"), h("h3", null, "Which meaning goes with which word?"), h("p", { class: "muted small" }, "Tap a word, then its meaning."), h("div", { class: "match" }, left, right));
  },

  terms: (b) => h("div", null, kicker("Words to know", "book"), h("h3", null, "Can you explain each one?"),
    h("p", { class: "muted small" }, "Say the meaning in your own words, then tap to check."),
    h("div", { class: "terms" }, b.terms.map((x) => h("details", { class: "term" }, h("summary", null, x.term), h("p", null, x.definition + "."))))),

  check: (b, ctx) => {
    ctx.lock();
    return h("div", null, kicker("Quick check", "target"), questionView(b.question, {
      submit: (answer) => api.post("/api/check", { questionId: b.question.id, answer }),
      onDone: (r) => { ctx.checked(r); ctx.unlock(); },
    }));
  },

  // A scenario you have never seen: use the idea, don't recall it.
  apply: (b, ctx) => {
    ctx.lock();
    return h("div", { class: "bite-card apply" }, kicker("Now you try it", "target"), questionView(b.question, {
      submit: (answer) => api.post("/api/check", { questionId: b.question.id, answer }),
      onDone: (r) => { ctx.checked(r); ctx.unlock(); },
    }));
  },

  traps: (b) => h("div", null, kicker("Common traps", "flag"), h("h3", null, "Spot the mix-up"),
    h("p", { class: "muted small" }, "Tap each one to see what's really true."),
    h("div", { class: "traps" }, b.traps.map((t) => h("details", { class: "trap" }, h("summary", null, icon("x"), h("span", null, t.myth)), h("p", null, icon("check"), t.truth))))),

  // Content the tutor added on top of the upload, clearly labelled.
  beyond: (b) => h("div", { class: "bite-card beyond" },
    h("span", { class: "badge-added" }, icon("wand"), "Added by your tutor — not in your notes"),
    h("h3", null, b.title), mdEl(b.body), b.why ? h("p", { class: "muted small" }, b.why) : null),

  teachback: (b, ctx) => {
    ctx.lock(true);
    const text = h("textarea", { class: "input", rows: 5, placeholder: "Write it the way you'd say it out loud…", maxlength: 1500 });
    const go = h("button", { class: "btn" }, icon("sparkle"), "Check my explanation");
    const out = h("div");
    go.addEventListener("click", async () => {
      if (text.value.trim().split(/\s+/).length < 5) return toast("Write a few sentences first.");
      go.disabled = true;
      out.replaceChildren(h("div", { class: "typing" }, h("span"), h("span"), h("span")));
      try {
        const r = await api.post(`/api/topics/${ctx.topic.id}/teachback`, { answer: text.value });
        ctx.addXp(r.xp);
        text.disabled = true;
        go.remove();
        out.replaceChildren(h("div", { class: "feedback " + (r.score >= 2 ? "good" : "bad") },
          h("div", { class: "stars", "aria-label": `${r.score} out of 3` }, [1, 2, 3].map((n) => h("span", { class: n <= r.score ? "on" : "" }, icon("star")))),
          h("p", null, r.feedback),
          r.got?.length ? h("p", { class: "small" }, h("b", null, "You got: "), r.got.join(" · ")) : null,
          r.missed?.length ? h("p", { class: "small" }, h("b", null, "Still missing: "), r.missed.join(" · ")) : null,
          r.modelAnswer ? h("details", null, h("summary", null, "See a model explanation"), mdEl(r.modelAnswer, "prose small")) : null));
        ctx.unlock();
      } catch (e) {
        go.disabled = false;
        out.replaceChildren(h("p", { class: "form-error" }, e.message));
      }
    });
    const skip = h("button", { class: "btn ghost small", onclick: () => ctx.unlock() }, "Skip for now");
    return h("div", null, kicker("Teach it back", "pencil"), h("h3", null, b.prompt),
      h("p", { class: "muted small" }, "If you can explain it simply, you understand it. Your own words matter more than perfect ones."),
      text, h("div", { class: "row", style: { marginTop: "10px", gap: "8px" } }, go, skip), out);
  },

  recap: (b) => h("div", null, kicker("Recap", "check"), h("h3", null, "Remember these"),
    h("ul", { class: "prose" }, (b.points || []).map((p) => h("li", { html: md(p).replace(/^<p>|<\/p>$/g, "") })))),

  // Teaching someone else is the strongest way to lock it in.
  share: (b, ctx) => {
    const send = h("button", { class: "btn" }, icon("share"), "Share with someone");
    const copy = h("button", { class: "btn soft" }, icon("copy"), "Copy");
    const reward = () => api.post(`/api/topics/${ctx.topic.id}/shared`).then((r) => ctx.addXp(r.xp)).catch(() => {});
    send.addEventListener("click", async () => {
      try {
        if (navigator.share) await navigator.share({ text: b.text });
        else { await navigator.clipboard.writeText(b.text); toast("Copied — paste it into a message"); }
        reward();
      } catch { /* cancelled */ }
    });
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.text); toast("Copied"); reward(); } catch { toast("Couldn't copy — select the text instead"); }
    });
    return h("div", { class: "bite-card share" }, kicker("Pass it on", "heart"), h("h3", null, "Teach someone this today"),
      h("p", { class: "muted small" }, "Explaining it to a friend, sibling or colleague is the best way to lock it in — and you help them too."),
      h("div", { class: "share-text" }, b.text), h("div", { class: "row wrap", style: { gap: "8px" } }, send, copy));
  },
};
