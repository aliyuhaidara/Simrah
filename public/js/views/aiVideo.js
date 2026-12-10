// "Make a short video" (Google Gemini Omni Flash). Shows only when an administrator has switched it on.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";
import { state } from "../main.js";

export function videoMaker({ prompt = "", title = "Make a short video", lead = "Describe a scene and Simrah creates a short AI video. It takes about a minute." } = {}) {
  const box = h("section", { class: "card vl-sec vm", hidden: true });
  const text = h("textarea", { class: "input", rows: 3, maxlength: 1200, "aria-label": "Describe the video", placeholder: "e.g. A slow cutaway animation of blood flowing through the four chambers of the heart" }); text.value = prompt;
  const aspect = h("select", { class: "input", "aria-label": "Shape" }, h("option", { value: "16:9" }, "Wide (16:9)"), h("option", { value: "9:16" }, "Tall for phones (9:16)"));
  const go = h("button", { class: "btn", type: "button" }, icon("play"), "Create video"), note = h("small", { class: "muted" }), out = h("div", { class: "vm-out" });
  let left = 0;
  async function poll(id) {
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 4000)); if (!box.isConnected) return;
      const r = await api.get(`/api/ai-video/${id}`);
      if (r.status === "done") return r.url;
      if (r.status === "failed") throw new Error(r.error || "The video could not be made.");
      out.firstChild && (out.firstChild.dataset.t = String(i));
    }
    throw new Error("The video is taking too long. Please try again.");
  }
  go.onclick = async () => {
    if (text.value.trim().length < 8) return toast("Describe the video in a sentence or two.");
    go.disabled = true; out.replaceChildren(h("div", { class: "vm-wait" }, h("span", { class: "vm-spin" }), h("p", null, "Simrah is making your video. Keep this page open; it usually takes one to three minutes.")));
    try {
      const s = await api.post("/api/ai-video", { prompt: text.value.trim(), aspect: aspect.value }); left = s.left.user; note.textContent = `${left} left today`;
      const url = await poll(s.id);
      out.replaceChildren(h("video", { class: "vm-video", controls: "", playsinline: "", src: url }), h("div", { class: "row wrap" }, h("a", { class: "btn soft small", href: url, download: "simrah-video.mp4" }, icon("download"), "Download"), h("small", { class: "muted" }, "Kept for 7 days. AI-generated and watermarked by Google.")));
    } catch (e) { out.replaceChildren(h("p", { class: "notice small" }, e.message)); }
    go.disabled = false;
  };
  box.append(h("h3", null, title), h("p", { class: "muted" }, lead), text, h("div", { class: "row wrap" }, aspect, go, note), out);
  api.get("/api/ai-video/status").then((s) => {
    if (!s.enabled) return;
    box.hidden = false; left = s.left.user; note.textContent = `${left} left today`; if (!left) { go.disabled = true; }
  }).catch(() => {});
  return box;
}

/** Administrator switch and daily limits. */
export function videoAdmin() {
  const on = h("input", { type: "checkbox", id: "av-on" }), per = h("input", { class: "input", type: "number", min: 0, max: 50, "aria-label": "Videos per learner per day" }), day = h("input", { class: "input", type: "number", min: 0, max: 1000, "aria-label": "Videos per day, whole app" });
  const res = h("select", { class: "input", "aria-label": "Quality" }, ...["360p", "720p", "1080p"].map((q) => h("option", { value: q }, q)));
  const status = h("small", { class: "muted" }), save = h("button", { class: "btn soft small", type: "button" }, "Save video settings");
  const show = (s) => { on.checked = s.on; per.value = s.perUser; day.value = s.perDay; res.value = s.resolution; status.textContent = s.keyPresent ? "Google key found." : "No Google key yet: set GOOGLE_AI_API_KEY on the server."; };
  save.onclick = async () => { try { show(await api.put("/api/admin/ai-video", { on: on.checked, perUser: Number(per.value), perDay: Number(day.value), resolution: res.value })); toast("Saved."); } catch (e) { toast(e.message); } };
  api.get("/api/admin/ai-video").then(show).catch(() => {});
  return h("div", { class: "av-vid" }, h("h4", null, "AI video (Google, uses your credit)"),
    h("label", { class: "tdl-check" }, on, h("span", null, "Let learners make AI videos")),
    h("div", { class: "row wrap" }, h("label", { class: "field" }, h("span", null, "Per learner per day"), per), h("label", { class: "field" }, h("span", null, "Whole app per day"), day), h("label", { class: "field" }, h("span", null, "Quality"), res)), save, status,
    h("p", { class: "muted small" }, "Each video is billed by Google to your account. Check Google's current price before raising the limits. Administrators are not limited."));
}
void state;
