import { api } from "../api.js";
import { state } from "../main.js";
import { confirmDialog, h, icon, toast } from "../ui.js";
import { STAGES } from "../deen/faculties.js";

/*
 * v1.54 Administration → Videos: one page for My Deen's Islamic videos, the School hub's subjects and the university
 * courses. Add single links, whole YouTube channels or playlists (looked at again each day), video files, or let
 * Simrah search and suggest; approve her suggestions; and tick "I own this or have the owner's permission" to let
 * Simrah keep her own low-data copies (240p video and MP3) on the server.
 */
const SCOPES = [["deen", "Deen Academy", "crescent"], ["school", "School hub", "school"], ["uni", "University courses", "cap"], ["cert", "Certifications & courses", "award"], ["faith", "My Faith", "cross"]];
const copyWords = { queued: "Waiting to be made", working: "Being made", ready: "Saved: 240p and MP3", failed: "Couldn't be made" };

export async function adminVideos({ main, setTitle, query, onCleanup }) {
  const scope = SCOPES.some(([s]) => s === query.get("scope")) ? query.get("scope") : "deen";
  const linkedLessonTitle = query.get("topic") || "";
  setTitle("Videos", location.pathname.startsWith("/admin/library/") ? "/admin/library" : "/admin");
  main.className = "main narrow";
  let d = await api.get(`/api/admin/videos?scope=${scope}`);
  const who = state.config.assistantName;
  let show = query.get("subject") ? "subject" : "all", subjectFilter = query.get("subject") || "", trackFilter = query.get("track") || "";
  let poll = 0;
  onCleanup(() => clearTimeout(poll));
  const refresh = async () => { try { d = await api.get(`/api/admin/videos?scope=${scope}`); draw(); } catch { /* next time */ } };

  const encodeSubject = (id, track = "") => scope === "school" ? `${id}::${track || "secondary"}` : id;
  const decodeSubject = (value) => { const [subject, track = ""] = String(value || "").split("::"); return { subject, track: scope === "school" ? track : "" }; };
  if (scope === "school" && subjectFilter && !subjectFilter.includes("::")) subjectFilter = encodeSubject(subjectFilter, trackFilter || "secondary");
  const subjectSelect = (value = "", { any = "" } = {}) => {
    const groups = new Map();
    for (const s of d.subjects) { const g = s.group || ""; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s); }
    return h("select", { class: "input" }, any ? h("option", { value: "" }, any) : h("option", { value: "", disabled: true, selected: !value }, scope === "uni" ? "Choose the university course" : "Choose the subject"),
      [...groups].map(([g, ss]) => (g ? h("optgroup", { label: g }, ss.map((s) => { const val = encodeSubject(s.id, s.track); return h("option", { value: val, selected: val === value }, s.title); })) : ss.map((s) => { const val = encodeSubject(s.id, s.track); return h("option", { value: val, selected: val === value }, s.title); }))));
  };
  // v2.14 the lesson a video belongs to. It shows on that lesson's page; "automatic" lets Simrah match the video's title.
  const lessonPick = (subjSel, current = "") => {
    const first = () => h("option", { value: "" }, "Lesson: Simrah picks it (recommended)");
    const sel = h("select", { class: "input" }, first());
    const load = async () => {
      sel.replaceChildren(first());
      const { subject, track } = decodeSubject(subjSel.value);
      if (!subject) return;
      try {
        const r = await api.get(`/api/admin/videos/lessons?scope=${scope}&subject=${encodeURIComponent(subject)}&track=${encodeURIComponent(track)}`);
        for (const l of r.lessons) sel.append(h("option", { value: l.key, selected: l.key === current }, l.title));
        if (current && !r.lessons.some((l) => l.key === current)) sel.append(h("option", { value: current, selected: true }, current));
      } catch { /* the lesson list is optional */ }
    };
    subjSel.addEventListener("change", load);
    load();
    return sel;
  };
  const permTick = (label = "I own these videos or have the owner's permission: let Simrah keep 240p and MP3 copies") => {
    const box = h("input", { type: "checkbox" });
    return { box, el: h("label", { class: "check-row small" }, box, h("span", null, label)) };
  };

  /* ---------- the server's tools ---------- */
  const toolsCard = () => {
    const t = d.tools;
    const line = (ok, text) => h("p", null, icon(ok ? "check" : "x"), h("span", null, text));
    return h("details", { class: "card flat vadm-tools", open: !t.ffmpeg },
      h("summary", null, h("b", null, "Low-data copies on this server"), " ", h("small", { class: "muted" }, t.ffmpeg ? `ready · ${d.diskMb} MB used` : "ffmpeg is missing")),
      line(t.ffmpeg, t.ffmpeg ? `ffmpeg works (${t.ffmpegVersion}). ${who} can make 240p videos${t.mp3 ? " and MP3s" : " (no MP3 encoder in this ffmpeg, so no MP3s)"}.`
        : "This server has no ffmpeg, so no 240p or MP3 copies can be made. Videos play in YouTube's own player until it is there. Install it with the button below (no cPanel needed), or ask your host to install ffmpeg."),
      line(t.ytdlp, t.ytdlp ? `yt-dlp works (${t.ytdlpVersion}): videos you have permission for can be fetched from YouTube and Vimeo.`
        : "yt-dlp isn't on this server, so YouTube videos can't be fetched for copies. Upload the video file instead (it is squeezed the same way), or install yt-dlp with the button below."),
      line(d.search.youtube, d.search.youtube ? "A YouTube API key is set: whole channels and playlists are read (up to the limit you choose), and searches use YouTube."
        : `No YouTube API key: only the latest 15 videos of a channel or playlist are read${d.search.web ? `, and ${who} searches the web instead` : ""}. Add a key in Keys & services → Videos.`),
      h("p", { class: "tiny muted" }, `Copies are made one at a time, so the server stays responsive. ${d.counts.copying ? `${d.counts.copying} waiting or being made now.` : ""}`),
      installBox(t),
      h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        h("a", { class: "btn ghost small", href: "/admin/services", "data-link": "" }, icon("key"), "Keys & services"),
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { d.tools = await api.get("/api/admin/videos/tools"); draw(); toast("Checked again."); } catch (e) { toast(e.message); } } }, icon("refresh"), "Check again"),
        d.counts.failed ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { const r = await api.post("/api/admin/videos/tools/retry", {}); toast(r.queued ? `${r.queued} cop${r.queued === 1 ? "y is" : "ies are"} being made again.` : "No copies were waiting for ffmpeg or yt-dlp."); await refresh(); } catch (e) { toast(e.message); } } }, icon("refresh"), "Try the failed copies again") : null));
  };

  /* v1.54.1 one button puts ffmpeg and yt-dlp in the data folder (no cPanel, no root); the manual steps are underneath */
  let installing = null;
  const installBox = (t) => {
    const missing = [!t.ffmpeg && "ffmpeg", !t.ytdlp && "yt-dlp"].filter(Boolean);
    if (!missing.length) return null;
    const box = h("div", { class: "vadm-install stack" });
    const status = h("p", { class: "small", role: "status" });
    const bar = h("div", { class: "dn-progress", hidden: true }, h("i", { style: { width: "0%" } }));
    const mb = (n) => `${Math.round(n / 1048576)} MB`;
    const show = (s) => {
      if (s.state === "working") {
        bar.hidden = false;
        bar.firstChild.style.width = s.total ? `${Math.min(100, Math.round((s.got / s.total) * 100))}%` : "8%";
        status.textContent = `${s.step || "Working…"}${s.got ? ` ${mb(s.got)}${s.total ? ` of ${mb(s.total)}` : ""}` : ""}`;
      } else { bar.hidden = true; status.textContent = ""; }
    };
    const watch = async () => {
      try {
        const s = await api.get("/api/admin/videos/tools/install");
        if (s.state === "working") { show(s); installing = setTimeout(watch, 2000); return; }
        installing = null;
        if (s.tools) d.tools = s.tools;
        if (s.state === "done") toast(`Installed ${s.done.join(" and ")}.${s.error ? ` ${s.error}` : ""}${s.tools?.ffmpeg ? " Copies waiting for ffmpeg are being made now." : ""}`);
        draw();
        if (s.error) { const el = tools.querySelector(".vadm-install-error"); if (el) { el.textContent = s.error; el.hidden = false; } }
      } catch (e) { installing = null; toast(e.message); btn.disabled = false; }
    };
    const btn = h("button", { class: "btn small", type: "button", onclick: async () => {
      btn.disabled = true;
      try { show(await api.post("/api/admin/videos/tools/install", { which: missing })); clearTimeout(installing); installing = setTimeout(watch, 1500); }
      catch (e) { toast(e.message); btn.disabled = false; }
    } }, icon("download"), `Install ${missing.join(" and ")} on this server (about ${missing.length === 2 ? "110" : missing[0] === "ffmpeg" ? "75" : "35"} MB)`);
    const urls = {
      ffmpeg: t.arch === "arm64" ? "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-arm64.gz" : "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-x64.gz",
      ytdlp: t.arch === "arm64" ? "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux_aarch64" : "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux",
    };
    const cmd = `mkdir -p "${t.binDir}" && cd "${t.binDir}" && curl -L -o ffmpeg.gz ${urls.ffmpeg} && gunzip -f ffmpeg.gz && chmod 755 ffmpeg && curl -L -o yt-dlp ${urls.ytdlp} && chmod 755 yt-dlp && ./ffmpeg -version | head -1 && ./yt-dlp --version`;
    const code = h("pre", { class: "vadm-cmd" }, cmd);
    box.append(
      t.installable ? h("p", { class: "small" }, `${who} can download ready-made copies into the data folder and use them. Nothing is installed on the server itself, so cPanel and root aren't needed.`)
        : h("p", { class: "small" }, `This server is ${t.platform} ${t.arch}, so ${who} can't install them herself. Ask your host to install ffmpeg.`),
      t.installable ? btn : null, bar, status,
      h("p", { class: "small vadm-install-error warn", hidden: true }),
      h("details", { class: "small" }, h("summary", null, "Do it yourself in cPanel instead"),
        h("p", null, h("b", null, "With Terminal"), " (cPanel → Advanced → Terminal): paste this and press Enter."),
        code,
        h("button", { class: "btn ghost small", type: "button", onclick: () => { navigator.clipboard?.writeText(cmd).then(() => toast("Copied."), () => toast("Select the text and copy it.")); } }, icon("copy"), "Copy"),
        h("p", null, h("b", null, "With File Manager"), ` (no Terminal): download the two files on your computer from the links below, unzip ffmpeg (it is a .gz), upload both into ${t.binDir}, then right-click each → Change Permissions → 0755. Name them exactly ffmpeg and yt-dlp.`),
        h("p", null, h("a", { href: urls.ffmpeg, rel: "noopener", target: "_blank" }, "ffmpeg"), " · ", h("a", { href: urls.ytdlp, rel: "noopener", target: "_blank" }, "yt-dlp")),
        h("p", null, "Then press Check again. If it still says missing, your host blocks programs in the data folder: ask them to install ffmpeg (most will), or upload video files instead of YouTube links.")),
      (t.ffmpegError || t.ytdlpError) && (t.ffmpegPath !== "ffmpeg" || t.ytdlpPath !== "yt-dlp") ? h("p", { class: "tiny muted" }, `What the server said: ${[t.ffmpegError, t.ytdlpError].filter(Boolean).join(" · ")}`) : null,
      t.ytdlp ? null : h("p", { class: "tiny muted" }, "YouTube sometimes refuses downloads from hosting servers (\"confirm you're not a bot\"). When that happens, uploading the video file always works."));
    if (installing === null) api.get("/api/admin/videos/tools/install").then((s) => { if (s.state === "working") { btn.disabled = true; show(s); installing = setTimeout(watch, 2000); } }).catch(() => {});
    return box;
  };

  /* ---------- adding ---------- */
  let addTab = ["links", "find", "upload"].includes(query.get("mode")) ? query.get("mode") : "links";
  const addBox = h("section", { class: "card stack" });
  const drawAdd = () => {
    const tabs = h("div", { class: "seg" }, [["links", "Links"], ["source", "Channel or playlist"], ["upload", "Upload a file"], ["find", `${who} finds them`]].map(([id, label]) =>
      h("button", { type: "button", class: addTab === id ? "on" : "", onclick: () => { addTab = id; drawAdd(); } }, label)));
    const subj = subjectSelect(subjectFilter, { any: scope === "deen" ? `Let ${who} choose the subject` : "" });
    let body;
    if (addTab === "links") {
      const links = h("textarea", { class: "input", rows: 4, placeholder: "Paste YouTube or Vimeo links (or https://…/video.mp4), one per line. Up to 50 at a time." });
      const linkedLesson = h("input", { class: "input", maxlength: 80, value: linkedLessonTitle, placeholder: "Lesson title override (optional)", type: scope === "deen" ? "hidden" : "text" });
      const pickLesson = lessonPick(subj);
      const perm = permTick();
      const btn = h("button", { class: "btn", type: "button", onclick: async () => {
        btn.disabled = true;
        try {
          const selected = decodeSubject(subj.value);
          const r = await api.post("/api/admin/videos", { scope, ...selected, topic: scope === "deen" ? "" : pickLesson.value || linkedLesson.value, lesson: scope === "deen" ? pickLesson.value : "", links: links.value, permission: perm.box.checked });
          toast(`${r.added} added${r.skipped.length ? `, ${r.skipped.length} skipped (${[...new Set(r.skipped.map((x) => x.why))].join("; ")})` : ""}.`);
          if (r.added) links.value = "";
          await refresh();
        } catch (e) { toast(e.message); }
        btn.disabled = false;
      } }, icon("plus"), "Add the videos");
      body = [links, subj, pickLesson, linkedLesson, h("p", { class: "tiny muted" }, `Choose the ${scope === "uni" ? "course" : scope === "cert" ? "certification" : "subject"} only: ${who} maps each video to the right lesson by itself, by its title and, when that isn't clear, by asking the AI. Lessons built later are matched too. Pick a lesson or type a title only to override.`), perm.el, btn];
    } else if (addTab === "source") {
      const link = h("input", { class: "input", placeholder: "https://www.youtube.com/@channel or https://www.youtube.com/playlist?list=…" });
      const max = h("input", { class: "input small", type: "number", min: 1, max: 500, value: 50, style: { width: "90px" } });
      const review = h("input", { type: "checkbox" });
      const perm = permTick("I own this channel or have the owner's permission: let Simrah keep 240p and MP3 copies of its videos");
      const btn = h("button", { class: "btn", type: "button", onclick: async () => {
        btn.disabled = true;
        try { const r = await api.post("/api/admin/videos/sources", { scope, ...decodeSubject(subj.value), link: link.value, max: Number(max.value), review: review.checked, permission: perm.box.checked }); toast(`Added “${r.source.title}”. Its videos are coming in.`); link.value = ""; await refresh(); } catch (e) { toast(e.message); }
        btn.disabled = false;
      } }, icon("plus"), "Add the channel or playlist");
      body = [link, subj, h("label", { class: "row small", style: { gap: "8px", alignItems: "center" } }, h("span", null, "Take up to"), max, h("span", null, "videos (newest first)")),
        h("label", { class: "check-row small" }, review, h("span", null, "Let me approve each video before learners see it")), perm.el,
        h("p", { class: "tiny muted" }, `${who} looks at it again every day and adds new videos.`), btn];
    } else if (addTab === "upload") {
      const file = h("input", { type: "file", accept: "video/*,audio/*", class: "input" });
      const title = h("input", { class: "input", placeholder: "Title" });
      const linkedLesson = h("input", { class: "input", maxlength: 80, value: linkedLessonTitle, placeholder: "Linked lesson title (optional; enter it exactly as learners see it)", type: scope === "deen" ? "hidden" : "text" });
      const pickLesson = lessonPick(subj);
      const bar = h("div", { class: "dn-progress", hidden: true }, h("i", { style: { width: "0%" } }));
      const btn = h("button", { class: "btn", type: "button", onclick: async () => {
        const f = file.files?.[0];
        if (!f) return toast("Choose a video file first.");
        if (scope !== "deen" && !subj.value) return toast("Choose the subject first.");
        btn.disabled = true; bar.hidden = false;
        try {
          const selected = decodeSubject(subj.value);
          await api.upload(`/api/admin/videos/upload?scope=${scope}&subject=${encodeURIComponent(selected.subject)}&track=${encodeURIComponent(selected.track)}&topic=${encodeURIComponent(scope === "deen" ? "" : pickLesson.value || linkedLesson.value)}&lesson=${encodeURIComponent(scope === "deen" ? pickLesson.value : "")}&title=${encodeURIComponent(title.value || f.name.replace(/\.[^.]+$/, ""))}`, f, (p) => { bar.firstChild.style.width = `${Math.round(p * 100)}%`; });
          toast(`Uploaded. ${who} is making the 240p video and MP3.`); file.value = ""; title.value = "";
          await refresh();
        } catch (e) { toast(e.message); }
        btn.disabled = false; bar.hidden = true;
      } }, icon("upload"), "Upload");
      body = [file, title, subj, pickLesson, linkedLesson, h("p", { class: "tiny muted" }, `${who} maps the video to the right lesson in this ${scope === "uni" ? "course" : scope === "cert" ? "certification" : "subject"} by itself (lessons built later too); pick a lesson only to override. Only upload videos you own or have permission to share. The original is not kept: ${who} keeps a 240p copy and an MP3.`), bar, btn];
    } else {
      const topic = h("input", { class: "input", value: linkedLessonTitle, placeholder: "A topic (optional): e.g. quadratic equations, wudu, cell division" });
      const count = h("select", { class: "input small" }, [5, 8, 12, 20].map((n) => h("option", { value: n, selected: n === 8 }, `${n} videos`)));
      const status = h("p", { class: "small muted" });
      const btn = h("button", { class: "btn", type: "button", onclick: async () => {
        if (!subj.value) return toast("Choose the subject first.");
        btn.disabled = true; status.textContent = `${who} is searching… this can take a minute.`;
        try {
          let r = await api.post("/api/admin/videos/find", { scope, ...decodeSubject(subj.value), topic: topic.value, count: Number(count.value) });
          for (let i = 0; r.state === "searching" && i < 60; i++) { await new Promise((ok) => setTimeout(ok, 4000)); r = await api.get(`/api/admin/videos/find/${r.id}`); }
          if (r.state === "failed") throw new Error(r.error);
          status.textContent = r.added ? `${r.added} suggested. Approve the ones you want below.` : "Nothing new was found. Try a narrower topic.";
          show = "suggested";
          await refresh();
        } catch (e) { status.textContent = ""; toast(e.message); }
        btn.disabled = false;
      } }, icon("search"), "Search");
      body = [subj, topic, count, h("p", { class: "tiny muted" }, `${who} searches ${d.search.youtube ? "YouTube" : d.search.web ? "the web" : "(no search is set up: add a YouTube API key)"} and checks that each video exists. Suggestions wait for your approval; learners don't see them.`), btn, status];
    }
    addBox.replaceChildren(tabs, ...body);
  };

  /* ---------- channels and playlists ---------- */
  const sourcesBox = h("div", { class: "stack" });
  const drawSources = () => {
    if (!d.sources.length) return sourcesBox.replaceChildren();
    sourcesBox.replaceChildren(h("h3", { class: "section-title" }, "Channels and playlists"), ...d.sources.map((s) => {
      const perm = h("input", { type: "checkbox", checked: s.permission });
      perm.addEventListener("change", async () => { try { await api.put(`/api/admin/videos/sources/${s.id}`, { permission: perm.checked }); toast(perm.checked ? "Copies will be made of its new videos. Tick each older video to copy it." : "Saved."); refresh(); } catch (e) { toast(e.message); } });
      return h("article", { class: "card flat vadm-source" },
        h("div", { class: "row" }, icon(s.kind === "channel" ? "user" : "layers"), h("b", { class: "grow" }, s.title), h("span", { class: "pill" + (s.status === "active" ? " good" : "") }, s.status === "active" ? "Checked daily" : "Paused")),
        h("small", { class: "muted" }, [s.subjectTitle || `${who} sorts each video`, `${s.videos} videos here`, s.checking ? "looking now…" : s.lastChecked ? `last looked ${new Date(s.lastChecked).toLocaleString()}` : "", s.review ? "you approve each one" : ""].filter(Boolean).join(" · ")),
        s.error ? h("p", { class: "small", style: { color: "var(--bad)" } }, icon("flag"), " ", s.error) : null,
        h("label", { class: "check-row small" }, perm, h("span", null, "I own it or have permission: keep 240p and MP3 copies")),
        h("div", { class: "row" },
          h("button", { class: "btn ghost small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { await api.post(`/api/admin/videos/sources/${s.id}/check`, {}); toast("Looked again."); } catch (x) { toast(x.message); } refresh(); } }, icon("refresh"), "Look now"),
          h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await api.put(`/api/admin/videos/sources/${s.id}`, { status: s.status === "active" ? "paused" : "active" }); refresh(); } catch (e) { toast(e.message); } } }, icon(s.status === "active" ? "pause" : "play"), s.status === "active" ? "Pause" : "Resume"),
          h("a", { class: "btn ghost small", href: s.url, target: "_blank", rel: "noopener" }, icon("share"), "Open"),
          h("button", { class: "btn ghost small danger", type: "button", onclick: async () => {
            const all = await confirmDialog("Remove this channel or playlist?", `Its ${s.videos} videos can go with it, or stay.`, "Remove it and its videos", true);
            try { await api.del(`/api/admin/videos/sources/${s.id}${all ? "?videos=1" : ""}`); refresh(); } catch (e) { toast(e.message); }
          } }, icon("trash"), "Remove")));
    }));
  };

  /* ---------- the videos ---------- */
  const head = h("p", { class: "small muted" });
  const filters = h("div", { class: "chips" });
  const list = h("div", { class: "stack" });
  const subjFilterSel = subjectSelect(subjectFilter, { any: "Every subject" });
  subjFilterSel.addEventListener("change", () => { subjectFilter = subjFilterSel.value; ({ track: trackFilter } = decodeSubject(subjectFilter)); drawList(); });
  const drawFilters = () => filters.replaceChildren(...[["all", "All"], ["suggested", `To approve (${d.counts.suggested})`], ["saved", "Saved copies"], ["hidden", "Hidden"]]
    .map(([id, label]) => h("button", { type: "button", class: "chip" + (show === id ? " on" : ""), onclick: () => { show = id; drawFilters(); drawList(); } }, label)));
  const save = async (v, patch) => {
    try { const r = await api.put(`/api/admin/videos/${v.id}`, patch); Object.assign(v, r.video); drawList(); return true; } catch (e) { toast(e.message); return false; }
  };
  const row = (v) => {
    const el = h("article", { class: "card flat dn-vadmin" + (v.status === "hidden" ? " hidden" : "") + (v.status === "suggested" ? " vadm-sugg" : "") });
    const perm = h("input", { type: "checkbox", checked: v.permission, disabled: v.provider === "upload" });
    perm.addEventListener("change", async () => { if (await save(v, { permission: perm.checked })) toast(perm.checked ? `${who} will make the copies.` : "Copies removed; it plays from its own site."); });
    const copy = h("div", { class: "vadm-copy" },
      h("label", { class: "check-row small" }, perm, h("span", null, v.provider === "upload" ? "Your upload" : "I own it or have permission")),
      v.copy ? h("span", { class: "pill" + (v.copy === "ready" ? " good" : "") }, copyWords[v.copy] || v.copy) : null,
      v.saved ? h("small", { class: "muted" }, `${v.saved.videoMb} MB video${v.saved.audioMb ? ` · ${v.saved.audioMb} MB MP3` : ""}`) : null,
      v.copy === "failed" || (v.permission && !v.copy) ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { const r = await api.post(`/api/admin/videos/${v.id}/copy`, {}); Object.assign(v, r.video); drawList(); refresh(); } catch (e) { toast(e.message); } } }, icon("refresh"), v.copy === "failed" ? "Try again" : "Make the copies") : null);
    const title = h("input", { class: "input", value: v.title });
    const subj = subjectSelect(encodeSubject(v.subject, v.track), { any: "" });
    const pick = lessonPick(subj, scope === "deen" ? v.lesson || "" : v.topic || "");
    const extra = scope === "deen" ? {
      stage: h("select", { class: "input small" }, STAGES.map((s) => h("option", { value: s.n, selected: s.n === v.stage }, s.title))),
      topic: h("input", { class: "input", value: v.topic, placeholder: "Topic" }),
      summary: h("textarea", { class: "input", rows: 2, placeholder: "Summary" }, v.summary),
      speaker: h("input", { class: "input", value: v.speaker, placeholder: "Speaker" }),
    } : {
      topic: h("input", { class: "input", value: v.topic, maxlength: 80, placeholder: "Exact lesson title (optional)" }),
      summary: h("textarea", { class: "input", rows: 2, placeholder: "What it teaches (optional)" }, v.summary),
    };
    el.append(
      h("div", { class: "dn-vadmin-top" },
        h("span", { class: "dn-vadmin-pic" }, v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : icon("play")),
        h("div", { class: "grow" },
          h("b", null, v.sorting ? "Reading its details…" : v.title),
          h("small", null, [v.subjectTitle, v.channel, v.provider === "upload" ? "uploaded" : v.provider, `${v.views} watched`].filter(Boolean).join(" · ")),
          v.note ? h("p", { class: "dn-vadmin-flag" }, icon(v.status === "suggested" ? "sparkle" : "flag"), " ", v.note) : null,
          v.copy && v.copyNote ? h("p", { class: "tiny muted" }, v.copyNote) : null,
          h("span", { class: "pill" + (v.status === "listed" ? " good" : "") }, v.status === "listed" ? "Listed" : v.status === "suggested" ? "Waiting for you" : "Hidden"))),
      v.status === "suggested" ? h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        h("button", { class: "btn small", type: "button", onclick: () => save(v, { status: "listed" }).then((ok) => ok && toast("Approved: learners can see it.")) }, icon("check"), "Approve"),
        h("a", { class: "btn ghost small", href: v.url, target: "_blank", rel: "noopener" }, icon("play"), "Preview on YouTube"),
        h("button", { class: "btn ghost small danger", type: "button", onclick: async () => { try { await api.del(`/api/admin/videos/${v.id}`); refresh(); } catch (e) { toast(e.message); } } }, icon("x"), "Not this one")) : null,
      copy,
      h("details", null, h("summary", null, "Edit"),
        h("div", { class: "stack" },
          h("label", { class: "field" }, h("span", null, "Title"), title), subj, pick,
          ...Object.values(extra),
          h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
            h("button", { class: "btn small", type: "button", onclick: () => save(v, { title: title.value, ...decodeSubject(subj.value), topic: scope === "deen" ? extra.topic.value : pick.value || extra.topic.value, ...(scope === "deen" ? { lesson: pick.value } : {}), summary: extra.summary.value, ...(scope === "deen" ? { stage: Number(extra.stage.value), speaker: extra.speaker.value } : {}) }).then((ok) => ok && toast("Saved")) }, icon("check"), "Save"),
            v.status !== "suggested" ? h("button", { class: "btn small ghost", type: "button", onclick: () => save(v, { status: v.status === "listed" ? "hidden" : "listed" }) }, icon(v.status === "listed" ? "eyeoff" : "eye"), v.status === "listed" ? "Hide" : "List it") : null,
            h("button", { class: "btn small ghost", type: "button", onclick: () => save(v, { ord: v.ord + 1000 }) }, icon("up"), "Move to the top"),
            v.copy === "ready" ? h("button", { class: "btn small ghost", type: "button", onclick: async () => { try { const r = await api.del(`/api/admin/videos/${v.id}/copy`); Object.assign(v, r.video); drawList(); } catch (e) { toast(e.message); } } }, icon("trash"), "Remove the copies") : null,
            h("a", { class: "btn small ghost", href: scope === "deen" ? `/deen/videos/${v.id}` : `/videos/${v.id}`, "data-link": "" }, icon("play"), "Watch"),
            h("button", { class: "btn small ghost danger", type: "button", onclick: async () => {
              if (!(await confirmDialog("Remove this video?", `“${v.title}” and any copies of it will be removed.`, "Remove", true))) return;
              try { await api.del(`/api/admin/videos/${v.id}`); refresh(); } catch (e) { toast(e.message); }
            } }, icon("trash"), "Remove")))));
    return el;
  };
  const drawList = () => {
    const selected = decodeSubject(subjectFilter);
    const vs = d.videos.filter((v) => (!subjectFilter || (v.subject === selected.subject && (!selected.track || !v.track || v.track === selected.track))) && (show === "all" || show === "subject" || (show === "suggested" ? v.status === "suggested" : show === "saved" ? v.copy === "ready" : v.status === "hidden")));
    list.replaceChildren(...(vs.length ? vs.slice(0, 150).map(row) : [h("p", { class: "muted" }, d.counts.all ? "No videos here." : "No videos yet. Add some above.")]),
      vs.length > 150 ? h("p", { class: "small muted center" }, `Showing 150 of ${vs.length}. Choose a subject to see the rest.`) : null);
  };
  const draw = () => {
    head.textContent = `${d.counts.all} videos · ${d.counts.listed} listed${d.counts.suggested ? ` · ${d.counts.suggested} to approve` : ""}${d.counts.saved ? ` · ${d.counts.saved} saved as 240p/MP3` : ""}${d.counts.copying ? ` · ${d.counts.copying} copies being made` : ""}${d.counts.sorting ? ` · ${d.counts.sorting} being read…` : ""}`;
    tools.replaceWith((tools = toolsCard()));
    drawSources(); drawFilters(); drawList();
    clearTimeout(poll);
    if (d.counts.copying || d.counts.sorting || d.sources.some((s) => s.checking)) poll = setTimeout(refresh, 5000);
  };
  const mapBtn = h("button", { class: "btn ghost small", type: "button", disabled: scope !== "deen" && !subjectFilter, onclick: async () => {
    mapBtn.disabled = true;
    try {
      const selected = decodeSubject(subjectFilter);
      const r = await api.post("/api/admin/videos/map-lessons", { scope, ...selected });
      toast(r.mapped ? `Mapped ${r.mapped} videos to matching lessons.` : r.availableLessons ? "No unassigned video titles matched this subject's lessons." : "Build the course lessons first, then map videos.");
      await refresh();
    } catch (e) { toast(e.message); }
    finally { mapBtn.disabled = scope !== "deen" && !subjectFilter; }
  } }, icon("sparkle"), scope === "deen" ? "Match every video to its lesson" : "Map unassigned videos to lessons");
  let tools = toolsCard();
  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("play", "page-ico"), "Videos"),
    h("div", { class: "seg" }, SCOPES.map(([s, label, ic]) => h("a", { class: s === scope ? "on" : "", href: `/admin/videos?scope=${s}`, "data-link": "" }, icon(ic), ` ${label}`))),
    h("p", { class: "lead" }, scope === "deen" ? `Every video for Deen Academy: its subjects, books, and the Nikah and Usrah academies. ${who} places each video in a subject and matches it to its lesson, and it then appears on that lesson's page. Choose a lesson yourself to override.` : scope === "school" ? "Videos for each School hub subject. Learners see them on the subject's page and in its courses." : scope === "cert" ? "Videos for professional certifications, promotion exams and other courses. Learners see them beside the lesson they belong to, and on the course." : scope === "faith" ? "Sermons, worship and lessons for My Faith. Only Christians see them." : "Videos for each university course. Learners see them in the course."),
    tools, addBox, sourcesBox,
    h("h3", { class: "section-title" }, "The videos"), head, filters, subjFilterSel, mapBtn, list,
    scope === "deen" ? h("a", { class: "btn ghost small", href: "/admin/library/deen-subjects", "data-link": "" }, icon("layers"), "Deen Academy's subjects") : null);
  drawAdd();
  draw();
}

