// v2.18 Research lab: stats calculator, citation formatter, and top-5 app comparison.
import { h, icon, toast } from "../ui.js";
import { mean, sd, median, variance, tTest, pearson } from "../research/stats.js";

// --- Citation formatter ---
const cite = {
  APA7: (f) => `${f.authors} (${f.year}). ${f.title}. ${f.journal ? `*${f.journal}*` : ""}${f.volume ? `, *${f.volume}*` : ""}${f.issue ? `(${f.issue})` : ""}${f.pages ? `, ${f.pages}` : ""}. ${f.doi ? `https://doi.org/${f.doi}` : ""}`.replace(/\s+/g, " ").trim(),
  Harvard: (f) => `${f.authors} (${f.year}) '${f.title}', *${f.journal || ""}*${f.volume ? `, ${f.volume}` : ""}${f.issue ? `(${f.issue})` : ""}${f.pages ? `, pp. ${f.pages}` : ""}.`.replace(/\s+/g, " ").trim(),
  IEEE: (f) => `${f.authors}, "${f.title}," *${f.journal || ""}*${f.volume ? `, vol. ${f.volume}` : ""}${f.issue ? `, no. ${f.issue}` : ""}${f.pages ? `, pp. ${f.pages}` : ""}, ${f.year}.`.replace(/\s+/g, " ").trim(),
  MLA: (f) => `${f.authors}. "${f.title}." *${f.journal || ""}*${f.volume ? ` ${f.volume}` : ""}${f.issue ? `.${f.issue}` : ""} (${f.year})${f.pages ? `: ${f.pages}` : ""}.`.replace(/\s+/g, " ").trim(),
  Chicago: (f) => `${f.authors}. "${f.title}." *${f.journal || ""}*${f.volume ? ` ${f.volume}` : ""}${f.issue ? `, no. ${f.issue}` : ""} (${f.year})${f.pages ? `: ${f.pages}` : ""}.`.replace(/\s+/g, " ").trim(),
  Vancouver: (f) => `${f.authors}. ${f.title}. ${f.journal || ""}. ${f.year}${f.volume ? `;${f.volume}` : ""}${f.issue ? `(${f.issue})` : ""}${f.pages ? `:${f.pages}` : ""}.`.replace(/\s+/g, " ").trim(),
};

function sampleSize(alpha, power, effect) {
  const za = alpha === 0.01 ? 2.576 : alpha === 0.1 ? 1.645 : 1.96;
  const zb = power === 0.9 ? 1.282 : power === 0.95 ? 1.645 : 0.842;
  return Math.ceil(2 * ((za + zb) / effect) ** 2);
}

function parseNums(text) {
  return text.trim().split(/[\s,;\n]+/).map(Number).filter((n) => !isNaN(n) && isFinite(n));
}

function fmt2(n) { return typeof n === "number" ? n.toFixed(4) : n; }

