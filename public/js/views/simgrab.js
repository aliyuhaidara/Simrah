import { state, go } from "../main.js";
import { h, icon } from "../ui.js";

const blockedHost = (host) => {
  const x = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!x || x === "localhost" || x.endsWith(".localhost") || x.endsWith(".local") || x.endsWith(".internal")) return true;
  if (x === "::1" || x === "::" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe8") || x.startsWith("fe9") || x.startsWith("fea") || x.startsWith("feb")) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(x);
  if (m) {
    const a = +m[1], b = +m[2];
    if ([a,b,+m[3],+m[4]].some((n) => n > 255)) return true;
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  return false;
};

export async function simgrabResearch({ main, setTitle }) {
  setTitle("SIMGRAB Research");
  const role = state.user?.role;
  const profileRole = state.user?.profile?.role;
  if (role !== "admin" && profileRole !== "researcher") {
    main.replaceChildren(h("section", { class: "card" }, h("div", { class: "row" }, icon("lock"), h("h2", null, "Authorised researchers only")), h("p", { class: "muted" }, "SIMGRAB Research is restricted to approved researcher accounts. Ask an administrator to grant research access."), h("a", { class: "btn", href: "/research", "data-link": "" }, "Return to Research")));
    return;
  }

  const urlInput = h("input", { class: "input", type: "url", placeholder: "https://example.org/file.zip", autocomplete: "url", spellcheck: "false" });
  const results = h("div", { class: "stack", "aria-live": "polite" });
  const run = h("button", { class: "btn", type: "button" }, icon("scan-search"), " Inspect resource");
  const note = h("p", { class: "muted small" }, "Tests are performed directly by this browser. Cross-origin CORS policy may prevent access to response details; this tool does not bypass authentication, DRM or access controls.");
  const addResult = (label, value) => h("div", { class: "row between", style: { gap: "12px", padding: "9px 0", borderBottom: "1px solid var(--border)" } }, h("span", { class: "muted small" }, label), h("strong", { class: "small", style: { textAlign: "right", overflowWrap: "anywhere" } }, String(value ?? "Not exposed")));
  run.addEventListener("click", async () => {
    run.disabled = true; run.textContent = "Inspecting…"; results.replaceChildren(h("p", { class: "muted" }, "Testing HEAD and a one-byte range request…"));
    const started = performance.now();
    try {
      const u = new URL(urlInput.value.trim());
      if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || blockedHost(u.hostname)) throw new Error("Enter a public HTTP or HTTPS URL without embedded credentials.");
      const inspect = async (method, headers = {}) => {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12000);
        try { return await fetch(u.href, { method, headers, mode: "cors", credentials: "omit", redirect: "follow", signal: controller.signal }); }
        finally { clearTimeout(timer); }
      };
      let head = null, range = null, headError = "", rangeError = "";
      try { head = await inspect("HEAD"); } catch (e) { headError = e.name === "AbortError" ? "Timed out" : "Blocked by browser/CORS or network"; }
      try { range = await inspect("GET", { Range: "bytes=0-0" }); } catch (e) { rangeError = e.name === "AbortError" ? "Timed out" : "Blocked by browser/CORS or network"; }
      const response = range || head;
      const rows = [
        ["Elapsed", ((performance.now() - started) / 1000).toFixed(2) + " s"],
        ["HEAD status", head ? head.status + " " + head.statusText : headError],
        ["Range GET status", range ? range.status + " " + range.statusText : rangeError],
        ["Content type", response?.headers.get("content-type") || "Not exposed"],
        ["Content length", response?.headers.get("content-length") || "Not exposed"],
        ["Accept-Ranges", response?.headers.get("accept-ranges") || "Not exposed"],
        ["Content-Range", response?.headers.get("content-range") || "Not exposed"],
        ["ETag", response?.headers.get("etag") || "Not exposed"],
        ["Last-Modified", response?.headers.get("last-modified") || "Not exposed"],
        ["Final URL", response?.url || u.href],
        ["Range interpretation", range?.status === 206 ? "Partial content supported" : range?.status === 200 ? "Server returned full response; range not honoured or hidden" : "Inconclusive"],
      ];
      results.replaceChildren(h("div", { class: "card flat" }, h("h3", null, "Inspection results"), ...rows.map(([k,v]) => addResult(k,v))));
      if (range?.body) await range.body.cancel().catch(() => {});
    } catch (e) {
      results.replaceChildren(h("div", { class: "card flat" }, h("p", { class: "form-error" }, e.message || "Inspection failed.")));
    } finally { run.disabled = false; run.replaceChildren(icon("scan-search"), " Inspect resource"); }
  });

  main.replaceChildren(
    h("section", { class: "card" }, h("div", { class: "row between wrap" }, h("div", null, h("h2", null, "SIMGRAB Research Laboratory"), h("p", { class: "muted small" }, "HTTP retrieval and downloader behaviour analysis")), h("span", { class: "chip-xp" }, icon("microscope"), " Research access")),
      h("p", null, "Inspect how a public resource responds to standard HTTP requests. Compare HEAD metadata with a one-byte Range request and observe what the browser exposes."),
      h("label", { class: "field" }, h("span", null, "Resource URL"), urlInput), run, note),
    results,
    h("section", { class: "card flat" }, h("h3", null, "Research notes"), h("ul", null,
      h("li", null, "A browser CORS error does not prove that a resource is unavailable; it means the browser cannot expose the response to this page."),
      h("li", null, "A 206 response is evidence that the server honoured the byte-range request."),
      h("li", null, "Resume requires stable validators and a server that consistently supports ranges."),
      h("li", null, "Redirects, cookies and authentication can change what a downloader receives; test only resources you are authorised to access.")))
  );
}
