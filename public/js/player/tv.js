// v2.51 Simrah Player: free live TV, sports and radio. Channels that broadcasters stream openly (the iptv-org directory, plus picks chosen by
// administrators) and stations from radio-browser.info. Simrah hosts and records none of them.
import { api } from "../api.js";
import { h, icon } from "../ui.js";
import { LS, S, flag, playItem, reduced } from "./core.js";

/* ---------- Live TV ---------- */
const favs = () => LS.get("smp-favs", {});
const toggleFav = (c) => { const f = favs(); if (f[c.id]) delete f[c.id]; else f[c.id] = { id: c.id, name: c.name, logo: c.logo, country: c.country, cats: c.cats, streams: c.streams, url: c.url, kind: c.kind || "tv", tags: c.tags }; LS.set("smp-favs", f); return !!f[c.id]; };
const FOOTBALL = "Free live football: matches show only when a free-to-air broadcaster streams them openly, so which games are on depends on each channel's rights in your country.";

export function tvTab(body, mode = "tv") {
  const sports = mode === "sports";
  let cat = sports ? "sports" : LS.get("smp-tvcat", ""), country = LS.get("smp-tvcountry", ""), q = "", page = 0, seq = 0, showFav = false, sport = sports ? LS.get("smp-sport", "") : "", hausa = false;
  const search = h("input", { class: "input", type: "search", placeholder: sports ? "Search sports channels: SuperSport, beIN, NBA, cricket…" : "Search channels: news, Arise, Al Jazeera, kids…", "aria-label": "Search channels", enterkeyhint: "search" });
  const sel = h("select", { class: "input smp-country", "aria-label": "Country" });
  const chips = h("div", { class: "smp-chips", role: "tablist", "aria-label": "Categories" });
  const note = h("p", { class: "smp-note hidden" });
  const grid = h("div", { class: "smp-channels" });
  const more = h("button", { type: "button", class: "btn soft hidden" }, "Show more channels");
  let timer = 0;
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); page = 0; load(); }, 350); });
  sel.addEventListener("change", () => { country = sel.value; LS.set("smp-tvcountry", country); page = 0; load(); });
  more.addEventListener("click", () => { page++; load(true); });
  const shelf = h("div", { class: "smp-shelf" }), leagues = h("div", { class: "smp-leagues" });
  body.append(...(sports ? [] : [shelf]), h("div", { class: "smp-filters" }, search, sel), chips, note, grid, more, ...(sports ? [leagues] : []),
    h("p", { class: "smp-legal muted" }, "Channels come from public directories of streams that broadcasters make freely available. Simrah doesn't host or record them. A channel that stops working is usually off air or limited to its own country."));
  const drawChips = (cats, r = {}) => chips.replaceChildren(
    ...(sports ? [{ id: "", label: "All sports" }, { id: "fav", label: "★ Favourites" }, ...SPORT_CHIPS.map(([id, label]) => ({ id, label, n: r.sportCounts?.[id] || 0 })).filter((c) => c.n)]
      : [{ id: "", label: "All" }, { id: "fav", label: "★ Favourites" }, ...(r.hausaCount ? [{ id: "hausa", label: "Hausa", n: r.hausaCount }] : []), ...cats.filter((c) => c.n)]).map((c) => {
      const on = c.id === "fav" ? showFav : sports ? !showFav && sport === c.id : c.id === "hausa" ? !showFav && hausa : !showFav && !hausa && cat === c.id;
      const b = h("button", { type: "button", role: "tab", "aria-selected": String(on), class: "chip" + (on ? " on" : "") }, c.label, c.n ? h("small", null, ` ${c.n}`) : null);
      b.addEventListener("click", () => {
        if (c.id === "fav") showFav = true;
        else if (sports) { showFav = false; sport = c.id; LS.set("smp-sport", sport); drawLeagues(); }
        else if (c.id === "hausa") { showFav = false; hausa = true; cat = ""; }
        else { showFav = false; hausa = false; cat = c.id; LS.set("smp-tvcat", cat); }
        page = 0; load();
      });
      return b;
    }));
  const card = (c) => {
    const on = S.item?.id === c.id;
    const fav = h("button", { type: "button", class: "smp-fav" + (favs()[c.id] ? " on" : ""), "aria-label": "Favourite" }, "★");
    fav.addEventListener("click", (e) => { e.stopPropagation(); fav.classList.toggle("on", toggleFav(c)); if (showFav) load(); });
    const b = h("div", { class: "smp-ch" + (on ? " on" : ""), role: "button", tabindex: "0" },
      h("span", { class: "smp-logo" }, c.logo ? h("img", { src: c.logo, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(h("b", null, c.name.slice(0, 2))) }) : h("b", null, c.name.slice(0, 2))),
      h("span", { class: "smp-chname" }, h("b", null, c.name), h("small", null, [flag(c.country), (c.cats || []).join(", "), c.featured ? "Simrah pick" : ""].filter(Boolean).join(" · "))), fav);
    const play = () => { S.queue = []; S.index = -1; playItem({ ...c, kind: "video", live: true }); grid.querySelectorAll(".smp-ch.on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); document.querySelector(".smp-stage")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); };
    b.addEventListener("click", play); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(); } });
    return b;
  };
  async function load(append = false) {
    const my = ++seq;
    note.classList.toggle("hidden", (!sports && cat !== "sports") || showFav); note.textContent = FOOTBALL;
    if (showFav) {
      const list = Object.values(favs()).filter((c) => c.kind !== "radio");
      grid.replaceChildren(...(list.length ? list.map(card) : [h("p", { class: "muted" }, "Tap ★ on a channel to keep it here.")])); more.classList.add("hidden");
      return;
    }
    if (!append) grid.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Finding channels…"));
    try {
      const r = await api.get(`/api/media/tv?${new URLSearchParams({ q, cat, country, page, ...(sport ? { sport } : {}), ...(hausa ? { hausa: "1" } : {}) })}`, { quiet: true });
      if (my !== seq) return;
      drawChips(r.categories || [], r);
      if (sel.options.length <= 1) sel.replaceChildren(h("option", { value: "" }, "All countries · Nigeria first"), ...(r.countries || []).map((c) => h("option", { value: c.code }, `${flag(c.code)} ${c.code} (${c.n})`)));
      sel.value = country;
      if (!append) grid.replaceChildren();
      if (r.unavailable) grid.replaceChildren(h("div", { class: "smp-empty" }, icon("wifioff"), h("b", null, "The channel list can't be reached right now"), h("p", { class: "muted" }, "Check your connection and try again in a little while.")));
      else if (!r.items.length && !append) grid.replaceChildren(h("p", { class: "muted" }, hausa ? "No Hausa channel in the open directory has a stream that plays here. The cards above open their official channels." : sports ? "No live channel matches. The league links below open the official pages." : "No channels match. Try another category or country."));
      grid.append(...r.items.map(card));
      more.classList.toggle("hidden", (page + 1) * 60 >= r.total);
    } catch (e) { if (my === seq) grid.replaceChildren(h("p", { class: "muted" }, e.message || "Channels can't be loaded right now.")); }
  }
  // v2.52 official links: Hausa and Arewa TV on Live TV; leagues, competitions and live-score sites on Sports
  let guideP = null; const getGuide = () => (guideP ||= api.get("/api/media/guide", { quiet: true }).catch(() => null));
  const linkBtn = (l) => h("a", { class: "btn soft small", href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.label, icon("link2"));
  async function drawShelf() {
    const g = await getGuide(); if (!g?.hausa?.length) return;
    // v2.52.2 the Hausa and Arewa stations live in a drawer (closed unless you came for them), so the channels come first
    const want = new URLSearchParams(location.search).get("shelf") === "hausa";
    const cards = h("div", { class: "smp-links" }, g.hausa.map((c) => h("div", { class: "smp-link" }, h("span", { class: "smp-logo" }, h("b", null, c.name.slice(0, 2))),
      h("div", { class: "smp-lk" }, h("b", null, c.name), h("small", { class: "muted" }, c.note),
        c.where?.length ? h("div", { class: "smp-where", "aria-label": "Where it is shown" }, c.where.map((w) => h("span", null, w))) : null,
        h("div", { class: "row wrap" }, c.links.map(linkBtn))))));
    const drawer = h("details", { class: "smp-drawer" }, h("summary", null, icon("film"), h("span", { class: "grow" }, h("b", null, "Hausa & Arewa TV"), h("small", { class: "muted" }, "Arewa24, Saira Movies, Algaita TV and Hausa news")), icon("down")),
      h("p", { class: "smp-note-s muted" }, "These open the channels' official pages; none of them has an open live stream that plays inside Simrah."), cards);
    if (want) drawer.open = true;
    shelf.replaceChildren(drawer);
  }
  async function drawLeagues() {
    const g = await getGuide(); if (!g) return;
    const list = g.leagues.filter((l) => !sport || l.sport === sport), by = new Map();
    for (const l of list) { if (!by.has(l.sport)) by.set(l.sport, []); by.get(l.sport).push(l); }
    const name = Object.fromEntries(g.sports.map((x) => [x.id, x.label]));
    leagues.replaceChildren(h("div", { class: "smp-sh" }, h("h3", null, sport ? `${name[sport] || "Sport"}: leagues and competitions` : "Leagues and competitions"), h("small", { class: "muted" }, "Official pages with fixtures, results and the free video each league offers. Live matches are free only where the broadcaster allows it in your country.")),
      ...[...by].map(([sp, items]) => h("section", null, sport ? null : h("h4", { class: "smp-lg" }, name[sp] || sp),
        h("div", { class: "smp-leaguegrid" }, items.map((l) => h("a", { class: "smp-league", href: l.url, target: "_blank", rel: "noopener noreferrer" }, h("b", null, l.name), h("small", { class: "muted" }, l.note), icon("link2")))))),
      h("section", null, h("h4", { class: "smp-lg" }, "Live scores for every league"),
        h("div", { class: "smp-leaguegrid" }, g.scores.map((l) => h("a", { class: "smp-league", href: l.url, target: "_blank", rel: "noopener noreferrer" }, h("b", null, l.name), h("small", { class: "muted" }, l.note), icon("link2"))))));
  }
  if (sports) drawLeagues(); else drawShelf().then(() => { if (new URLSearchParams(location.search).get("shelf") === "hausa") shelf.scrollIntoView({ block: "start" }); });
  load();
}
const SPORT_CHIPS = [["football", "Football"], ["basketball", "Basketball"], ["gridiron", "American football"], ["cricket", "Cricket"], ["rugby", "Rugby"], ["motorsport", "Motorsport"], ["tennis", "Tennis"], ["combat", "Boxing & MMA"], ["golf", "Golf"], ["olympic", "Olympics & more"]];

