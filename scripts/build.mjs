import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { parse } from "yaml";
import { writeCatalog } from "./catalog.mjs";

const games = parse(readFileSync("data/games.yaml", "utf8"));
const ratings = parse(readFileSync("data/ratings.yaml", "utf8"));
const videos = parse(readFileSync("data/videos.yaml", "utf8"));
// The README and gallery filters follow public model releases, newest first.
const MODELS = {
  "gpt-6.3-astra": "GPT-6.3 Astra",
  "gemini-4-neon": "Gemini 4 Neon",
  "gpt-6.2-astra": "GPT-6.2 Astra",
  "claude-fable-5.2": "Claude Fable 5.2",
  "claude-opus-5.5": "Claude Opus 5.5",
  "gpt-6-astra": "GPT-6 Astra",
  "claude-fable-5.1": "Claude Fable 5.1",
};
for (const g of games) {
  if (!Object.hasOwn(MODELS, g.model)) throw new Error(`${g.id}: unknown model ${g.model}`);
}
const SITE = "https://theolundqvist.github.io/frontier-games/";
const pageSize = 20;
const picks = new Map([
  "hitofude", "windloom-ridge", "forest-walks", "piano-in-miniature", "emberfall-the-hollow-below",
  "turbo-kart-rush", "vespers-of-the-drowned", "hidden-lagoons", "snow-rush", "black-rain-requiem",
  "torii-the-forgotten-shrine", "water-lilies", "the-pelican-tired-of-the-road", "skyglide",
  "normal-service", "twin-gravity", "nightshift-the-last-drop", "ember-forge", "through-the-old-station",
  "fall-line", "city-lights-1987", "splashline", "the-last-night-train", "out-of-the-box",
  "cinderwatch", "lanternfall-into-the-wilds", "vice-86", "painted-valley", "cloud-surfing", "saltline",
  "little-city", "voidlight-depths", "crimson-loong", "thunder-valley", "dragon-rider", "sublevel-07",
  "castle-valley", "thermal", "cozy-lisbon", "getting-there", "er-6-terrain-explorer", "paper-snow",
  "robo-tennis", "rail-rush", "ebru", "hollowmere",
  "tidewater", "arkenfall", "kitchen-rush", "turbo-kart-rally", "seiryu-fishing", "voxel-musou",
  "the-dukes-lawn", "open-world-nyc", "portal-heist", "paper-plane", "game-center-nova", "skyhold",
  "operation-tidewater", "palmera-bay",
  "cloud-lab", "mossmere", "neon-gates", "break-rooftop-hunt", "the-wandering-house", "konbini",
  "whisker-bay", "pocket-qb", "the-sea-next-door", "kowloon-afterimage",
  "black-mass", "pixel-jet", "crownfall-the-broken-diadem", "hamster-colony", "ascii-skate", "farestorm",
  "twin-suns", "last-protocol", "ashfall-covenant", "moonlit-passage", "the-forest-keep", "breachline",
  "skybreak-the-highwake", "santa-express-chimney-panic", "shardfront", "realmforge-ii-world",
  "meridian-run", "manhattan-brooklyn", "saltwake-the-drowned-abbey",
  "paperboy-browser-remake", "storm-race", "universe-duel", "vibecode-wilderland", "dash-dinner",
  "the-free-game", "eight-fronts", "magic-carpet-wizard", "voidbound-the-choir-of-ash", "vibecode-wildblock",
  "flop-club", "gogh-strike", "the-crownless", "bonkshot", "glider", "tidal-rush", "three-dragons", "no-moat",
  "torchlight-depths", "chamonix-ski-simulator", "endless-painted-world", "backwater", "chrome-carnage",
  "bakery-towers", "tide-atlas", "shadow-arena", "lumina-fighter-jets", "golden-gai", "the-turning-stage",
  "soluna", "five-planets", "wolf-companion", "skyway-kart-grand-prix", "sculpted-shaders", "from-a-dot",
  "forest-combat",
].map((id, i) => [id, i + 1]));
const byLikes = (a, b) => (b.post_likes ?? 0) - (a.post_likes ?? 0);

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9_]+/g, "-").replace(/^-|-$/g, "");
const site = games.map((g) => ({
  ...g,
  model_name: MODELS[g.model],
  pick: picks.get(g.id),
  creator: slug(g.creator_handle ?? g.creator_name),
  video: videos[g.id] ?? (existsSync(`media/${g.id}/creator.mp4`) ? `media/${g.id}/creator.mp4` : null),
  thumb: existsSync(`media/${g.id}/thumb.webp`) || undefined,
  webm: existsSync(`media/${g.id}/loop.webm`) || undefined,
  mp4: existsSync(`media/${g.id}/loop.mp4`) || undefined,
  preview_start: undefined,
  post_video: undefined,
  rating: ratings[g.id],
  cover_at: undefined,
}));
if (site.filter((g) => g.pick).length !== picks.size) throw new Error("A featured project is missing from data/games.yaml");
site.sort((a, b) => (a.pick ?? Infinity) - (b.pick ?? Infinity) || (b.rating?.overall ?? 0) - (a.rating?.overall ?? 0) || byLikes(a, b));
const counts = writeCatalog(site, MODELS, SITE, pageSize);
writeFileSync("games.json", JSON.stringify(games.map((g) => g.id)));
writeFileSync("data.js", `export default ${JSON.stringify(site)};\n`);

