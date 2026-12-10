import { api } from "../api.js";
import { online } from "../offline.js";
import { h, icon } from "../ui.js";

const TOPICS = [["all", "Top stories"], ["business", "Business"], ["technology", "Technology"], ["education", "Education"], ["health", "Health"], ["science", "Science"], ["sports", "Sports"], ["climate", "Climate"]];
const when = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently" : new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(date);
};

export async function news({ main, setTitle, query }) {
  setTitle("Simrah News", "/");
  main.className = "main wide simrah-news";
  let region = query.get("region") === "international" ? "international" : "nigeria";
  let topic = TOPICS.some(([id]) => id === query.get("topic")) ? query.get("topic") : "all";
  let term = query.get("q") || "", request = 0, timer = 0;
  const input = h("input", { class: "input", type: "search", maxlength: 100, value: term, placeholder: "Search headlines or a subject", "aria-label": "Search news" });
  const regionBar = h("div", { class: "news-regions", role: "group", "aria-label": "News region" });
  const topicBar = h("div", { class: "news-topics", role: "group", "aria-label": "News topic" });
  const list = h("div", { class: "news-list", "aria-live": "polite" });
  const status = h("p", { class: "small muted news-status" }, "Choose a region or topic to browse current headlines.");
  const refresh = h("button", { class: "btn soft small", type: "button", onclick: () => load(true) }, icon("refresh"), "Refresh");

  const writeUrl = () => {
    const p = new URLSearchParams({ region, topic });
    if (term) p.set("q", term);
    history.replaceState(history.state, "", `/library/news?${p}`);
  };
  const localKey = () => `simrah-news-v1:${region}:${topic}:${term.toLocaleLowerCase()}`;
  const drawRegions = () => regionBar.replaceChildren(...[["nigeria", "Nigeria"], ["international", "International"]].map(([id, label]) => h("button", {
    class: `chip${region === id ? " on" : ""}`, type: "button", "aria-pressed": String(region === id), onclick: () => { region = id; load(); },
  }, id === "nigeria" ? icon("map") : icon("globe"), label)));
  const drawTopics = () => topicBar.replaceChildren(...TOPICS.map(([id, label]) => h("button", {
    class: `chip${topic === id ? " on" : ""}`, type: "button", "aria-pressed": String(topic === id), onclick: () => { topic = id; load(); },
  }, label)));
  function save(data) { try { localStorage.setItem(localKey(), JSON.stringify({ at: Date.now(), data })); } catch { /* small cache is optional */ } }
  function stored() { try { const item = JSON.parse(localStorage.getItem(localKey()) || "null"); return item?.data || null; } catch { return null; } }

  const draw = (data, stale = false) => {
    const label = region === "nigeria" ? "Nigeria" : "International";
    const savedCopy = stale || data.stale;
    const provider = data.source ? ` · ${data.source}` : "";
    status.textContent = `${data.articles.length} ${label.toLowerCase()} headline${data.articles.length === 1 ? "" : "s"}${term ? ` for “${term}”` : ""}${savedCopy ? " · saved copy" : ` · updated ${when(data.updatedAt)}`}${provider}`;
    if (!data.articles.length) {
      list.replaceChildren(h("div", { class: "card flat empty" }, icon("search"), h("h3", null, "No headlines found"), h("p", { class: "muted" }, "Try another topic or search term. The feed uses current headlines from the last 24 hours.")));
      return;
    }
    list.replaceChildren(...data.articles.map((article) => {
      const image = article.image ? h("img", { class: "news-image", src: article.image, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", onerror: (event) => { event.currentTarget.hidden = true; } }) : null;
      return h("article", { class: "news-card" },
        image,
        h("div", { class: "news-copy" },
          h("div", { class: "news-source" }, h("span", { class: "news-source-mark" }, icon("news")), h("span", null, article.source || "News publisher"), h("time", { datetime: article.date || "" }, when(article.date))),
          h("h3", null, article.title),
          h("a", { class: "news-open", href: article.url, target: "_blank", rel: "noopener noreferrer" }, "Read at source", icon("next"))));
    }));
  };

  async function load(fresh = false) {
    term = input.value.trim().replace(/\s+/g, " ").slice(0, 100);
    const current = ++request;
    drawRegions(); drawTopics(); writeUrl();
    if (!online()) {
      const data = stored();
      if (data) draw(data, true);
      else list.replaceChildren(h("div", { class: "notice info" }, icon("wifioff"), "Connect to load headlines. News you've already opened may be available from this device."));
      status.textContent = data ? "Showing the headlines saved on this phone." : "News needs a connection.";
      return;
    }
    refresh.disabled = true;
    status.textContent = "Loading current headlines…";
    list.replaceChildren(h("div", { class: "card flat news-loading" }, h("span", { class: "spinner" }), h("span", null, "Finding recent headlines…")));
    try {
      const params = new URLSearchParams({ region, topic });
      if (term) params.set("q", term);
      if (fresh) params.set("fresh", "1");
      const data = await api.get(`/api/news?${params}`, { noOffline: true });
      if (current !== request) return;
      save(data); draw(data);
    } catch (error) {
      if (current !== request) return;
      const previous = stored();
      if (previous) draw(previous, true);
      else list.replaceChildren(h("div", { class: "notice error" }, icon("refresh"), h("span", null, error.message || "News couldn't load. Try again shortly."), h("p", { class: "small" }, "Simrah will try the second free news feed automatically on your next refresh.")));
      status.textContent = previous ? "The connection dropped. Showing headlines saved on this phone." : "News couldn't load just now.";
    } finally { if (current === request) refresh.disabled = false; }
  }

  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(load, 280); });
  main.replaceChildren(
    h("header", { class: "news-hero" }, h("span", { class: "news-hero-icon" }, icon("news")), h("div", null,
      h("p", { class: "eyebrow" }, "SIMRAH NEWS DESK"), h("h1", null, "Stay curious. Stay current."),
      h("p", { class: "lead" }, "Local and international headlines for learners and professionals. Simrah uses no AI to fetch or summarize the news."))),
    h("div", { class: "news-control-row" }, regionBar, refresh),
    h("label", { class: "news-search" }, icon("search"), input),
    topicBar,
    status,
    list,
    h("p", { class: "tiny muted news-credit" }, "Headlines are fetched from ", h("a", { href: "https://www.gdeltproject.org/", target: "_blank", rel: "noopener noreferrer" }, "GDELT"), " with a ", h("a", { href: "https://news.google.com/", target: "_blank", rel: "noopener noreferrer" }, "Google News RSS"), " backup. Stories remain with their publishers."));
  drawRegions(); drawTopics(); await load();
}
