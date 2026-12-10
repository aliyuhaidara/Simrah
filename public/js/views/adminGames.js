// v1.64 Administration → Brain training games: switch each game on or off for everyone, and see how much each one is
// played. A single learner's games are set on their own page (a learner → Access → Brain training games).
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const GROUPS = [
  ["Board and card games", ["whot", "wordgrid", "chess", "ludo", "draughts", "ayo"]],
  ["Puzzles", ["picwords", "codebreak", "nonogram", "sudoku", "trivia"]],
  ["Quick exercises", ["sequence", "memory", "quickmaths", "word", "colour", "schulte", "merge"]],
  ["With Simrah's AI", ["secret", "teach", "riddles"]],
];

export async function adminGames({ main, setTitle }) {
  setTitle("Brain training games", "/admin");
  main.className = "main narrow";
  const d = await api.get("/api/admin/games");
  const byId = Object.fromEntries(d.games.map((g) => [g.id, g]));
  const row = (g) => {
    const box = h("input", { type: "checkbox", checked: g.on });
    box.addEventListener("change", async () => {
      try { await api.put("/api/admin/games", { games: { [g.id]: box.checked } }); g.on = box.checked; toast(`${g.name} is ${box.checked ? "on" : "off"} for everyone`); } catch (e) { box.checked = !box.checked; toast(e.message); }
    });
    return h("label", { class: "switch-row" },
      h("span", null, h("b", null, g.name), h("small", null, g.plays ? `${g.plays.toLocaleString()} play${g.plays === 1 ? "" : "s"} by ${g.people} learner${g.people === 1 ? "" : "s"} in the last 30 days` : "Not played in the last 30 days")),
      h("span", { class: "switch" }, box, h("i")));
  };
  main.replaceChildren(
    h("div", { class: "page-head" }, h("h1", null, "Brain training games"), h("p", { class: "muted" }, "A game that is off disappears from Brain training for every learner (administrators still see it, to try it). To switch a game on or off for one learner only, open that learner and use Access → Brain training games.")),
    ...GROUPS.map(([title, ids]) => h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, title), ...ids.filter((id) => byId[id]).map((id) => row(byId[id])))),
    h("p", { class: "small muted" }, icon("help"), " The whole of Brain training can be switched off in App settings → Features."));
}