/* ---------- Radio ---------- */
const TAGS = [["", "Popular"], ["news", "News"], ["talk", "Talk"], ["sports", "Sports"], ["afrobeats", "Afrobeats"], ["gospel", "Gospel"], ["islamic", "Islamic"], ["quran", "Qur'an"], ["hausa", "Hausa"], ["yoruba", "Yoruba"], ["igbo", "Igbo"], ["jazz", "Jazz"], ["classical", "Classical"], ["education", "Education"]];
export function radioTab(body) {
  let tag = "", country = LS.get("smp-radiocountry", "NG"), q = "", seq = 0, showFav = false, timer = 0;
  const search = h("input", { class: "input", type: "search", placeholder: "Search stations: BBC, Cool FM, Wazobia…", "aria-label": "Search stations", enterkeyhint: "search" });
  const sel = h("select", { class: "input smp-country", "aria-label": "Country" },
    ...[["NG", "Nigeria"], ["", "Everywhere"], ["GH", "Ghana"], ["KE", "Kenya"], ["ZA", "South Africa"], ["GB", "United Kingdom"], ["US", "United States"], ["SA", "Saudi Arabia"], ["EG", "Egypt"], ["FR", "France"], ["IN", "India"]].map(([v, l]) => h("option", { value: v }, `${flag(v)} ${l}`.trim())));
  sel.value = country;
  const chips = h("div", { class: "smp-chips" }), list = h("div", { class: "smp-channels radio" });
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); load(); }, 400); });
  sel.addEventListener("change", () => { country = sel.value; LS.set("smp-radiocountry", country); load(); });
  const drawChips = () => chips.replaceChildren(...[...TAGS, ["fav", "★ Favourites"]].map(([id, label]) => {
    const on = id === "fav" ? showFav : !showFav && tag === id;
    const b = h("button", { type: "button", class: "chip" + (on ? " on" : "") }, label);
    b.addEventListener("click", () => { if (id === "fav") showFav = true; else { showFav = false; tag = id; } drawChips(); load(); });
    return b;
  }));
  body.append(h("div", { class: "smp-filters" }, search, sel), chips, list, h("p", { class: "smp-legal muted" }, "Stations from radio-browser.info, a free, open directory. Radio uses far less data than TV: about 30–60 MB an hour."));
  const row = (st) => {
    const it = { ...st, kind: "audio", live: true, kind2: "radio" };
    const fav = h("button", { type: "button", class: "smp-fav" + (favs()[st.id] ? " on" : ""), "aria-label": "Favourite" }, "★");
    fav.addEventListener("click", (e) => { e.stopPropagation(); fav.classList.toggle("on", toggleFav({ ...st, kind: "radio" })); });
    const b = h("div", { class: "smp-ch" + (S.item?.id === st.id ? " on" : ""), role: "button", tabindex: "0" },
      h("span", { class: "smp-logo" }, st.logo ? h("img", { src: st.logo, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(icon("radio")) }) : icon("radio")),
      h("span", { class: "smp-chname" }, h("b", null, st.name), h("small", null, [flag(st.country), st.tags, st.bitrate ? `${st.bitrate} kbps` : "", st.featured ? "Simrah pick" : ""].filter(Boolean).join(" · "))), fav);
    const play = () => { S.queue = []; S.index = -1; playItem(it); list.querySelectorAll(".smp-ch.on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); };
    b.addEventListener("click", play); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(); } });
    return b;
  };
  async function load() {
    const my = ++seq;
    if (showFav) { const f = Object.values(favs()).filter((c) => c.kind === "radio"); list.replaceChildren(...(f.length ? f.map(row) : [h("p", { class: "muted" }, "Tap ★ on a station to keep it here.")])); return; }
    list.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Tuning in…"));
    try {
      const r = await api.get(`/api/media/radio?${new URLSearchParams({ q, country, tag })}`, { quiet: true });
      if (my !== seq) return;
      list.replaceChildren(...(r.items.length ? r.items.map(row) : [h("p", { class: "muted" }, "No stations match. Try another search or country.")]));
    } catch (e) { if (my === seq) list.replaceChildren(h("div", { class: "smp-empty" }, icon("wifioff"), h("b", null, "Radio can't be reached right now"), h("p", { class: "muted" }, e.message || "Try again in a moment."))); }
  }
  drawChips(); load();
}