// --- App comparison data ---
const APPS = [
  {
    name: "Elicit",
    focus: "Evidence synthesis & literature screening",
    strengths: ["Automates PICO-based literature extraction", "Evidence tables from full papers", "Zero-shot summarisation of PDFs"],
    limits: ["No writing assistance", "Limited to Semantic Scholar index", "No citation formatting", "No African literature focus"],
    simrah: "Simrah adds evidence matrices, methodology guidance, and full chapter drafts alongside the literature search, then writes the submission. It searches OpenAlex (broader than Semantic Scholar) and focuses on locally relevant research.",
    icon: "search",
  },
  {
    name: "Consensus",
    focus: "AI-powered literature search with consensus meters",
    strengths: ["Consensus percentage across papers", "Yes/No signal for research questions", "Direct paper links"],
    limits: ["Yes/No framing oversimplifies complex questions", "No document uploads", "No writing tools", "No African or low-income-country index"],
    simrah: "Simrah goes beyond a consensus signal — it analyses tension between studies, synthesises into a full literature review section, and then keeps working through methodology, data, and writing. The researcher steers every step.",
    icon: "chart",
  },
  {
    name: "SciSpace",
    focus: "Read, summarise and ask questions about papers",
    strengths: ["Inline PDF annotation", "Chat with any paper", "Quick plain-English summaries"],
    limits: ["Single-paper focus — no cross-library synthesis", "No research planning or writing pipeline", "No stats or citation tools", "Cannot co-author a chapter"],
    simrah: "Simrah does what SciSpace does for a single paper, but across the whole library — synthesising sources into a coherent argument and then writing, citing, and structuring the submission. The 'chat over your library' tool covers the same use case at project scale.",
    icon: "book",
  },
  {
    name: "ResearchRabbit",
    focus: "Reference discovery and citation mapping",
    strengths: ["Visual citation network", "Finds papers through reference chains", "Tracks new papers on saved topics"],
    limits: ["Discovery only — no reading, writing or analysis", "No local document upload", "Network relies on Semantic Scholar"],
    simrah: "Simrah uses OpenAlex for the same discovery and adds the full chain: read the found papers, extract evidence, synthesise, write. The researcher does not leave the tool to find papers and return to write.",
    icon: "layers",
  },
  {
    name: "Scite",
    focus: "Citation context and smart reference checking",
    strengths: ["Distinguishes supporting vs contradicting citations", "Smart reference lists with context excerpts", "Retraction alerts"],
    limits: ["Expensive for researchers in lower-income countries", "Coverage depends on journal agreements", "No writing pipeline"],
    simrah: "Simrah's claim-check tool searches for evidence for and against a claim at no extra cost per check. Because Simrah also writes the chapter, it places the evidence in context and flags contradictions in the narrative — not just in the citation list.",
    icon: "check",
  },
];

function appCard(app) {
  return h("article", { class: "rs-app-card" },
    h("div", { class: "rs-app-head" }, h("span", { class: "rs-app-ic" }, icon(app.icon)), h("b", null, app.name)),
    h("p", { class: "rs-app-focus" }, app.focus),
    h("div", { class: "rs-app-cols" },
      h("div", null,
        h("h5", null, "Strengths"),
        h("ul", null, ...app.strengths.map((s) => h("li", null, s)))),
      h("div", null,
        h("h5", null, "Limitations"),
        h("ul", null, ...app.limits.map((l) => h("li", null, l))))),
    h("div", { class: "rs-app-simrah" },
      h("b", null, icon("sparkle"), " How Simrah improves on this"),
      h("p", null, app.simrah)));
}

export async function researchApps({ main, setTitle }) {
  setTitle("Research tools");
  main.className = "main rs-main";
  main.replaceChildren(
    h("div", { class: "rs-apps-page" },
      h("header", { class: "rs-apps-head" },
        h("h1", null, "Top academic research tools — and how Simrah improves on each"),
        h("p", { class: "muted" }, "Elicit, Consensus, SciSpace, ResearchRabbit and Scite are the leading AI research assistants. Each is excellent at one thing. Simrah covers all five use cases inside a single project workspace, adds co-authoring and autopilot, and keeps the researcher in control at every step.")),
      h("div", { class: "rs-app-grid" }, ...APPS.map(appCard)),
      h("div", { class: "rs-app-cta" },
        h("a", { class: "btn big", href: "/research", "data-link": "" }, icon("flask"), "Open my research"))));
}

