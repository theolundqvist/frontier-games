import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { parse } from "yaml";

const games = parse(readFileSync("data/games.yaml", "utf8"));
const ratings = parse(readFileSync("data/ratings.yaml", "utf8"));
const videos = parse(readFileSync("data/videos.yaml", "utf8"));
const MODELS = {
  "claude-fable-5.2": "Claude Fable 5.2",
  "claude-fable-5.1": "Claude Fable 5.1",
  "claude-opus-5.5": "Claude Opus 5.5",
  "gpt-6.3-astra": "GPT-6.3 Astra",
  "gpt-6.2-astra": "GPT-6.2 Astra",
  "gpt-6-astra": "GPT-6 Astra",
  "gemini-4-neon": "Gemini 4 Neon",
};
for (const g of games) {
  if (!Object.hasOwn(MODELS, g.model)) throw new Error(`${g.id}: unknown model ${g.model}`);
}
const picks = [
  "hitofude", "windloom-ridge", "forest-walks", "piano-in-miniature", "emberfall-the-hollow-below",
  "turbo-kart-rush", "vespers-of-the-drowned", "hidden-lagoons", "snow-rush", "black-rain-requiem",
  "torii-the-forgotten-shrine", "water-lilies", "the-pelican-tired-of-the-road", "skyglide",
  "normal-service", "twin-gravity", "nightshift-the-last-drop", "ember-forge", "through-the-old-station",
  "fall-line", "city-lights-1987", "splashline", "the-last-night-train", "out-of-the-box",
];
const SECTIONS = [
  { key: "play", title: "Play in your browser", blurb: "Browser games with a public build. Some need a desktop GPU.", test: (g) => !g.kind && g.tier === "play" },
  { key: "demos", title: "Demos", blurb: "Explore interactive scenes, simulations and prototypes, or watch their creators try them out.", test: (g) => g.kind === "demo" },
  { key: "download", title: "Download or build", blurb: "Playable, but needs a download, a build step, or a native engine.", test: (g) => !g.kind && g.tier === "download" },
  { key: "watch", title: "Watch only", blurb: "Game footage and stills without a verified public build.", test: (g) => !g.kind && g.tier === "watch" },
  { key: "films", title: "Films and animations", blurb: "Music videos, short films and animations where the model wrote the code or drove the tool behind every frame.", test: (g) => g.kind === "film" && !g.made_with },
  { key: "runway", title: "Made with Runway", blurb: "Films the model directed end to end, with Runway generating the footage.", test: (g) => g.kind === "film" && g.made_with === "runway" },
];

const compact = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n ?? ""));
const byLikes = (a, b) => (b.post_likes ?? 0) - (a.post_likes ?? 0);
const link = (label, url) => (url ? `[${label}](${url})` : null);

function cell(g) {
  const watch = g.watch_url ?? (g.kind === "film" ? videos[g.id] : null);
  const footage = g.kind !== "film" && !g.play_url && !g.download_url && videos[g.id];
  const target = g.play_url ?? watch ?? g.download_url ?? (footage || g.post_url || `media/${g.id}/cover.jpg`);
  const links = [
    link(g.kind === "demo" ? "**Explore**" : "**▶ Play**", g.play_url), link("**▶ Watch**", watch), link("Download", g.download_url), link("Source", g.repo_url),
    link("Footage", footage),
    !g.play_url && !watch && !g.download_url && !footage && link("View still", `media/${g.id}/cover.jpg`),
    link("Credits", g.credits_url),
    link(`Post${g.post_likes ? ` · ${compact(g.post_likes)} ♥` : ""}`, g.post_url),
  ].filter(Boolean).join(" · ");
  const meta = [g.genre, g.runtime, g.engine].filter(Boolean).join(" · ");
  const creator = g.creator_handle ? `[@${g.creator_handle}](https://x.com/${g.creator_handle})` : g.creator_name;
  return [
    `<a href="${target}"><img src="media/${g.id}/preview.webp" width="400" alt="${g.title}"></a><br>`,
    `**${g.title}** by ${creator}<br>`,
    `<sub>${meta}</sub><br>`,
    `${g.description}<br>`,
    g.controls ? `<sub>🎮 ${g.controls}</sub><br>` : "",
    g.run ? `<sub><code>${g.run}</code></sub><br>` : "",
    links,
  ].join("");
}

function grid(list) {
  const rows = [];
  for (let i = 0; i < list.length; i += 2) {
    rows.push(`<tr>\n<td width="50%" valign="top">\n\n${cell(list[i])}\n\n</td>\n<td width="50%" valign="top">\n\n${list[i + 1] ? cell(list[i + 1]) : ""}\n\n</td>\n</tr>`);
  }
  return `<table>\n${rows.join("\n")}\n</table>`;
}

