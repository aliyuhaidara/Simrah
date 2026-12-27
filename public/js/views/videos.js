import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, scene, toast } from "../ui.js";
import { mediaPlayer } from "../mediaPlayer.js";

/*
 * v1.54 videos for the School hub's subjects and the university courses, chosen by the administrator. A subject's
 * page shows its shelf; each video opens here in Simrah's own player (her 240p copy and MP3 when she keeps them).
 */
export function videoTile(v) {
  return h("a", { class: "dn-video" + (v.watched ? " watched" : ""), href: `/videos/${v.id}`, "data-link": "" },
    h("span", { class: "dn-video-pic" }, v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("i", null, icon("play")),
      h("b", { class: "dn-video-play" }, icon("play")), v.saved ? h("small", { class: "vh-saved" }, v.saved.audio ? "240p · MP3" : "240p") : null,
      v.watched ? h("small", { class: "dn-video-seen" }, icon("check"), "Watched") : null),
    h("span", { class: "dn-video-text" }, h("b", null, v.title), h("small", null, [v.channel, v.topic].filter(Boolean).join(" · "))));
}

/** A subject's videos as a shelf (nothing at all when it has none, unless the viewer is the administrator). */
export function videoShelf(scope, subject, { title = "Videos", topic = "", quiet = false } = {}) {
  const box = h("section", { class: "vh-box" });
  api.get(`/api/videos?scope=${encodeURIComponent(scope)}&subject=${encodeURIComponent(subject)}${topic ? `&topic=${encodeURIComponent(topic)}` : ""}`).then((r) => {
    const admin = state.user?.role === "admin";
    if (!r.videos.length && (!admin || quiet)) return;
    box.replaceChildren(
      h("h3", { class: "section-title" }, icon("play"), ` ${title}`, admin ? h("a", { class: "small", href: `/admin/videos?scope=${scope}&subject=${encodeURIComponent(subject)}${topic ? `&topic=${encodeURIComponent(topic)}` : ""}`, "data-link": "" }, r.videos.length ? "Manage" : "Add videos") : null),
      r.videos.length ? h("div", { class: "vh-shelf" }, r.videos.map(videoTile)) : h("p", { class: "small muted" }, "No videos for this yet. Add some from Administration → Videos."));
  }).catch(() => {});
  return box;
}

/** The videos of one Deen Academy lesson, shown on the lesson's own page (nothing at all when it has none). */
export function lessonVideoShelf(key) {
  const box = h("section", { class: "vh-box dn-lesson-videos" });
  api.get(`/api/videos/lesson?lesson=${encodeURIComponent(key)}`).then((r) => {
    if (!r.videos?.length) return;
    box.replaceChildren(
      h("h3", { class: "section-title" }, icon("play"), " Videos for this lesson"),
      h("div", { class: "vh-shelf" }, r.videos.map((v) => h("a", { class: "dn-video" + (v.watched ? " watched" : ""), href: `/deen/videos/${v.id}`, "data-link": "" },
        h("span", { class: "dn-video-pic" }, v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("i", null, icon("play")), h("b", { class: "dn-video-play" }, icon("play")),
          v.watched ? h("small", { class: "dn-video-seen" }, icon("check"), "Watched") : null),
        h("span", { class: "dn-video-text" }, h("b", null, v.title), h("small", null, v.channel || ""))))));
  }).catch(() => {});
  return box;
}

export async function videoPage({ main, setTitle, params }) {
  setTitle("Video", "/");
  main.className = "main narrow";
  const r = await api.get(`/api/videos/${encodeURIComponent(params.id)}`).catch((e) => ({ error: e }));
  if (r.error) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That video isn't there"), h("p", { class: "muted" }, r.error.message)));
  const v = r.video;
  if (v.scope === "deen") { history.replaceState(history.state, "", `/deen/videos/${v.id}`); }
  setTitle(v.title, v.scope === "school" && v.subject ? `/school/${v.subject}` : v.scope === "faith" ? "/faith/learn" : /^prog-/.test(v.subject || "") ? `/pro/c/${v.subject.slice(5)}` : "/");
  let seenEl;
  const mark = async () => { try { await api.post(`/api/videos/${v.id}/watched`, {}); v.watched = true; seenEl.disabled = true; seenEl.lastChild.textContent = "Watched"; } catch (e) { toast(e.message); } };
  seenEl = h("button", { class: "btn soft small", type: "button", disabled: !!v.watched, onclick: mark }, icon("check"), h("span", null, v.watched ? "Watched" : "I've watched it"));
  main.replaceChildren(
    mediaPlayer(v, { onWatched: () => { if (!v.watched) mark(); } }),
    h("section", { class: "dn-video-info" },
      h("h2", null, v.title),
      h("p", { class: "small muted" }, [v.channel, v.lang].filter(Boolean).join(" · ")),
      v.summary ? h("p", null, v.summary) : null,
      h("div", { class: "row", style: { gap: "8px", marginTop: "10px", flexWrap: "wrap" } }, seenEl,
        v.provider === "youtube" || v.provider === "vimeo" ? h("a", { class: "btn ghost small", href: v.url, target: "_blank", rel: "noopener" }, icon("share"), v.provider === "youtube" ? "Open in YouTube" : "Open in Vimeo") : null)),
    r.related.length ? [h("h3", { class: "section-title" }, "More videos"), h("div", { class: "dn-video-grid" }, r.related.map(videoTile))] : null,
    h("p", { class: "tiny muted center" }, "Videos are chosen by the school. If one seems wrong, tell us from Help and support."));
}