// Every game and creator gets its own URL with its own meta tags, so search results and link previews show that page's content.
const TAGLINE = "Play games, explore interactive demos and watch short films made with Claude Fable, Claude Opus, GPT Astra and Gemini Neon.";
const attr = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const json = (o) => JSON.stringify(o).replaceAll("</", "<\\/");
const person = (g) => ({ "@type": "Person", name: g.creator_name, ...(g.creator_handle && { url: `https://x.com/${g.creator_handle}` }) });
const byName = (g) => (g.creator_handle ? "@" + g.creator_handle : g.creator_name);

function head({ path, title, description, image, ld }) {
  return [
    `<base href="${"../".repeat(path.split("/").length - 1) || "./"}">`,
    `<title>${attr(title)}</title>`,
    `<meta name="description" content="${attr(description)}">`,
    `<link rel="canonical" href="${SITE}${path}">`,
    `<meta property="og:type" content="website"><meta property="og:site_name" content="Awesome AI Games">`,
    `<meta property="og:title" content="${attr(title)}"><meta property="og:description" content="${attr(description)}">`,
    `<meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}${image}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<script type="application/ld+json">${json({ "@context": "https://schema.org", ...ld })}</script>`,
  ].filter(Boolean).join("\n");
}

const template = readFileSync("scripts/index.template.html", "utf8").replace("__MODELS__", json(MODELS)).replace("__PAGE_SIZE__", pageSize);
const page = (file, meta, route) => {
  mkdirSync(file.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  writeFileSync(file, template.replace("__HEAD__", head(meta)).replace("__SITE__", json(SITE)).replace("__ROUTE__", json(route)));
};

const byDate = [...site].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
const collections = [["", byDate[0].date]];
function collection(path, title, description, image, list, route) {
  page(`${path}index.html`, { path, title, description, image,
    ld: { "@type": "CollectionPage", name: title, description, url: SITE + path,
      mainEntity: { "@type": "ItemList", numberOfItems: list.length, itemListElement: list.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}g/${g.id}/`, name: g.title })) } },
  }, route);
}
collection("", "Awesome AI Games: games, demos and films made with Claude, GPT and Gemini", TAGLINE, "og.jpg", byDate, null);
rmSync("m", { recursive: true, force: true });
for (const [model, list] of Map.groupBy(site, (g) => g.model)) {
  const path = `m/${model}/`, name = MODELS[model];
  const description = `Explore ${list.length} projects made with ${name}, including ${list.slice(0, 3).map((g) => g.title).join(", ")}.`;
  collection(path, `${name} | Awesome AI Games`, description, `media/${list[0].id}/cover.jpg`, list, { model });
  collections.push([path, list.map((g) => g.date).filter(Boolean).sort().at(-1)]);
}

rmSync("g", { recursive: true, force: true });
rmSync("c", { recursive: true, force: true });
for (const g of site) {
  page(`g/${g.id}/index.html`, {
    path: `g/${g.id}/`, title: `${g.title}, made with ${g.model_name} | Awesome AI Games`, description: g.description, image: `media/${g.id}/cover.jpg`,
    ld: { "@type": g.kind === "film" ? "Movie" : g.kind === "demo" ? "CreativeWork" : "VideoGame", name: g.title, description: g.description, url: `${SITE}g/${g.id}/`,
      image: `${SITE}media/${g.id}/cover.jpg`, datePublished: g.date, author: person(g), ...(g.genre && { genre: g.genre }),
      ...(!g.kind && g.play_url && { gamePlatform: "Web browser" }), ...(g.post_url && { sameAs: g.post_url }) },
  }, { game: g.id });
}
const creators = Map.groupBy(site, (g) => g.creator);
for (const [key, list] of creators) {
  const g = list[0], n = list.length;
  const models = new Intl.ListFormat("en").format(new Set(list.map((x) => x.model_name)));
  page(`c/${key}/index.html`, {
    path: `c/${key}/`, title: `${byName(g)}: ${n} ${n === 1 ? "entry" : "entries"} made with ${models} | Awesome AI Games`,
    description: `${list.map((x) => x.title).join(", ")}. Made by ${g.creator_name} with ${models}.`, image: `media/${[...list].sort((a, b) => (b.post_likes ?? 0) - (a.post_likes ?? 0))[0].id}/cover.jpg`,
    ld: { "@type": "ProfilePage", name: byName(g), url: `${SITE}c/${key}/`, mainEntity: person(g) },
  }, { creator: key });
}

const urls = [...collections, ...byDate.map((g) => [`g/${g.id}/`, g.date]), ...[...creators].map(([k, l]) => [`c/${k}/`, l.map((x) => x.date).filter(Boolean).sort().at(-1)])];
writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${SITE}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
console.log("README.md, index.html, data.js, sitemap.xml,", site.length, "game pages,", creators.size, "creator pages", counts);
