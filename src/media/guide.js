// v2.52 The player's directory of official links: Hausa and Arewa television, and every major league and competition.
// These are links to the broadcasters' and leagues' own pages (where they stream or publish free video, which can depend
// on the country), never to copies of anyone's stream. Where a channel has no open live stream that a browser can play,
// the card opens its official channel instead; an administrator can add a real stream as a "Simrah pick" and it plays here.
// A web search found no open live stream for the three Hausa channels below on 6 Dec 2026, so they link out.
import { mediaSettings } from "./channels.js";

/** Sports the Sports tab filters live channels by (matched on the channel's name). */
export const SPORTS = [
  ["football", "Football"], ["basketball", "Basketball"], ["gridiron", "American football"], ["cricket", "Cricket"], ["rugby", "Rugby"],
  ["motorsport", "Motorsport"], ["tennis", "Tennis"], ["combat", "Boxing & MMA"], ["golf", "Golf"], ["olympic", "Olympics & more"],
];
export const SPORT_RE = {
  football: /foot|soccer|f[uú]tbol|calcio|fu(ss|ß)ball|laliga|la liga|bundesliga|serie a|ligue|premier|champions|uefa|fifa|\bcaf\b|supersport|bein|\bsport ?tv\b|sportitalia|eleven|gol\b|goal/i,
  basketball: /basket|\bnba\b|euroleague|\bbal\b/i,
  gridiron: /\bnfl\b|american football|gridiron|ncaa/i,
  cricket: /cricket|\bipl\b|\bicc\b|willow|t sports|star sports/i,
  rugby: /rugby/i,
  motorsport: /motor|racing|formula|\bf1\b|moto ?gp|nascar|rally|speedway|drift/i,
  tennis: /tennis/i,
  combat: /box|wrestl|\bufc\b|\bmma\b|fight|\bwwe\b|combat|kick ?box|judo/i,
  golf: /golf|\bpga\b/i,
  olympic: /olympi|athletic|track|gymnast|swim|red ?bull|extreme|adventure|outdoor|fishing|surf/i,
};
/** Hausa channels in the open directory, found by language or by name. */
// v2.52.1 also the northern state and NTA stations that broadcast in Hausa (Yobe TV has an open stream; the others are
// picked up if the directory gains one).
export const HAUSA_RE = /arewa|saira|algaita|hausa|kannywood|mahanga|northflix|freedom radio|dala fm|yobe tv|artv kano|kttv|brtv|tv taraba|nta kano|nta kaduna|tele ?sahel|tal tv|dounia/i;

const L = (label, url) => ({ label, url });
/** Hausa and Arewa television: [id, name, what it is, links]. */
const HAUSA = [
  ["arewa24", "Arewa24", "The Hausa-language entertainment channel for Northern Nigeria: dramas, music, talk and lifestyle. Its official page lists where the live channel is shown; full episodes are in its on-demand app.", [L("How to watch", "https://arewa24.com/en/watch-arewa24/"), L("Website", "https://arewa24.com"), L("YouTube", "https://www.youtube.com/AREWA24channel"), L("Android app", "https://play.google.com/store/apps/details?id=org.equalaccess.arewa24"), L("iPhone app", "https://apps.apple.com/us/app/arewa24-on-demand/id1092734378")], ["Free on Eutelsat satellite", "DStv 261", "GOtv 101", "StarTimes 138", "Canal+ 285"]],
  ["saira", "Saira Movies", "Hausa films (Kannywood), released free on YouTube: full movies and series.", [L("YouTube", "https://www.youtube.com/@sairamovies"), L("Latest films", "https://www.youtube.com/@sairamovies/videos")]],
  ["algaita", "Algaita TV", "Algaita Media from Kano: Hausa stories, drama and entertainment on YouTube.", [L("YouTube", "https://www.youtube.com/@algaitamedia"), L("Search Algaita TV", "https://www.youtube.com/results?search_query=Algaita+TV+Hausa")]],
  ["bbchausa", "BBC Hausa", "News, features and video in Hausa.", [L("Website", "https://www.bbc.com/hausa"), L("Videos", "https://www.bbc.com/hausa/media-37431064")]],
  ["voahausa", "VOA Hausa", "News and the Hausa TV programme from the Voice of America.", [L("Website", "https://www.voahausa.com/"), L("Live", "https://www.voahausa.com/live")]],
  ["dwhausa", "DW Hausa", "Deutsche Welle in Hausa: news, radio and video.", [L("Website", "https://www.dw.com/ha/")]],
];

