import { api } from "../api.js";
import { state } from "../main.js";
import { domBlocks, exportButton, heading, openExport, para } from "../export.js";
import { h, icon, toast } from "../ui.js";

const LANGUAGES = [["en", "English"], ["ha", "Hausa"], ["yo", "Yoruba"], ["ig", "Igbo"], ["igl", "Igala"], ["ar", "Arabic"], ["fr", "French"]];
const IDEAS = ["Nigeria", "Artificial intelligence", "Photosynthesis", "Entrepreneurship", "Public speaking", "Climate change"];
const langName = (id) => LANGUAGES.find(([key]) => key === id)?.[1] || "English";

export async function encyclopedia({ main, setTitle, query }) {
  setTitle("Simrah Encyclopedia", "/library");
  main.className = "main wide simrah-encyclopedia";
  let lang = LANGUAGES.some(([id]) => id === query.get("lang")) ? query.get("lang") : "en";
  let term = query.get("q") || "";
  let searchNo = 0, articleNo = 0, textScale = 1, theme = "paper";
  try { textScale = Math.max(0.9, Math.min(1.35, Number(localStorage.getItem("simrah-ency-text-size")) || 1)); } catch { /* storage may be disabled */ }
  try { if (["paper", "warm", "night"].includes(localStorage.getItem("simrah-ency-theme"))) theme = localStorage.getItem("simrah-ency-theme"); } catch { /* storage may be disabled */ }

  const search = h("input", { class: "input", type: "search", maxlength: 160, value: term, placeholder: "Search a subject, person, place or idea", "aria-label": "Search encyclopedia" });
  const language = h("select", { class: "input", "aria-label": "Encyclopedia language" }, LANGUAGES.map(([id, label]) => h("option", { value: id, selected: lang === id }, label)));
  const searchButton = h("button", { class: "btn", type: "submit" }, icon("search"), "Search for free");
  const form = h("form", { class: "ency-search" }, h("label", { class: "ency-search-input" }, icon("search"), search), language, searchButton);
  const message = h("p", { class: "small muted", "aria-live": "polite" }, "Search Wikipedia articles at no charge. Searching and reading use no AI.");
  const ideas = h("div", { class: "ency-ideas" }, h("span", { class: "tiny muted" }, "Try a topic"), ...IDEAS.map((idea) => h("button", { class: "chip", type: "button", onclick: () => { search.value = idea; runSearch(); } }, idea)));
  const resultList = h("div", { class: "ency-results" });
  const articleBox = h("section", { class: "ency-article", hidden: true });
  const aiEnabled = !!state.config?.ai?.enabled;

  const writeUrl = (article = "") => {
    const p = new URLSearchParams();
    if (term) p.set("q", term);
    if (lang !== "en") p.set("lang", lang);
    if (article) p.set("article", article);
    history.replaceState(history.state, "", `/library/encyclopedia${p.size ? `?${p}` : ""}`);
  };

  async function runSearch() {
    articleNo++;
    articleBox.hidden = true;
    articleBox.replaceChildren();
    resultList.hidden = false;
    term = search.value.trim().replace(/\s+/g, " ").slice(0, 160);
    if (term.length < 2) {
      resultList.replaceChildren();
      message.textContent = "Enter at least two characters to search.";
      return;
    }
    const requestNo = ++searchNo;
    const langAtRequest = lang;
    searchButton.disabled = true;
    message.textContent = `Searching the free ${langName(langAtRequest)} encyclopedia…`;
    resultList.replaceChildren(h("div", { class: "card flat" }, h("p", { class: "muted" }, "Looking up matching articles…")));
    writeUrl();
    try {
      const data = await api.get(`/api/encyclopedia/search?${new URLSearchParams({ q: term, lang: langAtRequest })}`);
      if (requestNo !== searchNo) return;
      message.textContent = data.results.length ? `${data.results.length} articles · sourced from Wikipedia · no AI used` : "No matching articles. Try a broader search or another language.";
      const cards = data.results.map((item) => {
        const button = h("button", { class: "ency-result-open", type: "button", onclick: () => openArticle(item.title) }, "Read article", icon("next"));
        return h("article", { class: "card flat ency-result" }, h("div", { class: "ency-result-copy" }, h("h3", null, item.title), item.excerpt ? h("p", { class: "small muted" }, item.excerpt) : null,
          h("a", { class: "tiny muted", href: item.url, target: "_blank", rel: "noopener noreferrer" }, "Source: Wikipedia contributors")), button);
      });
      resultList.replaceChildren(...(cards.length ? [h("h2", { class: "h3 ency-results-title" }, "Search results"), ...cards] : []));
    } catch (error) {
      if (requestNo !== searchNo) return;
      resultList.replaceChildren(h("div", { class: "notice error small" }, error.message));
      message.textContent = "The encyclopedia lookup did not finish.";
    } finally {
      if (requestNo === searchNo) searchButton.disabled = false;
    }
  }

  function articleParagraphs(extract) {
    const blocks = String(extract || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    return blocks.length ? blocks.map((p) => h("p", null, p)) : [h("p", { class: "muted" }, "This article has no text summary available. Open the original source for the full article.")];
  }

  async function openArticle(title) {
    const requestNo = ++articleNo;
    resultList.hidden = true;
    const langAtRequest = lang;
    articleBox.hidden = false;
    articleBox.replaceChildren(h("div", { class: "card" }, h("p", { class: "muted" }, "Opening the article…")));
    try {
      const data = await api.get(`/api/encyclopedia/article?${new URLSearchParams({ title, lang: langAtRequest })}`);
      if (requestNo !== articleNo) return;
      const sizeLabel = h("span", { class: "tiny muted", "aria-live": "polite" }, `${Math.round(textScale * 100)}% text`);
      const sizeDown = h("button", { class: "btn ghost small", type: "button", "aria-label": "Make text smaller", onclick: () => setTextSize(textScale - 0.1) }, "A−");
      const sizeUp = h("button", { class: "btn ghost small", type: "button", "aria-label": "Make text larger", onclick: () => setTextSize(textScale + 0.1) }, "A+");
      const themes = h("div", { class: "ency-themes" }, ["paper", "warm", "night"].map((t) => h("button", { class: `chip${theme === t ? " on" : ""}`, type: "button", "aria-pressed": String(theme === t), onclick: () => setTheme(t) }, { paper: "Paper", warm: "Warm", night: "Night" }[t])));
      const copy = h("div", { class: "ency-copy", "data-theme": theme, style: { "--ency-text-scale": String(textScale) } }, ...articleParagraphs(data.extract));
      const question = h("input", { class: "input", maxlength: 300, placeholder: "Optional: what would you like Simrah to explain?", "aria-label": "Ask Simrah about this article" });
      const explainResult = h("div", { class: "ency-explanation", hidden: true, "aria-live": "polite" });
      let explanationText = "";
      const articleExport = () => ({
        title: data.title,
        kind: "Simrah Encyclopedia article excerpt",
        subtitle: data.attribution,
        blocks: [heading(data.title), ...domBlocks(copy), ...(explanationText ? [heading("Simrah explains", 3), ...explanationText.split(/\n{2,}/).map((p) => para(p.trim())).filter((p) => p.runs[0].text)] : []),
          para(`${data.attribution}. The saved article text is an excerpt; open the original for the full page and references.`), para(`Wikipedia article: ${data.url}`)],
      });
      const saveArticle = exportButton(articleExport, { label: "Save PDF or Word", cls: "btn ghost small" });
      const sharePicture = h("button", { class: "btn ghost small", type: "button", onclick: () => openExport(articleExport, { only: "picture" }) }, icon("image"), "Save as picture");
      const explainButton = h("button", { class: "btn soft", type: "button", disabled: !aiEnabled }, icon("sparkle"), aiEnabled ? "Explain with Simrah" : "Simrah AI is off");
      explainButton.addEventListener("click", async () => {
        if (!aiEnabled) return;
        explainButton.disabled = true;
        explainResult.hidden = false;
        explainResult.replaceChildren(h("p", { class: "small muted" }, "Simrah is preparing a clear, detailed explanation…"));
        try {
          const r = await api.post("/api/encyclopedia/explain", { title: data.title, lang: langAtRequest, question: question.value.trim() });
          explanationText = r.answer || "";
          const parts = explanationText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
          explainResult.replaceChildren(...(parts.length ? parts.map((p) => h("p", null, p.replace(/^#{1,3}\s*/, ""))) : articleParagraphs(explanationText)));
        } catch (error) { explainResult.replaceChildren(h("p", { class: "notice error small" }, error.message)); }
        finally { explainButton.disabled = false; }
      });
      const closeArticle = () => { articleBox.hidden = true; articleBox.replaceChildren(); resultList.hidden = false; writeUrl(); resultList.scrollIntoView({ behavior: "smooth", block: "start" }); };
      const close = h("button", { class: "btn ghost small", type: "button", onclick: closeArticle }, icon("back"), "Back to results");
      const backToResults = h("button", { class: "btn ghost small", type: "button", onclick: closeArticle, "aria-label": "Return to search results" }, icon("back"), "Results");
      articleBox.replaceChildren(
        h("header", { class: "ency-article-head" }, h("div", null, h("p", { class: "eyebrow" }, `SIMRAH ENCYCLOPEDIA · ${langName(langAtRequest).toUpperCase()}`), h("h2", null, data.title), h("p", { class: "tiny muted" }, "A concise article view · open Wikipedia for full context and references.")), close),
        h("div", { class: "ency-reader-tools" }, h("div", { class: "row wrap", style: { gap: "6px", alignItems: "center" } }, sizeDown, sizeLabel, sizeUp), themes,
          h("div", { class: "row wrap", style: { gap: "6px" } }, backToResults, saveArticle, sharePicture,
            h("a", { class: "btn ghost small", href: data.url, target: "_blank", rel: "noopener noreferrer" }, "Open original article", icon("share")))),
        copy,
        h("p", { class: "ency-attribution" }, `${data.attribution}. Read the `, h("a", { href: data.historyUrl, target: "_blank", rel: "noopener noreferrer" }, "article history and contributors"), " or check the ", h("a", { href: "https://creativecommons.org/licenses/by-sa/4.0/", target: "_blank", rel: "noopener noreferrer" }, "CC BY-SA 4.0 licence"), ". Wikipedia is an independent community resource, not a professional advice service."),
        h("section", { class: "ency-explain" }, h("h3", null, icon("sparkle"), "Ask Simrah about this article"),
        h("p", { class: "tiny muted" }, aiEnabled ? "Search and reading are free. Simrah uses a low-cost model with minimal reasoning, sends only a short article excerpt and your question, and reuses the general explanation for this article when available." : "Article search and reading work for free; AI explanations are unavailable while the AI engine is off."),
          aiEnabled ? h("div", { class: "row wrap", style: { gap: "8px" } }, question, explainButton) : explainButton, explainResult),
      );
      writeUrl(data.title);
      articleBox.scrollIntoView({ behavior: "smooth", block: "start" });
      function setTextSize(next) {
        textScale = Math.max(0.9, Math.min(1.35, Math.round(next * 10) / 10));
        copy.style.setProperty("--ency-text-scale", String(textScale));
        sizeLabel.textContent = `${Math.round(textScale * 100)}% text`;
        try { localStorage.setItem("simrah-ency-text-size", String(textScale)); } catch { /* storage may be disabled */ }
      }
      function setTheme(next) {
        theme = next;
        copy.dataset.theme = next;
        themes.replaceChildren(...["paper", "warm", "night"].map((t) => h("button", { class: `chip${theme === t ? " on" : ""}`, type: "button", "aria-pressed": String(theme === t), onclick: () => setTheme(t) }, { paper: "Paper", warm: "Warm", night: "Night" }[t])));
        try { localStorage.setItem("simrah-ency-theme", theme); } catch { /* storage may be disabled */ }
      }
    } catch (error) {
      if (requestNo !== articleNo) return;
      articleBox.replaceChildren(h("div", { class: "notice error small" }, error.message));
    }
  }

  form.addEventListener("submit", (event) => { event.preventDefault(); runSearch(); });
  language.addEventListener("change", () => { lang = language.value; if (term) runSearch(); else writeUrl(); });
  ideas.addEventListener("click", (event) => { if (event.target.closest("button")) search.focus(); });
  main.replaceChildren(
    h("header", { class: "ency-hero" }, h("span", { class: "ency-mark" }, icon("search")), h("div", null,
      h("p", { class: "eyebrow" }, "SIMRAH"), h("h2", { class: "page-title" }, "Simrah Encyclopedia"),
      h("p", { class: "lead" }, "A free, multilingual starting point for understanding the world. Find a topic, read a concise article, then open the original source for its references."))),
    h("section", { class: "card ency-search-card" }, form, message, ideas),
    resultList, articleBox,
    h("p", { class: "tiny muted ency-footnote" }, "Search and reading use Wikimedia's public encyclopedia API and do not call Simrah's AI. Article text is credited to Wikipedia contributors; check linked sources for important decisions."));
  if (term) {
    search.value = term;
    await runSearch();
    const savedArticle = query.get("article");
    if (savedArticle) await openArticle(savedArticle);
  }
}