/* ---------- Administration → My Deen → Deen Academy's subjects ---------- */
export async function adminDeenSubjects({ main, setTitle }) {
  setTitle("Deen Academy subjects", location.pathname.startsWith("/admin/library/") ? "/admin/library" : "/admin/deen");
  main.className = "main narrow";
  let d = await api.get("/api/admin/deen/subjects");
  const who = state.config.assistantName;
  const box = h("div", { class: "stack" });
  const form = (a = null) => {
    const title = h("input", { class: "input", value: a?.title || "", placeholder: "Title, e.g. Islamic finance and business" });
    const ar = h("input", { class: "input", value: a?.ar || "", placeholder: "Arabic name (optional)", dir: "rtl" });
    const blurb = h("input", { class: "input", value: a?.blurb || "", placeholder: "One line on what it covers" });
    const stage = h("select", { class: "input small" }, STAGES.map((s) => h("option", { value: s.n, selected: s.n === (a?.stage || 2) }, `${s.title} stage`)));
    const tone = h("select", { class: "input small" }, d.tones.map((t) => h("option", { value: t, selected: t === a?.tone }, `Colour: ${t}`)));
    const ic = h("select", { class: "input small" }, d.icons.map((t) => h("option", { value: t, selected: t === a?.ic }, `Icon: ${t}`)));
    const lessons = h("textarea", { class: "input", rows: 8, placeholder: "The lessons, one title per line, in teaching order." }, (a?.lessons || []).map((l) => l.title).join("\n"));
    const suggest = h("button", { class: "btn ghost small", type: "button", disabled: !d.ai, onclick: async () => {
      suggest.disabled = true;
      try { const r = await api.post("/api/admin/deen/subjects/suggest", { title: title.value, blurb: blurb.value, stage: Number(stage.value) }); lessons.value = r.lessons.join("\n"); toast("Suggested. Change anything you like."); } catch (e) { toast(e.message); }
      suggest.disabled = !d.ai;
    } }, icon("sparkle"), `${who}, suggest the lessons`);
    const saveBtn = h("button", { class: "btn", type: "button", onclick: async () => {
      saveBtn.disabled = true;
      const body = { title: title.value, ar: ar.value, blurb: blurb.value, stage: Number(stage.value), tone: tone.value, ic: ic.value, lessons: lessons.value };
      try { d = a ? await api.put(`/api/admin/deen/subjects/${a.id}`, body) : await api.post("/api/admin/deen/subjects", body); toast(a ? "Saved." : "Added to Deen Academy."); draw(); } catch (e) { toast(e.message); }
      saveBtn.disabled = false;
    } }, icon("check"), a ? "Save" : "Add the subject");
    return h("div", { class: "stack" }, title, ar, blurb, h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } }, stage, tone, ic), lessons, suggest,
      h("p", { class: "tiny muted" }, `Each lesson is written in full by ${who} the first time it is opened (or ahead, in Build ahead), once for every learner, and ends with a required exam. The subject counts towards the stages, the module exams and the certificate.`), saveBtn);
  };
  const draw = () => box.replaceChildren(
    h("h3", { class: "section-title" }, "Your own subjects"),
    ...(d.custom.length ? d.custom.map((a) => h("details", { class: "card flat" },
      h("summary", null, h("b", null, a.title), " ", h("small", { class: "muted" }, `${a.lessons.length} lessons · ${STAGES.find((s) => s.n === a.stage)?.title || ""} stage`)),
      h("ol", { class: "dsub-lessons" }, a.lessons.map((l) => h("li", null, h("a", { href: `/deen/school/custom/${l.id}`, "data-link": "" }, l.title)))),
      h("details", null, h("summary", null, "Edit"), form(a)),
      h("button", { class: "btn ghost small danger", type: "button", onclick: async () => {
        if (!(await confirmDialog("Delete this subject?", `“${a.title}” and its ${a.lessons.length} lessons leave Deen Academy. Learners' scores are kept.`, "Delete", "hold"))) return;
        try { d = await api.del(`/api/admin/deen/subjects/${a.id}`); draw(); } catch (e) { toast(e.message); }
      } }, icon("trash"), "Delete the subject"))) : [h("p", { class: "small muted" }, "None yet.")]),
    h("details", { class: "card", open: !d.custom.length }, h("summary", null, h("b", null, "Add a subject")), form()),
    h("h3", { class: "section-title" }, "The school's own subjects"),
    h("p", { class: "small muted" }, "Taking one out hides its lessons, books and videos from the school (and from what the certificate needs). Put it back at any time; scores are kept."),
    ...d.builtin.map((f) => h("div", { class: "card flat row", style: { gap: "8px", alignItems: "center", opacity: f.removed ? ".6" : "1" } },
      h("span", { class: `dn-tile-ico tone-${f.tone}` }, icon(f.ic)), h("div", { class: "grow" }, h("b", null, f.title), h("small", { class: "muted", style: { display: "block" } }, f.removed ? "Taken out" : f.blurb)),
      h("button", { class: "btn ghost small" + (f.removed ? "" : " danger"), type: "button", onclick: async () => {
        if (!f.removed && !(await confirmDialog(`Take out “${f.title}”?`, "Its lessons, books and videos will be hidden from learners until you put it back.", "Take it out", true))) return;
        try { d = f.removed ? await api.post(`/api/admin/deen/subjects/${f.id}/restore`, {}) : await api.del(`/api/admin/deen/subjects/${f.id}`); draw(); } catch (e) { toast(e.message); }
      } }, icon(f.removed ? "refresh" : "trash"), f.removed ? "Put it back" : "Take it out"))));
  main.replaceChildren(h("h2", { class: "page-title" }, icon("layers", "page-ico"), "Deen Academy subjects"),
    h("p", { class: "lead" }, `Add subjects of your own, with their lessons, or take a subject out of the school.`), box);
  draw();
}
