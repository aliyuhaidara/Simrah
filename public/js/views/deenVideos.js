import { api } from "../api.js";
import { state } from "../main.js";
import { confirmDialog, h, icon, scene, toast } from "../ui.js";
import { FACULTIES, STAGES, facultyById } from "../deen/faculties.js";
import { deenData, deenHead } from "./deen.js";
import { mediaPlayer } from "../mediaPlayer.js";

/*
 * v1.51 Islamic videos. The administrator adds YouTube or Vimeo links (or links to video files); Simrah sorts each into
 * a subject of Deen Academy with a topic, a summary and tags. Learners browse by subject, search, and watch in the app.
 */
const stageName = (n) => STAGES.find((s) => s.n === n)?.title || "";

/** A video as a card: its picture (or the subject's colour), title, channel and subject. */
export function videoCard(v) {
  const f = facultyById(v.subject);
  return h("a", { class: `dn-video tone-${f?.tone || "emerald"}` + (v.watched ? " watched" : ""), href: `/deen/videos/${v.id}`, "data-link": "" },
    h("span", { class: "dn-video-pic" }, v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("i", null, icon(f?.ic || "play")),
      h("b", { class: "dn-video-play" }, icon("play")), v.saved ? h("small", { class: "vh-saved" }, v.saved.audio ? "240p · MP3" : "240p") : null, v.watched ? h("small", { class: "dn-video-seen" }, icon("check"), "Watched") : null),
    h("span", { class: "dn-video-text" },
      h("b", null, v.title),
      h("small", null, [v.speaker || v.channel, v.topic].filter(Boolean).join(" · ") || f?.title || "")));
}

export async function deenVideos({ main, setTitle, query }) {
  setTitle("Deen Academy videos", "/deen");
  main.className = "main deen-main";
  await deenData().catch(() => ({}));
  const f = { subject: query.get("subject") || "", q: query.get("q") || "" };
  const grid = h("div", { class: "dn-videos" });
  const chips = h("div", { class: "chips dn-video-chips" });
  const search = h("input", { type: "search", class: "input", placeholder: "Search the videos: a topic, a speaker…", value: f.q, "aria-label": "Search the videos" });
  let timer = 0;
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { f.q = search.value.trim(); load(); }, 300); });
  const load = async () => {
    const d = await api.get(`/api/deen/videos?subject=${encodeURIComponent(f.subject)}&q=${encodeURIComponent(f.q)}`).catch((e) => ({ error: e }));
    if (d.error) return grid.replaceChildren(h("p", { class: "muted" }, d.error.message));
    history.replaceState(history.state, "", `/deen/videos${f.subject || f.q ? `?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}` : ""}`);
    chips.replaceChildren(
      h("button", { type: "button", class: "chip" + (!f.subject ? " on" : ""), onclick: () => { f.subject = ""; load(); } }, `All ${d.total}`),
      ...d.subjects.map((s) => h("button", { type: "button", class: "chip" + (f.subject === s.id ? " on" : ""), onclick: () => { f.subject = f.subject === s.id ? "" : s.id; load(); } }, icon(s.ic), `${s.title.split(":")[0]} ${s.count}`)));
    if (!d.total) return grid.replaceChildren(h("div", { class: "empty" }, scene("empty"), h("h3", null, "No videos yet"), h("p", { class: "muted" }, state.user?.role === "admin" ? "Add YouTube links in Administration → My Deen → Islamic videos." : "Videos of lectures and lessons will appear here soon, in sha Allah.")));
    if (!d.videos.length) return grid.replaceChildren(h("p", { class: "muted center" }, "No videos match. Try another word or subject."));
    // All subjects: a shelf per subject; one subject or a search: one grid.
    if (!f.subject && !f.q) {
      grid.replaceChildren(...FACULTIES.map((fc) => {
        const vs = d.videos.filter((v) => v.subject === fc.id);
        return vs.length ? h("section", { class: "dn-video-shelf" }, h("h3", { class: "dn-video-shelf-head" }, icon(fc.ic), h("span", null, fc.title), h("small", null, String(vs.length))), h("div", { class: "dn-video-row" }, vs.slice(0, 12).map(videoCard))) : null;
      }).filter(Boolean));
    } else grid.replaceChildren(h("div", { class: "dn-video-grid" }, d.videos.map(videoCard)));
  };
  main.replaceChildren(
    deenHead("Deen Academy videos", "Lectures and lessons for every subject, book and academy, chosen by the school. Each video also shows on its own lesson.", "play"),
    h("div", { class: "dn-video-tools" }, search, state.user?.role === "admin" ? h("a", { class: "btn soft small", href: "/admin/deen/videos", "data-link": "" }, icon("plus"), "Add videos") : null),
    chips, grid);
  load();
}