export async function researchLab({ main, setTitle }) {
  setTitle("Research lab");
  main.className = "main rs-main";

  // --- Citation tool ---
  const fields = ["authors", "year", "title", "journal", "volume", "issue", "pages", "doi"];
  const cinputs = {};
  const citeOut = h("div", { class: "rs-lab-cite-out" });
  let citeStyle = "APA7";

  fields.forEach((f) => {
    cinputs[f] = h("input", { class: "input", placeholder: f, maxlength: 300 });
  });

  const styleSelect = h("select", { class: "input" }, Object.keys(cite).map((s) => h("option", { value: s, selected: s === citeStyle }, s)));
  styleSelect.addEventListener("change", () => { citeStyle = styleSelect.value; updateCite(); });

  const updateCite = () => {
    const f = Object.fromEntries(fields.map((k) => [k, cinputs[k].value.trim()]));
    if (!f.authors || !f.year || !f.title) { citeOut.textContent = "Fill in authors, year and title."; return; }
    try {
      const formatted = cite[citeStyle]?.(f) || "";
      citeOut.textContent = formatted;
    } catch (e) { citeOut.textContent = "Could not format."; }
  };

  fields.forEach((f) => cinputs[f].addEventListener("input", updateCite));

  const copyBtn = h("button", { class: "btn soft small", type: "button" }, icon("copy"), "Copy");
  copyBtn.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(citeOut.textContent); toast("Citation copied."); } catch { toast("Select and copy the text manually."); }
  });

  // --- Stats tool ---
  const dataA = h("textarea", { class: "input", rows: 2, placeholder: "Group A data: e.g. 12 15 14 11 16" });
  const dataB = h("textarea", { class: "input", rows: 2, placeholder: "Group B data (for t-test/correlation)" });
  const statsOut = h("div", { class: "rs-lab-stats-out" });
  // v2.30 a CSV or spreadsheet export can fill the groups: the first column goes to A, the second (if any) to B.
  const labUp = h("span");
  import("../research/fileText.js").then(({ uploadInto }) => labUp.append(uploadInto(h, icon, toast, dataA, { label: "Upload data (CSV or text)", multiple: false, onText: (text) => {
    const rows = text.split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((x) => x.trim())).filter((r) => r.some((x) => x !== "" && Number.isFinite(Number(x))));
    dataA.value = rows.map((r) => r[0]).filter((x) => Number.isFinite(Number(x)) && x !== "").join(" ");
    dataB.value = rows.map((r) => r[1]).filter((x) => x !== undefined && x !== "" && Number.isFinite(Number(x))).join(" ");
    toast(`Read ${rows.length} rows.`); runStats();
  } })));

  const runStats = () => {
    const a = parseNums(dataA.value);
    if (a.length < 2) { statsOut.textContent = "Enter at least 2 numbers in Group A."; return; }
    const b = parseNums(dataB.value);
    const rows = [
      ["Count", a.length],
      ["Mean", fmt2(mean(a))],
      ["Median", fmt2(median(a))],
      ["SD", fmt2(sd(a))],
      ["Variance", fmt2(variance(a))],
      ["Min", Math.min(...a)],
      ["Max", Math.max(...a)],
    ];
    if (b.length >= 2) {
      rows.push(["", ""], ["Group B mean", fmt2(mean(b))], ["Group B SD", fmt2(sd(b))]);
      if (b.length === a.length) rows.push(["Pearson r", fmt2(pearson(a, b))]);
      rows.push(["t-statistic", fmt2(tTest(a, b))]);
    }
    statsOut.replaceChildren(h("table", { class: "rs-lab-table" }, h("tbody", null, ...rows.map(([k, v]) =>
      k ? h("tr", null, h("td", null, k), h("td", null, String(v))) : h("tr", null, h("td", { colspan: 2 }, h("hr", null)))))));
  };

  h("button", { class: "btn", type: "button", onclick: runStats }, "Run").addEventListener;
  const statsBtn = h("button", { class: "btn", type: "button", onclick: runStats }, icon("chart"), "Calculate");

  // --- Sample size ---
  const ssAlpha = h("select", { class: "input" }, [["0.05", "α = 0.05 (95%)"], ["0.01", "α = 0.01 (99%)"], ["0.1", "α = 0.10 (90%)"]].map(([v, l]) => h("option", { value: v }, l)));
  const ssPower = h("select", { class: "input" }, [["0.8", "Power = 80%"], ["0.9", "Power = 90%"], ["0.95", "Power = 95%"]].map(([v, l]) => h("option", { value: v }, l)));
  const ssEffect = h("select", { class: "input" }, [["0.2", "Small (d = 0.2)"], ["0.5", "Medium (d = 0.5)"], ["0.8", "Large (d = 0.8)"]].map(([v, l]) => h("option", { value: v }, l)));
  const ssOut = h("div", { class: "rs-lab-stats-out" });
  const ssBtn = h("button", { class: "btn", type: "button", onclick: () => {
    const n = sampleSize(Number(ssAlpha.value), Number(ssPower.value), Number(ssEffect.value));
    ssOut.textContent = `Recommended sample size: ${n} per group (${n * 2} total).`;
  } }, icon("list"), "Calculate");

  // v2.18.3 one tool at a time, chosen from a segmented control; compact inputs and a result card that stays in view.
  const LABELS = { authors: "Authors (Surname, A. B.; …)", year: "Year", title: "Title", journal: "Journal", volume: "Volume", issue: "Issue", pages: "Pages", doi: "DOI" };
  fields.forEach((f) => { cinputs[f].placeholder = LABELS[f]; cinputs[f].setAttribute("aria-label", LABELS[f]); });
  dataA.setAttribute("aria-label", "Group A"); dataB.setAttribute("aria-label", "Group B");
  const small = (...ch) => h("div", { class: "rx-grid2" }, ...ch);
  const lab = (t, el) => h("label", { class: "rx-lab" }, h("span", null, t), el);
  const result = (...ch) => h("div", { class: "rx-result" }, ...ch);
  const PANELS = {
    cite: () => h("div", { class: "rx-panel" },
      h("p", { class: "rx-hint" }, "Type the details and the reference formats itself."),
      h("div", { class: "rx-grid2" }, ...["year", "volume", "issue", "pages"].map((f) => cinputs[f])),
      h("div", { class: "rx-stackf" }, cinputs.authors, cinputs.title, cinputs.journal, cinputs.doi),
      lab("Style", styleSelect),
      result(h("small", null, "Formatted reference"), citeOut, copyBtn)),
    stats: () => h("div", { class: "rx-panel" },
      h("p", { class: "rx-hint" }, "Paste numbers separated by spaces, commas or new lines. Add a second group for a t-test and correlation."),
      h("div", { class: "rx-stackf" }, dataA, dataB), labUp, statsBtn, result(statsOut)),
    size: () => h("div", { class: "rx-panel" },
      h("p", { class: "rx-hint" }, "How many participants do you need to compare two groups?"),
      small(lab("Significance", ssAlpha), lab("Power", ssPower)), lab("Expected effect", ssEffect), ssBtn, result(ssOut)),
  };
  let which = "cite"; const body = h("div", null);
  const seg = h("div", { class: "rx-seg", role: "tablist" });
  const draw = () => {
    seg.replaceChildren(...[["cite", "Cite", "quote"], ["stats", "Stats", "chart"], ["size", "Sample", "list"]].map(([k, l, ic]) =>
      h("button", { type: "button", role: "tab", "aria-selected": String(which === k), class: which === k ? "on" : "", onclick: () => { which = k; draw(); } }, icon(ic), l)));
    body.replaceChildren(PANELS[which]()); if (which === "cite") updateCite();
  };
  draw();
  main.replaceChildren(h("div", { class: "rx-page" },
    // v2.33 the three writing checks, first in the lab.
    h("div", { class: "rs-check-row" }, [["critique", "Critique my writing", "eye"], ["plagiarism", "Plagiarism check", "shield"], ["humanize", "Natural voice", "user"]].map(([k, l, ic]) => h("a", { class: "btn soft", href: `/research/${k}`, "data-link": "" }, icon(ic), l))),
    h("header", { class: "rx-ph" }, h("div", null, h("h1", null, "Lab"), h("p", null, "Quick tools you reach for while you research."))),
    seg, body,
    h("a", { class: "rx-link", href: "/research/apps", "data-link": "" }, icon("search"), "Compare other research apps", icon("next"))));
}
