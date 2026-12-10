// v2.18.3 Discover: search 250 million papers (OpenAlex), read the abstract, and save to any project.
import { api } from "../api.js";
import { go } from "../main.js";
import { h, icon, toast, sheet } from "../ui.js";
import { newProjectSheet } from "./research.js";

const clip = (s, n) => String(s || "").length > n ? String(s || "").slice(0, n - 1) + "…" : String(s || "");
const IDEAS = ["effect of mobile learning on student achievement", "machine learning in healthcare diagnosis", "climate change adaptation smallholder farmers", "microfinance and poverty reduction"];

export async function researchDiscover({ main, setTitle }) {
  setTitle("Discover");
  main.className = "main rs-main";
  let projects = [];
  try { projects = (await api.get("/api/research/projects")).projects || []; } catch { /* the search still works */ }
  const input = h("input", { class: "rx-search big", type: "search", placeholder: "Search papers, topics or paste a DOI", "aria-label": "Search papers", enterkeyhint: "search" });
  const out = h("div", { class: "rx-results" });
  let busy = false;

  async function save(w, btn) {
    const put = async (proj) => {
      btn.disabled = true;
      try {
        const r = await api.post(`/api/research/projects/${proj.id}/items`, { kind: "source", title: w.title, body: [w.abstract, (w.authors || []).join(", "), w.year].filter(Boolean).join("\n"), author: "learner", data: w });
        btn.replaceChildren(icon("check"), document.createTextNode(r?.duplicate ? `In library · S${r.number}` : "Saved")); btn.classList.add("done");
        toast(r?.duplicate ? `Already in ${clip(proj.title, 30)} as S${r.number}.` : `Saved to ${clip(proj.title, 30)}.`);
      } catch (e) { toast(e.message); btn.disabled = false; }
    };
    if (!projects.length) return newProjectSheet((proj) => { projects = [proj]; put(proj); });
    if (projects.length === 1) return put(projects[0]);
    await sheet("Save to which project?", (close) => h("div", { class: "rx-pick" }, projects.map((proj) =>
      h("button", { type: "button", onclick: () => { close(); put(proj); } }, h("b", null, proj.title), h("small", null, proj.field || "Project"), icon("next")))));
  }
  const card = (w) => {
    let open = false;
    const abs = h("p", { class: "rx-abs" }, clip(w.abstract || "No abstract available.", 260));
    const more = w.abstract && w.abstract.length > 260 ? h("button", { class: "rx-more", type: "button", onclick: () => { open = !open; abs.textContent = open ? w.abstract : clip(w.abstract, 260); more.textContent = open ? "Show less" : "Read more"; } }, "Read more") : null;
    const btn = h("button", { class: "rx-save", type: "button" }, icon("plus"), "Save"); btn.addEventListener("click", () => save(w, btn));
    return h("article", { class: "rx-paper" },
      h("b", null, w.title), h("small", null, [(w.authors || []).slice(0, 3).join(", ") + ((w.authors || []).length > 3 ? " et al." : ""), w.year, w.venue].filter(Boolean).join(" · ")),
      abs, more,
      h("div", { class: "rx-paper-foot" }, h("span", null, w.cited != null ? `${Number(w.cited).toLocaleString("en-NG")} citations` : ""), w.openAccess ? h("span", { class: "oa" }, "Open access") : null,
        w.pdfUrl ? h("a", { href: w.pdfUrl, target: "_blank", rel: "noopener" }, "PDF") : (w.doi ? h("a", { href: `https://doi.org/${w.doi.replace(/^https?:\/\/doi.org\//, "")}`, target: "_blank", rel: "noopener" }, "DOI") : null), btn));
  };
  // v2.22 more than the first ten results ("Load more"), and a failed search can be retried in place.
  let page = 1, last = "";
  async function run(term, more = false) {
    term = more ? last : (term || input.value).trim(); if (!term || busy) return; busy = true; input.value = term;
    if (!more) { page = 1; last = term; }
    const wait = h("div", { class: "rx-none" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), h("span", null, more ? "Loading more…" : "Searching…"));
    if (more) { out.querySelector(".rx-loadmore")?.remove(); out.append(wait); } else out.replaceChildren(wait);
    try {
      const doi = /(10\.\d{4,9}\/\S+)/.exec(term);
      const r = doi ? { works: [await api.get(`/api/research/work?doi=${encodeURIComponent(doi[1])}`)] } : await api.get(`/api/research/search?q=${encodeURIComponent(term)}&page=${page}`);
      const ws = (r.works || []).filter(Boolean);
      wait.remove();
      if (!more && !ws.length) out.replaceChildren(h("div", { class: "rx-none" }, icon("search"), h("b", null, "No papers found"), h("span", null, "Try fewer or broader words.")));
      else out.append(...ws.map(card));
      if (r.meta?.more) out.append(h("button", { class: "btn ghost rx-loadmore", type: "button", onclick: () => { page++; run("", true); } }, icon("down"), "Load more papers"));
    } catch (e) {
      wait.remove(); if (more) page--;
      const fail = h("div", { class: "rx-none" }, icon("search"), h("b", null, "Search failed"), h("span", null, e.message), h("button", { class: "btn soft small", type: "button", onclick: () => { fail.remove(); busy = false; run(term, more); } }, icon("refresh"), "Try again"));
      more ? out.append(fail) : out.replaceChildren(fail);
    }
    finally { busy = false; }
  }
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
  const go1 = h("button", { class: "rx-go", type: "button", "aria-label": "Search" }, icon("search")); go1.addEventListener("click", () => run());
  out.replaceChildren(h("div", { class: "rx-ideas" }, h("p", null, "Try a search"), IDEAS.map((t) => h("button", { type: "button", onclick: () => run(t) }, icon("search"), t))));
  main.replaceChildren(h("div", { class: "rx-page" }, h("header", { class: "rx-ph" }, h("div", null, h("h1", null, "Discover"), h("p", null, "Search millions of papers and save the best to a project."))),
    h("div", { class: "rx-searchrow" }, input, go1), out));
}
