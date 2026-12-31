// Administration → Coding agent: one place for Simrah's coding environments — the SIMCODE playground (/code-studio) and the
// Coding Agent in Simrah AI. Their switches (same saved setting as Apps and features), the model and tool rounds the agent
// runs on (moved here from Jobs and data), and how it works: the same disciplines as Claude Code and Codex — plan with
// todos, read before editing, exact-match edits checkpointed and undoable, run to verify, reusable skill notes.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

export async function adminCoding({ main, setTitle }) {
  setTitle("Coding agent", "/admin");
  if (!document.getElementById("work-style")) document.head.append(h("link", { id: "work-style", rel: "stylesheet", href: "/css/work.css?v=3.8.0" }));
  main.className = "main wide admin-page";
  let w; try { w = await api.get("/api/admin/work"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  // The app switches need monitor rights (the same API as Apps and features); without them this page still manages the model and rounds.
  let c = null; try { c = await api.get("/api/admin/control"); } catch { c = null; }
  const draw = () => main.replaceChildren(view());
  draw();

  function view() {
    const p = w.policy;
    /** One environment switch, saving to the same feature settings as Apps and features. */
    const envSwitch = (key, title, sub) => {
      const input = h("input", { type: "checkbox", checked: c.features[key] !== false });
      input.addEventListener("change", async () => {
        try { await api.put("/api/admin/control", { features: { [key]: input.checked } }); toast(`${title} is ${input.checked ? "on" : "off"} for everyone.`); }
        catch (e) { input.checked = !input.checked; toast(e.message || "That didn't work."); }
      });
      return h("label", { class: "switch-row" }, h("span", null, h("b", null, title), h("small", null, sub)), h("span", { class: "switch" }, input, h("i")));
    };

    /* the two environments */
    const envCard = c
      ? h("section", { class: "card stack" }, h("h3", null, "The coding environments"),
        envSwitch("coding", "Coding Studio (SIMCODE playground)", "The multi-file editor with sandboxed preview, console, templates and the AI tutor. Runs code on the person's own phone."),
        envSwitch("codingAgent", "Coding Agent in Simrah AI", "Simrah builds, debugs and reviews code for people in Chat, working inside their open SIMCODE project through the playground."))
      : h("section", { class: "card stack" }, h("h3", null, "The coding environments"),
        h("p", { class: "small muted", style: { margin: 0 } }, "Coding Studio and the Coding Agent are switched in Administration → Apps and features; only full and super administrators can change app switches, so they are not shown here for your account."));

    /* how it works — the industry conventions the loop follows */
    const rule = (t, s) => h("div", null, h("b", null, t), h("br"), h("small", { class: "muted" }, s));
    const howCard = h("section", { class: "card stack" },
      h("h3", null, "How the agent works"),
      h("p", { class: "small muted", style: { margin: 0 } }, "Built to the same disciplines as Claude Code and Codex:"),
      h("div", { class: "stack" },
        rule("Plans before acting", "Long jobs keep a to-do list; each step is announced in one short sentence."),
        rule("Reads before changing", "Finds code with grep and reads it first; edits must match the existing text exactly, never a blind rewrite."),
        rule("Every change is undoable", "Each write, edit, delete or rename is checkpointed; diff shows what changed and undo restores it."),
        rule("Verifies by running", "Runs the project in the sandboxed SIMCODE preview after changing, fixes what errors, and reports only what tool results show."),
        rule("Learns and reuses", "Saves reusable lessons as skills, with expert guides (testing, debugging, security, UI design…) read once when they fit."),
        rule("Safe by default", "No real shell, git or package installer; the preview has no internet; the terminal is a fixed safe subset of commands.")),
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn", href: "/code-studio", "data-link": "" }, icon("code"), "Open the SIMCODE playground"),
        h("a", { class: "btn flat", href: "/admin/agent", "data-link": "" }, "AI & agent control"),
        h("a", { class: "btn flat", href: "/admin/work", "data-link": "" }, "Jobs, plugins and usage")));

    /* model and rounds — moved here from Jobs and data */
    const model = h("input", { class: "input", type: "text", value: p.codingModel || "", placeholder: "e.g. deepseek/deepseek-chat", autocomplete: "off", spellcheck: false, maxlength: 160, pattern: "[a-zA-Z0-9._:/-]*", title: "Use letters, numbers, dots, underscores, colons, slashes, or hyphens.", "aria-label": "Coding Agent AI model" });
    const rounds = h("label", { class: "field" }, h("span", null, "Tool rounds per coding job"),
      h("input", { class: "input", type: "number", min: 0, max: 6, value: p.agentRounds }),
      h("small", { class: "muted" }, "How many times the agent may call tools before answering. A coding job always gets at least 8; 0 keeps that minimum."));
    const saveBtn = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
    saveBtn.addEventListener("click", async () => {
      if (!model.checkValidity()) return toast(model.title);
      try {
        const r = await api.put("/api/admin/work", { policy: { codingModel: model.value.trim(), agentRounds: +rounds.querySelector("input").value } });
        w.policy = r.policy; toast("Coding agent settings saved.");
      } catch (e) { toast(e.message || "That didn't work."); }
    });
    const modelCard = h("section", { class: "card stack" },
      h("h3", null, "Model and tool rounds"),
      h("label", { class: "field" }, h("span", null, "Coding Agent model (separate from regular chat)"), model,
        h("small", { class: "muted" }, `Enter the model ID supported by your AI provider${w.modelOptions?.length ? ` (configured: ${w.modelOptions.map((m) => m.id).join(", ")})` : ""}. Leave blank to use the main model.`)),
      h("div", { class: "row wrap", style: { gap: "10px", alignItems: "flex-end" } }, rounds, saveBtn));

    return h("div", { class: "aw" },
      h("p", { class: "muted small" }, "Everything for Simrah's coding environments in one page: what is switched on, the model and rounds the Coding Agent runs on, and the safeguards it works by."),
      envCard, modelCard, howCard);
  }
}