const counts = Object.fromEntries(SECTIONS.map((t) => [t.key, games.filter(t.test).length]));
const sections = SECTIONS.filter((t) => counts[t.key]).map((t) => {
  const inTier = games.filter(t.test);
  const perModel = Object.entries(MODELS).map(([m, name]) => {
    const list = inTier.filter((g) => g.model === m).sort(byLikes);
    return list.length ? `### ${name} (${list.length})\n\n${grid(list)}` : "";
  }).filter(Boolean).join("\n\n");
  return `## ${t.title} (${counts[t.key]})\n\n${t.blurb}\n\n${perModel}`;
}).join("\n\n");

const readme = readFileSync("scripts/README.template.md", "utf8")
  .replaceAll("{{TOTAL}}", String(counts.play + counts.download + counts.watch))
  .replaceAll("{{DEMOS}}", String(counts.demos))
  .replaceAll("{{MODELS}}", Object.values(MODELS).join(", "))
  .replaceAll("{{FILMS}}", String(counts.films))
  .replaceAll("{{RUNWAY}}", String(counts.runway))
  .replaceAll("{{PLAY}}", String(counts.play ?? 0))
  .replaceAll("{{DOWNLOAD}}", String(counts.download ?? 0))
  .replaceAll("{{WATCH}}", String(counts.watch ?? 0))
  .replace("{{SECTIONS}}", sections);
writeFileSync("README.md", readme);

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9_]+/g, "-").replace(/^-|-$/g, "");
const site = games.map((g) => ({
  ...g,
  model_name: MODELS[g.model],
  pick: picks.indexOf(g.id) + 1 || undefined,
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
site.sort((a, b) => (a.pick ?? Infinity) - (b.pick ?? Infinity) || (b.rating?.overall ?? 0) - (a.rating?.overall ?? 0) || byLikes(a, b));
writeFileSync("games.json", JSON.stringify(games.map((g) => g.id)));
writeFileSync("data.js", `export default ${JSON.stringify(site)};\n`);

// Every game and creator gets its own URL with its own meta tags, so search results and link previews show that page's content.
const SITE = "https://theolundqvist.github.io/frontier-games/";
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
    `<meta property="og:type" content="website"><meta property="og:site_name" content="Frontier Games">`,
    `<meta property="og:title" content="${attr(title)}"><meta property="og:description" content="${attr(description)}">`,
    `<meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}${image}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<script type="application/ld+json">${json({ "@context": "https://schema.org", ...ld })}</script>`,
  ].filter(Boolean).join("\n");
}

const template = readFileSync("scripts/index.template.html", "utf8").replace("__MODELS__", json(MODELS));
const page = (file, meta, route) => {
  mkdirSync(file.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  writeFileSync(file, template.replace("__HEAD__", head(meta)).replace("__SITE__", json(SITE)).replace("__ROUTE__", json(route)));
};

const byDate = [...site].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
page("index.html", {
  path: "", title: "Frontier Games: games, demos and films made with Claude, GPT and Gemini", description: TAGLINE, image: "og.jpg",
  ld: { "@type": "CollectionPage", name: "Frontier Games", description: TAGLINE, url: SITE,
    mainEntity: { "@type": "ItemList", numberOfItems: site.length, itemListElement: byDate.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}g/${g.id}/`, name: g.title })) } },
}, null);

rmSync("g", { recursive: true, force: true });
rmSync("c", { recursive: true, force: true });
for (const g of site) {
  page(`g/${g.id}/index.html`, {
    path: `g/${g.id}/`, title: `${g.title}, made by ${g.model_name} | Frontier Games`, description: g.description, image: `media/${g.id}/cover.jpg`,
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
    path: `c/${key}/`, title: `${byName(g)}: ${n} ${n === 1 ? "entry" : "entries"} made with ${models} | Frontier Games`,
    description: `${list.map((x) => x.title).join(", ")}. Made by ${g.creator_name} with ${models}.`, image: `media/${[...list].sort((a, b) => (b.post_likes ?? 0) - (a.post_likes ?? 0))[0].id}/cover.jpg`,
    ld: { "@type": "ProfilePage", name: byName(g), url: `${SITE}c/${key}/`, mainEntity: person(g) },
  }, { creator: key });
}

const urls = [["", byDate[0].date], ...byDate.map((g) => [`g/${g.id}/`, g.date]), ...[...creators].map(([k, l]) => [`c/${k}/`, l.map((x) => x.date).filter(Boolean).sort().at(-1)])];
writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${SITE}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
console.log("README.md, index.html, data.js, sitemap.xml,", site.length, "game pages,", creators.size, "creator pages", counts);
