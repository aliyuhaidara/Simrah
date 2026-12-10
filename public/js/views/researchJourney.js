// v2.30 Everything a study needs, from first idea to defence and publication, in order. Each stage shows what to do,
// the Simrah tools that do it with you (opened on your current project), and how far the project is. Plus a curated
// list of trusted research resources.
import { api } from "../api.js";
import { h, icon } from "../ui.js";
import { newProjectSheet } from "./research.js";

const ORDER = ["idea", "proposal", "literature", "data", "analysis", "writing", "revision", "done"];
// [title, what to do, icon, stage it belongs to, [[tool key, label] | [href, label, "link"]]]
const STAGES = [
  ["Choose a topic", "Find an area that matters, is researchable at your level, and has a gap.", "bulb", "idea", [["topics", "Find a research topic"], ["/research/gaps", "Find gaps in papers", "link"], ["/research/discover", "Discover papers", "link"]]],
  ["Refine your question", "Turn the idea into one clear, answerable question with objectives.", "target", "idea", [["question", "Sharpen my question"], ["objectives", "Aim, objectives and hypotheses"]]],
  ["Review the literature", "Read what is known, compare studies, and name the gap you will fill.", "book", "literature", [["library", "Search and upload papers", "tab"], ["askpaper", "Ask your library"], ["summarise", "Summarise a paper"], ["matrix", "Compare my sources"], ["/research/gaps", "Gap Finder", "link"], ["review", "Write the literature review"]]],
  ["Frame the study", "Choose the theory and show how your concepts connect.", "layers", "literature", [["framework", "Theoretical framework"], ["strategy", "Search strategy"]]],
  ["Plan the method", "Design, population, sampling, instruments, ethics and data handling.", "compass", "proposal", [["method", "Methodology"], ["sampling", "Sampling and sample size"], ["instrument", "Questionnaire or guide"], ["ethics", "Ethics and consent"], ["dmp", "Data management plan"]]],
  ["Write and defend the proposal", "A complete proposal, a timeline, a budget and slides for the defence.", "file", "proposal", [["proposal", "Write my full proposal"], ["timeline", "Work plan and timeline"], ["budget", "Research budget"], ["slides", "Defence slides"]]],
  ["Collect the data", "Run the instrument, pilot it, and keep the data safe.", "clipboard", "data", [["instrument", "Instrument"], ["/research/lab", "Sample size calculator", "link"], ["analyse", "Record findings", "tab"]]],
  ["Analyse", "Clean, describe and test the data, then interpret it honestly.", "chart", "analysis", [["analysis", "Plan my analysis"], ["/research/lab", "Statistics lab", "link"], ["results", "Write the results"]]],
  ["Write up", "Results, discussion, conclusion, abstract, and a polished, referenced thesis.", "pen", "writing", [["discussion", "Discussion"], ["conclusion", "Conclusion"], ["limitations", "Limitations"], ["abstract", "Abstract"], ["humanize", "Natural voice"], ["proofread", "Proofread"], ["refcheck", "Check references"]]],
  ["Defend and publish", "Prepare for the viva, choose a journal, submit and answer reviewers.", "award", "revision", [["defence", "Viva preparation"], ["journal", "Find target journals"], ["cover", "Cover letter"], ["response", "Reply to reviewers"], ["poster", "Conference poster"], ["grant", "Grant proposal"]]],
];

export async function researchJourney({ main, setTitle }) {
  setTitle("Research journey");
  main.className = "main rs-main rj";
  let projects = [];
  try { projects = (await api.get("/api/research/home")).projects || []; } catch { /* still show the journey */ }
  const active = projects.find((p) => p.stage !== "done") || projects[0] || null;
  const at = active ? ORDER.indexOf(active.stage) : -1;
  const toolHref = (k, kind) => (kind === "link" ? k : !active ? null : kind === "tab" ? `/research/p/${active.id}/${k}` : k === "askpaper" ? `/research/p/${active.id}/library?ask=1` : `/research/p/${active.id}/simrah?tool=${k}`);
  main.replaceChildren(
    active ? h("a", { class: "rj-active", href: `/research/p/${active.id}`, "data-link": "" }, icon("folder"), h("span", null, h("small", null, "Your current project"), h("b", null, active.title)), icon("next"))
      : h("button", { type: "button", class: "rj-active", onclick: () => newProjectSheet() }, icon("plus"), h("span", null, h("small", null, "No project yet"), h("b", null, "Start a project to open each tool on it")), icon("next")),
    h("ol", { class: "rj-list" }, ...STAGES.map(([title, what, ic, stage, tools], i) => {
      const si = ORDER.indexOf(stage), first = STAGES.findIndex((s) => s[3] === stage) === i;
      const state = at < 0 ? "" : si < at ? "done" : si === at && first ? "now" : "";
      return h("li", { class: "rj-stage " + state },
        h("span", { class: "rj-dot" }, state === "done" ? icon("check") : String(i + 1)),
        h("div", { class: "rj-body" }, h("div", { class: "rj-head" }, h("span", { class: "rj-ic" }, icon(ic)), h("b", null, title), state === "now" ? h("em", null, "You are here") : null), h("p", null, what),
          h("div", { class: "rj-tools" }, ...tools.map(([k, label, kind]) => { const href = toolHref(k, kind); return href ? h("a", { href, "data-link": "", class: "rj-tool" }, label) : h("button", { type: "button", class: "rj-tool", onclick: () => newProjectSheet() }, label); }))));
    })),
    h("a", { href: "/research/resources", "data-link": "", class: "bw3-findtool" }, icon("globe"), h("span", null, "Trusted research resources: databases, reference managers, statistics and journals")));
}