/* ---------- v2.22 sharing a video ---------- */
/** The video's own address in Simrah (APP_ORIGIN when the server knows it, else this page's origin). */
export function videoLink(v) {
  const origin = /^https?:\/\//.test(state.config?.origin || "") ? state.config.origin : location.origin;
  return `${origin.replace(/\/$/, "")}/deen/videos/${encodeURIComponent(v.id)}`;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older phones */ }
  try {
    const ta = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
    ta.style.cssText = "position:fixed;top:-1000px;opacity:0";
    document.body.append(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch { return false; }
}
const logShare = (v, how) => api.post("/api/events", { kind: "deen.share", detail: { what: "video", id: v.id, title: v.title, how } }, { noOffline: true }).catch(() => {});
function shareVideoButton(v) {
  const b = h("button", { class: "btn small", type: "button" }, icon("share"), "Share");
  b.addEventListener("click", async () => {
    const url = videoLink(v);
    const text = `${v.title}${v.speaker ? ` · ${v.speaker}` : ""}\n${v.summary ? v.summary.slice(0, 200) + "\n" : ""}`;
    b.disabled = true;
    try {
      // Phones: the system share sheet (WhatsApp, Telegram, X, Facebook…).
      const coarse = matchMedia?.("(pointer: coarse)").matches;
      if (navigator.share && (coarse || !navigator.clipboard) && (!navigator.canShare || navigator.canShare({ url }))) {
        try { await navigator.share({ title: v.title, text, url }); logShare(v, "native"); return; }
        catch (e) { if (e?.name === "AbortError") return; /* fall through to the share hub */ }
      }
      // Computers and browsers without native sharing: the share hub (WhatsApp, Telegram, X, Facebook, email, copy).
      try {
        const { openShare } = await import("../shareHub.js");
        await openShare({ title: "Share this video", text, url, design: false });
        logShare(v, "hub");
      } catch {
        if (await copyText(url)) { toast("Link copied. Paste it in any chat."); logShare(v, "copy"); }
        else toast(`Couldn't share on this device. The link is ${url}`);
      }
    } finally { b.disabled = false; }
  });
  return b;
}
function copyVideoLink(v) {
  const b = h("button", { class: "btn ghost small", type: "button" }, icon("link"), "Copy link");
  b.addEventListener("click", async () => {
    const url = videoLink(v);
    if (await copyText(url)) { toast("Link copied. It opens this video and shows a preview in WhatsApp."); logShare(v, "copy"); }
    else toast(`Couldn't copy on this device. The link is ${url}`);
  });
  return b;
}
function reportVideo(v) {
  const b = h("button", { class: "btn ghost small dn-report", type: "button" }, icon("flag"), "Report");
  b.addEventListener("click", async () => {
    const reason = prompt("What's wrong with this video? (For example: broken, wrong subject, not suitable)");
    if (!reason || reason.trim().length < 3) return;
    try { await api.post("/api/events", { kind: "deen.report", detail: { what: "video", id: v.id, title: v.title, reason: reason.trim().slice(0, 300), url: videoLink(v) } }); toast("Thank you. The school will look at it."); b.disabled = true; }
    catch (e) { toast(e.message); }
  });
  return b;
}

export async function deenVideo({ main, setTitle, params }) {
  setTitle("Video", "/deen/videos");
  main.className = "main deen-main narrow";
  const r = await api.get(`/api/deen/videos/${encodeURIComponent(params.id)}`).catch((e) => ({ error: e }));
  if (r.error) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That video isn't there"), h("p", { class: "muted" }, r.error.message), h("a", { class: "btn soft", href: "/deen/videos", "data-link": "" }, "Islamic videos")));
  const v = r.video;
  const f = facultyById(v.subject);
  setTitle(v.title, "/deen/videos");
  // v1.54 Simrah's own player: her 240p copy and MP3 when she keeps them, else YouTube's player in the same frame.
  const markSeen = async () => { try { await api.post(`/api/deen/videos/${v.id}/watched`, {}); seenDone(); } catch { /* try the button */ } };
  const player = mediaPlayer(v, { onWatched: () => { if (!v.watched) markSeen(); } });
  const seenDone = () => { seen.disabled = true; seen.lastChild.textContent = "Watched"; v.watched = true; };
  const seen = h("button", { class: "btn soft small", type: "button", disabled: !!v.watched, onclick: async (e) => {
    try { await api.post(`/api/deen/videos/${v.id}/watched`, {}); e.currentTarget.disabled = true; e.currentTarget.lastChild.textContent = "Watched"; toast("Marked as watched. May Allah benefit you by it."); } catch (err) { toast(err.message); }
  } }, icon("check"), h("span", null, v.watched ? "Watched" : "I've watched it"));
  main.replaceChildren(
    player,
    h("section", { class: "dn-video-info" },
      h("h2", null, v.title),
      h("p", { class: "small muted" }, [v.speaker, v.channel && v.channel !== v.speaker ? v.channel : "", v.lang, v.stage ? `${stageName(v.stage)} level` : ""].filter(Boolean).join(" · ")),
      v.summary ? h("p", null, v.summary) : null,
      h("div", { class: "row", style: { gap: "6px", flexWrap: "wrap" } },
        f ? h("a", { class: `pill tone-${f.tone}`, href: `/deen/school/subject/${f.id}`, "data-link": "" }, icon(f.ic), f.title) : null,
        v.topic ? h("span", { class: "pill" }, v.topic) : null,
        ...v.tags.map((t) => h("a", { class: "pill", href: `/deen/videos?q=${encodeURIComponent(t)}`, "data-link": "" }, `#${t}`))),
      h("div", { class: "row dn-video-actions", style: { gap: "8px", marginTop: "10px", flexWrap: "wrap" } }, seen,
        // v2.22 Share sends the app's own deep link (it previews with the video's title, picture and player);
        // Copy link always works; "Open in YouTube" no longer pretends to be the share button.
        shareVideoButton(v), copyVideoLink(v),
        v.provider === "upload" ? null : h("a", { class: "btn ghost small", href: v.url, target: "_blank", rel: "noopener" }, icon("play"), v.provider === "youtube" ? "Open in YouTube" : v.provider === "vimeo" ? "Open in Vimeo" : "Open the file"),
        reportVideo(v),
        h("a", { class: "btn ghost small", href: `/deen/ask?q=${encodeURIComponent(`About the video "${v.title}": `)}`, "data-link": "" }, icon("chat"), `Ask ${state.config.assistantName}`))),
    r.related.length ? [h("h3", { class: "section-title" }, `More on ${f?.title || "this subject"}`), h("div", { class: "dn-video-grid" }, r.related.map(videoCard))] : null,
    h("p", { class: "tiny muted center" }, "Videos are chosen by the school from other sites. If one seems wrong, tell us from Help and support."));
}

/* ---------- Administration → My Deen → Islamic videos ---------- */
export async function adminDeenVideos({ main, setTitle, onCleanup }) {
  setTitle("Deen Academy videos", "/admin/deen");
  main.className = "main narrow";
  let d = await api.get("/api/admin/deen/videos");
  let show = "all";
  const links = h("textarea", { class: "input", rows: 4, placeholder: "Paste YouTube or Vimeo links (or https://…/video.mp4), one per line. Up to 50 at a time." });
  const subject = h("select", { class: "input" }, h("option", { value: "" }, `Let ${state.config.assistantName} choose the subject`), d.subjects.map((s) => h("option", { value: s.id }, s.title)));
  const note = h("input", { class: "input", placeholder: "A note for Simrah (optional): e.g. a series on the Maliki fiqh of prayer" });
  const list = h("div", { class: "stack" });
  const head = h("p", { class: "small muted" });
  let poll = 0;
  onCleanup(() => clearTimeout(poll));
  const refresh = async () => { d = await api.get("/api/admin/deen/videos"); draw(); };
  const draw = () => {
    head.textContent = `${d.counts.all} videos · ${d.counts.listed} listed${d.counts.flagged ? ` · ${d.counts.flagged} for you to check` : ""}${d.counts.sorting ? ` · ${d.counts.sorting} being sorted…` : ""}${d.ai ? "" : " · The AI is off, so videos are placed by their titles."}`;
    clearTimeout(poll);
    if (d.counts.sorting) poll = setTimeout(refresh, 3000);
    const vs = d.videos.filter((v) => show === "all" || (show === "flagged" ? v.note : show === "hidden" ? v.status === "hidden" : v.subject === show));
    list.replaceChildren(...(vs.length ? vs.map(row) : [h("p", { class: "muted" }, d.counts.all ? "No videos here." : "No videos yet. Paste some links above.")]));
  };
  const row = (v) => {
    const el = h("article", { class: "card flat dn-vadmin" + (v.status === "hidden" ? " hidden" : "") });
    const sel = h("select", { class: "input small" }, d.subjects.map((s) => h("option", { value: s.id, selected: s.id === v.subject }, s.title)));
    const stage = h("select", { class: "input small" }, STAGES.map((s) => h("option", { value: s.n, selected: s.n === v.stage }, s.title)));
    const title = h("input", { class: "input", value: v.title });
    const topic = h("input", { class: "input", value: v.topic, placeholder: "Topic" });
    const summary = h("textarea", { class: "input", rows: 2, placeholder: "Summary" }, v.summary);
    const tags = h("input", { class: "input", value: v.tags.join(", "), placeholder: "Tags, separated by commas" });
    const speaker = h("input", { class: "input", value: v.speaker, placeholder: "Speaker" });
    const lang = h("select", { class: "input small" }, h("option", { value: "" }, "Language"), d.langs.map((l) => h("option", { value: l, selected: l === v.lang }, l)));
    const save = async (patch) => {
      try { const r = await api.put(`/api/admin/deen/videos/${v.id}`, patch); Object.assign(v, r.video); toast("Saved"); draw(); } catch (e) { toast(e.message); }
    };
    el.append(
      h("div", { class: "dn-vadmin-top" },
        h("span", { class: "dn-vadmin-pic" }, v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : icon("play")),
        h("div", { class: "grow" },
          h("b", null, v.sorting ? "Sorting…" : v.title),
          h("small", null, [v.channel, v.provider, `${v.views} watched`, v.sortedBy === "ai" ? `sorted by ${state.config.assistantName}` : v.sortedBy === "admin" ? "sorted by you" : "placed by its title"].filter(Boolean).join(" · ")),
          v.note ? h("p", { class: "dn-vadmin-flag" }, icon("flag"), " ", v.note) : null,
          h("span", { class: "pill" + (v.status === "listed" ? " good" : "") }, v.status === "listed" ? "Listed" : "Hidden"))),
      h("details", null, h("summary", null, "Edit"),
        h("div", { class: "stack" },
          h("label", { class: "field" }, h("span", null, "Title"), title),
          h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } }, sel, stage, lang),
          topic, summary, tags, speaker,
          h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
            h("button", { class: "btn small", type: "button", onclick: () => save({ title: title.value, subject: sel.value, stage: Number(stage.value), topic: topic.value, summary: summary.value, tags: tags.value, speaker: speaker.value, lang: lang.value }) }, icon("check"), "Save"),
            h("button", { class: "btn small soft", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { await api.post(`/api/admin/deen/videos/${v.id}/sort`, {}); toast("Sorted again"); await refresh(); } catch (err) { toast(err.message); e.currentTarget.disabled = false; } } }, icon("sparkle"), `${state.config.assistantName}, sort it again`),
            h("button", { class: "btn small ghost", type: "button", onclick: () => save({ status: v.status === "listed" ? "hidden" : "listed" }) }, icon(v.status === "listed" ? "eyeoff" : "eye"), v.status === "listed" ? "Hide" : "List"),
            h("button", { class: "btn small ghost", type: "button", onclick: () => save({ ord: v.ord + 1000 }) }, icon("up"), "Move to the top"),
            h("a", { class: "btn small ghost", href: `/deen/videos/${v.id}`, "data-link": "" }, icon("play"), "Watch"),
            h("button", { class: "btn small ghost danger", type: "button", onclick: async () => {
              if (!(await confirmDialog("Remove this video?", `“${v.title}” will be taken out of My Deen.`, "Remove", true))) return;
              try { await api.del(`/api/admin/deen/videos/${v.id}`); await refresh(); } catch (e) { toast(e.message); }
            } }, icon("trash"), "Remove")))));
    return el;
  };
  const filters = h("div", { class: "chips" });
  const drawFilters = () => filters.replaceChildren(...[["all", "All"], ["flagged", "To check"], ["hidden", "Hidden"], ...d.subjects.map((s) => [s.id, s.title.split(":")[0]])]
    .map(([id, label]) => h("button", { type: "button", class: "chip" + (show === id ? " on" : ""), onclick: () => { show = id; drawFilters(); draw(); } }, label)));
  const add = h("button", { class: "btn", type: "button", onclick: async () => {
    add.disabled = true;
    try {
      const r = await api.post("/api/admin/deen/videos", { links: links.value, subject: subject.value, note: note.value });
      toast(`${r.added} added${r.skipped.length ? `, ${r.skipped.length} skipped (${r.skipped.map((x) => x.why).filter((x, i, a) => a.indexOf(x) === i).join("; ")})` : ""}.`);
      if (r.added) links.value = "";
      await refresh();
    } catch (e) { toast(e.message); }
    add.disabled = false;
  } }, icon("plus"), "Add the videos");
  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("play", "page-ico"), "Islamic videos"),
    h("p", { class: "lead" }, `Add lectures and lessons from YouTube or Vimeo. ${state.config.assistantName} reads each video's title and channel and places it in a subject of Deen Academy, with a topic, a summary, tags, the speaker and the level. Change anything, hide a video, or remove it.`),
    h("section", { class: "card stack" }, links, h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } }, subject, note), add),
    h("a", { class: "btn ghost small", href: "/deen/videos", "data-link": "" }, icon("eye"), "See the videos as learners do"),
    head, filters, list);
  drawFilters();
  draw();
}
