import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";

const { browser, credits } = parse(readFileSync("data/catalog.yaml", "utf8"));
const motion = new Set(readdirSync("catalog/previews"));
const sections = {
  play: "Browser games",
  download: "Download or build",
  watch: "Game footage and stills",
  explore: "Interactive demos",
  demos: "Demo recordings",
  films: "Films and animations",
  runway: "Directed with Runway",
};
const genres = new Map();
for (const [file, shelf] of Object.entries(browser)) {
  for (const genre of shelf.genres) {
    if (genres.has(genre)) throw new Error(`Duplicate browser genre: ${genre}`);
    genres.set(genre, file);
  }
}

const text = (s) => s.replace(/[\\`*_\[\]<>~]/g, "\\$&");
const link = (label, url) => `[${text(label)}](${url})`;
const line = (parts) => parts.filter(Boolean).join(" · ");
const modelAnchor = (model) => model.replaceAll(".", "");

function credit(g) {
  if (g.creator_handle) return link(`@${g.creator_handle}`, `https://x.com/${g.creator_handle}`);
  const extra = credits[g.id];
  const owner = g.repo_url?.match(/^https:\/\/(?:gist\.)?github\.com\/([^/]+)\//)?.[1];
  if (!extra && !owner) throw new Error(`${g.id}: missing creator link`);
  return link(extra?.name ?? g.creator_name, extra?.url ?? `https://github.com/${owner}`);
}

function entry(g) {
  const section = g.kind === "film" ? (g.made_with ? "runway" : "films")
    : g.kind === "demo" ? (g.play_url ? "explore" : "demos") : g.tier;
  const file = section === "play" ? genres.get(g.genre) : section;
  if (!file) throw new Error(`${g.id}: add ${g.genre} to data/catalog.yaml`);
  const target = g.play_url ?? g.download_url ?? g.watch_url ?? g.video;
  const action = !target ? "View still" : section === "play" ? "Play" : section === "explore" ? "Explore"
    : section === "download" ? "Download or build" : "Watch";
  return { g, section, file, action, target, by: credit(g) };
}

function preview({ g, action, target, by }, home = false) {
  const media = `${home ? "" : "../"}media/${g.id}`;
  const url = target ?? `${media}/cover.jpg`;
  const still = `${media}/${g.thumb ? "thumb" : "preview"}.webp`;
  const image = motion.has(`${g.id}.webp`)
    ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${still}">![${text(g.title)}](${home ? "catalog/" : ""}previews/${g.id}.webp)</picture>`
    : `![${text(g.title)}](${still})`;
  const source = line([
    g.thumb && link("Clip", `${media}/preview.webp`),
    g.video && g.video !== target && link("Footage", g.video),
    g.repo_url && g.repo_url !== target && link("Source", g.repo_url),
    g.credits_url && link("Credits", g.credits_url),
    g.post_url && link("Post", g.post_url),
  ]);
  return [
    `### <a name="work-${g.id}"></a>${link(`${action} ${g.title}`, url)}`,
    line([`By ${by}`, credits[g.id]?.note ?? g.model_name, g.genre, g.runtime, g.engine]),
    `[${image}](${url})`,
    text(g.description),
    g.controls && `**Controls:** ${text(g.controls)}`,
    g.run && `**Run:** \`${g.run}\``,
    source,
  ].filter(Boolean).join("\n\n");
}

function write(file, body) {
  if (Buffer.byteLength(body) > 500 * 1024) throw new Error(`${file} exceeds GitHub’s README limit`);
  writeFileSync(file, body);
}

export function writeCatalog(site, models) {
  const entries = site.map(entry);
  const pages = Map.groupBy(entries, (e) => e.file);
  const groups = Map.groupBy(entries, (e) => e.section);
  const counts = Object.fromEntries(Object.keys(sections).map((key) => [key, groups.get(key)?.length ?? 0]));
  const byModel = (list) => {
    const grouped = Map.groupBy(list, (e) => e.g.model);
    return Object.keys(models).filter((key) => grouped.has(key)).map((key) => [key, grouped.get(key)]);
  };
  const jumps = (buckets) => line(buckets.map(([key, list]) => link(`${models[key]} (${list.length})`, `#${modelAnchor(key)}`)));
  const nav = "[Frontier Games](../README.md) · [Genres](../README.md#browser-games) · [All by model](README.md)";
  mkdirSync("catalog", { recursive: true });
  for (const [key, list] of pages) {
    const buckets = byModel(list);
    const body = buckets.map(([model, works]) => `## ${models[model]}\n\n${works.map((e) => preview(e)).join("\n\n")}`);
    const title = browser[key]?.title ?? sections[key];
    write(`catalog/${key}.md`, [`# ${title} (${list.length})`, nav, buckets.length > 1 && jumps(buckets), ...body, nav].filter(Boolean).join("\n\n") + "\n");
  }

  const all = byModel(entries);
  const index = [`# All ${entries.length} works by model`, "[Frontier Games](../README.md) · Select a title for its preview, controls and source.", jumps(all)];
  for (const [model, list] of all) {
    index.push(`## ${models[model]}`);
    const grouped = Map.groupBy(list, (e) => e.section);
    for (const [key, title] of Object.entries(sections)) {
      const works = grouped.get(key);
      if (!works) continue;
      works.sort((a, b) => a.g.title.localeCompare(b.g.title, "en"));
      index.push(`### ${title} (${works.length})`, works.map(({ g, file, action, target, by }) => {
        const name = link(g.title, `${file}.md#work-${g.id}`);
        return `- ${line([name, by, link(action, target ?? `../media/${g.id}/cover.jpg`), credits[g.id]?.note])}`;
      }).join("\n"));
    }
  }
  write("catalog/README.md", index.join("\n\n") + "\n");

  const shelfLinks = Object.entries(browser).map(([key, shelf]) => `- ${link(`${shelf.title} (${pages.get(key).length})`, `catalog/${key}.md`)}`);
  const featured = new Map(entries.map((e) => [e.g.id, e]));
  const values = {
    ...counts, total: entries.length, games: counts.play + counts.download + counts.watch,
    models: Object.values(models).join(", "), genres: shelfLinks.join("\n"),
  };
  const template = readFileSync("scripts/README.template.md", "utf8");
  write("README.md", template.replace(/{{([\w-]+)}}/g, (_, key) => values[key] ?? preview(featured.get(key), true)));
  return counts;
}