/** Leagues and competitions: [sport, name, url, note]. */
const LEAGUES = [
  ["football", "Premier League", "https://www.premierleague.com/", "England: fixtures, results, highlights"],
  ["football", "EFL Championship and cups", "https://www.efl.com/", "England: the leagues below the Premier League"],
  ["football", "La Liga", "https://www.laliga.com/en-GB", "Spain"],
  ["football", "Serie A", "https://www.legaseriea.it/en", "Italy"],
  ["football", "Bundesliga", "https://www.bundesliga.com/en/bundesliga", "Germany"],
  ["football", "Ligue 1", "https://www.ligue1.com/", "France"],
  ["football", "Eredivisie", "https://eredivisie.nl/en", "Netherlands"],
  ["football", "Liga Portugal", "https://www.ligaportugal.pt/en", "Portugal"],
  ["football", "Scottish Premiership", "https://spfl.co.uk/", "Scotland"],
  ["football", "UEFA Champions League", "https://www.uefa.com/uefachampionsleague/", "Europe's top club competition"],
  ["football", "UEFA Europa League", "https://www.uefa.com/uefaeuropaleague/", "Europe"],
  ["football", "UEFA.tv", "https://www.uefa.tv/", "UEFA's own video service, including free matches in some countries"],
  ["football", "CAF competitions", "https://www.cafonline.com/", "AFCON, CAF Champions League and Confederation Cup"],
  ["football", "FIFA+", "https://www.plus.fifa.com/", "FIFA's free video service: matches, archives and documentaries"],
  ["football", "FIFA World Cup", "https://www.fifa.com/en/tournaments/mens/worldcup", "The men's World Cup"],
  ["football", "Nigeria Premier Football League", "https://www.youtube.com/results?search_query=NPFL+Nigeria+Premier+Football+League+official", "NPFL: official videos on YouTube"],
  ["football", "South African Premiership (PSL)", "https://www.psl.co.za/", "South Africa"],
  ["football", "Saudi Pro League", "https://www.spl.com.sa/en", "Saudi Arabia"],
  ["football", "MLS", "https://www.mlssoccer.com/", "United States and Canada"],
  ["football", "CONMEBOL competitions", "https://www.conmebol.com/", "Copa Libertadores and Copa América"],
  ["football", "AFC competitions", "https://www.the-afc.com/", "Asian Cup and AFC Champions League"],
  ["basketball", "NBA", "https://www.nba.com/", "United States"],
  ["basketball", "WNBA", "https://www.wnba.com/", "United States, women"],
  ["basketball", "EuroLeague", "https://www.euroleaguebasketball.net/", "Europe"],
  ["basketball", "Basketball Africa League", "https://www.youtube.com/results?search_query=Basketball+Africa+League+official", "BAL: official videos on YouTube"],
  ["gridiron", "NFL", "https://www.nfl.com/", "United States"],
  ["gridiron", "College football (NCAA)", "https://www.ncaa.com/sports/football", "United States"],
  ["cricket", "ICC", "https://www.icc-cricket.com/", "World Cups, Test, ODI and T20 internationals"],
  ["cricket", "Indian Premier League", "https://www.iplt20.com/", "IPL"],
  ["cricket", "Cricket Australia", "https://www.cricket.com.au/", "Big Bash and Australian internationals"],
  ["rugby", "World Rugby", "https://www.world.rugby/", "Rugby World Cup and the world game"],
  ["rugby", "Six Nations", "https://www.sixnationsrugby.com/", "Europe"],
  ["motorsport", "Formula 1", "https://www.formula1.com/", "Races, results and highlights"],
  ["motorsport", "MotoGP", "https://www.motogp.com/", "Motorcycle racing"],
  ["motorsport", "World Rally Championship", "https://www.wrc.com/", "WRC"],
  ["tennis", "Wimbledon", "https://www.wimbledon.com/", "Grand Slam"],
  ["tennis", "Roland-Garros", "https://www.rolandgarros.com/en-us", "Grand Slam"],
  ["tennis", "ATP Tour", "https://www.atptour.com/", "Men"],
  ["tennis", "WTA", "https://www.wtatennis.com/", "Women"],
  ["combat", "UFC", "https://www.ufc.com/", "Mixed martial arts"],
  ["combat", "DAZN", "https://www.dazn.com/", "Boxing and more; some free shows and highlights"],
  ["combat", "WWE", "https://www.wwe.com/", "Wrestling"],
  ["golf", "PGA Tour", "https://www.pgatour.com/", "United States"],
  ["golf", "DP World Tour", "https://www.europeantour.com/dpworld-tour/", "Europe"],
  ["olympic", "Olympics", "https://olympics.com/en/", "The Olympic Channel and the Games, with free video"],
  ["olympic", "World Athletics", "https://worldathletics.org/", "Track and field"],
  ["olympic", "Red Bull TV", "https://www.redbull.com/int-en/tv", "Free action sports, events and films"],
  ["olympic", "Commonwealth Games", "https://www.thecgf.com/", "The Commonwealth Games"],
];
/** Live scores and fixtures for every league, from sites that publish them openly. */
const SCORES = [
  ["BBC Sport scores", "https://www.bbc.com/sport/football/scores-fixtures", "Football scores and fixtures, worldwide"],
  ["SofaScore", "https://www.sofascore.com/", "Live scores in every sport and league"],
  ["FotMob", "https://www.fotmob.com/", "Football: scores, tables and lineups"],
  ["Flashscore", "https://www.flashscore.com/", "Every sport, with live updates"],
];

const clean = (x) => String(x || "").replace(/[<>]/g, "").trim();
/** The directory, plus any links an administrator added (Administration → Live → Media). */
export function guide() {
  const extra = (mediaSettings().links || []);
  const add = (g) => extra.filter((x) => x.group === g).map((x) => ({ name: x.name, url: x.url, note: x.note }));
  return {
    hausa: [...HAUSA.map(([id, name, note, links, where = []]) => ({ id, name, note, links, where })), ...add("hausa").map((x, i) => ({ id: `x-h${i}`, name: x.name, note: x.note, links: [L("Open", x.url)] }))],
    sports: SPORTS.map(([id, label]) => ({ id, label })),
    leagues: [...LEAGUES.map(([sport, name, url, note]) => ({ sport, name, url, note })), ...extra.filter((x) => SPORT_RE[x.group]).map((x) => ({ sport: x.group, name: x.name, url: x.url, note: x.note }))],
    scores: SCORES.map(([name, url, note]) => ({ name, url, note })),
  };
}
export const cleanLink = (f, i) => {
  const url = clean(f.url);
  if (!/^https:\/\/\S+$/.test(url)) throw new Error(`Link ${i + 1}: the address must start with https://`);
  const name = clean(f.name).slice(0, 80); if (!name) throw new Error(`Link ${i + 1} needs a name.`);
  const group = f.group === "hausa" || SPORT_RE[f.group] ? f.group : "football";
  return { name, url, group, note: clean(f.note).slice(0, 140) };
};