// [group, icon, [[name, what, url]]]
const RESOURCES = [
  ["Find literature", "search", [["Google Scholar", "The widest search across journals, theses and books", "https://scholar.google.com"], ["Semantic Scholar", "AI-assisted search with influential citations", "https://www.semanticscholar.org"], ["PubMed", "Biomedical and health research", "https://pubmed.ncbi.nlm.nih.gov"], ["African Journals Online (AJOL)", "Peer-reviewed African journals", "https://www.ajol.info"], ["DOAJ", "Directory of open access journals", "https://doaj.org"], ["CORE", "Millions of open access research papers", "https://core.ac.uk"], ["BASE", "Bielefeld Academic Search Engine", "https://www.base-search.net"], ["ERIC", "Education research", "https://eric.ed.gov"], ["SSRN", "Social science and law preprints", "https://www.ssrn.com"], ["arXiv", "Preprints in physics, maths, computing and more", "https://arxiv.org"], ["Europe PMC", "Life-science literature, full text", "https://europepmc.org"], ["JSTOR", "Journals and books in the humanities and sciences", "https://www.jstor.org"]]],
  ["Get the full text legally", "download", [["Unpaywall", "Finds free, legal copies of paywalled papers", "https://unpaywall.org"], ["Research4Life", "Free or low-cost journal access for institutions in Africa", "https://www.research4life.org"], ["OpenAlex", "The open index Simrah searches for you", "https://openalex.org"]]],
  ["Manage references", "quote", [["Zotero", "Free reference manager with Word plug-in", "https://www.zotero.org"], ["Mendeley", "Reference manager and PDF reader", "https://www.mendeley.com"], ["JabRef", "Open-source BibTeX manager", "https://www.jabref.org"]]],
  ["Collect data", "clipboard", [["KoboToolbox", "Free surveys that work offline in the field", "https://www.kobotoolbox.org"], ["ODK", "Open Data Kit for mobile data collection", "https://getodk.org"], ["Google Forms", "Quick online questionnaires", "https://forms.google.com"], ["LimeSurvey", "Open-source survey platform", "https://www.limesurvey.org"]]],
  ["Analyse data", "chart", [["JASP", "Free point-and-click statistics", "https://jasp-stats.org"], ["jamovi", "Free statistics built on R", "https://www.jamovi.org"], ["R and RStudio", "The standard for statistical computing", "https://posit.co/download/rstudio-desktop/"], ["PSPP", "Free alternative to SPSS", "https://www.gnu.org/software/pspp/"], ["G*Power", "Power analysis and sample size", "https://www.psychologie.hhu.de/arbeitsgruppen/allgemeine-psychologie-und-arbeitspsychologie/gpower"], ["Taguette", "Free qualitative coding", "https://www.taguette.org"], ["QualCoder", "Free qualitative data analysis", "https://github.com/ccbogel/QualCoder"]]],
  ["Report it properly", "check", [["EQUATOR Network", "Reporting guidelines for every study type", "https://www.equator-network.org"], ["PRISMA", "Systematic reviews and meta-analyses", "https://www.prisma-statement.org"], ["CONSORT", "Randomised trials", "https://www.consort-spirit.org"], ["STROBE", "Observational studies", "https://www.strobe-statement.org"], ["APA Style", "APA 7 rules and examples", "https://apastyle.apa.org"], ["Purdue OWL", "Academic writing and citation guides", "https://owl.purdue.edu"], ["Academic Phrasebank", "Phrases for each part of a paper", "https://www.phrasebank.manchester.ac.uk"]]],
  ["Choose a journal and publish", "send", [["Think. Check. Submit.", "Check a journal is trustworthy, not predatory", "https://thinkchecksubmit.org"], ["Scimago Journal Rank", "Journal rankings by field", "https://www.scimagojr.com"], ["Web of Science Master Journal List", "Is a journal indexed?", "https://mjl.clarivate.com"], ["Elsevier JournalFinder", "Journals that match your abstract", "https://journalfinder.elsevier.com"], ["ORCID", "Your permanent researcher ID", "https://orcid.org"], ["OSF", "Preregister studies and share data", "https://osf.io"]]],
  ["Funding", "coins", [["TETFund", "Nigerian research and institution-based grants", "https://tetfund.gov.ng"], ["African Academy of Sciences", "Grants and fellowships for African researchers", "https://www.aasciences.africa"], ["Wellcome", "Health research funding", "https://wellcome.org/grant-funding"], ["Gates Foundation Grand Challenges", "Global health and development", "https://gcgh.grandchallenges.org"]]],
];

export function researchResources({ main, setTitle }) {
  setTitle("Research resources");
  main.className = "main rs-main rj";
  main.replaceChildren(
    h("p", { class: "small muted" }, "Trusted, mostly free tools researchers use worldwide. They open in a new tab. Simrah's own tools (search, library, statistics, citations, writing) work inside your projects."),
    ...RESOURCES.map(([g, ic, list]) => h("section", { class: "bw3-group" }, h("h2", null, g),
      h("div", { class: "rj-res" }, ...list.map(([n, s, url]) => h("a", { class: "rj-res-a", href: url, target: "_blank", rel: "noopener" }, h("span", { class: "rj-res-ic" }, icon(ic)), h("span", null, h("b", null, n), h("small", null, s)), icon("next")))))));
}
