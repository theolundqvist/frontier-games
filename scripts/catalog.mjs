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
  return link(g.creator_name, extra?.url ?? `https://github.com/${owner}`);
}

function entry(g) {
  const section = g.kind === "film" ? (g.made_with ? "runway" : "films")
    : g.kind === "demo" ? (g.play_url ? "explore" : "demos") : g.tier;
  const file = section === "play" ? genres.get(g.genre) : section;
  if (!file) throw new Error(`${g.id}: add ${g.genre} to data/catalog.yaml`);
  const video = g.video?.startsWith("media/") ? `../${g.video}` : g.video;
  const target = g.play_url ?? g.download_url ?? g.watch_url ?? video;
  const action = !target ? "View still" : section === "play" ? "Play" : section === "explore" ? "Explore"
    : section === "download" ? "Download or build" : "Watch";
  return { g, section, file, action, target, video, by: credit(g) };
}

function image(g, home) {
  const still = `${home ? "" : "../"}media/${g.id}/${g.thumb ? "thumb" : "preview"}.webp`;
  return motion.has(`${g.id}.webp`)
    ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${still}">![${text(g.title)}](${home ? "catalog/" : ""}previews/${g.id}.webp)</picture>`
    : `![${text(g.title)}](${still})`;
}

function preview({ g, action, target, video, by }) {
  const media = `../media/${g.id}`;
  const url = target ?? `${media}/cover.jpg`;
  const source = line([
    g.thumb && link("Clip", `${media}/preview.webp`),
    video && video !== target && link("Footage", video),
    g.prompt_url && link("Creator prompt", g.prompt_url),
    g.repo_url && g.repo_url !== target && link("Source", g.repo_url),
    g.credits_url && link("Credits", g.credits_url),
    g.post_url && link("Post", g.post_url),
  ]);
  return [
    `### <a name="work-${g.id}"></a>${link(`${action} ${g.title}`, url)}`,
    line([`By ${by}`, credits[g.id]?.note ?? g.model_name, g.genre, g.runtime, g.engine]),
    `[${image(g, false)}](${url})`,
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

const detail = ({ g, file }) => `catalog/${file}.md#work-${g.id}`;

function modelGallery(name, works, url, limit) {
  const cards = works.slice(0, limit).map((e) => {
    const { g, action, by } = e;
    const target = g.play_url ?? g.download_url ?? `${url}g/${g.id}/`;
    const source = g.prompt_url ? link("Prompt", g.prompt_url) : g.post_url ? link("Post", g.post_url)
      : g.repo_url && g.repo_url !== target && link("Source", g.repo_url);
    const links = line([by, source, link("Details", detail(e))]);
    return `[${image(g, true)}](${target})<br>**${link(`${action} ${g.title}`, target)}**<br><sub>${links}</sub>`;
  });
  const rows = [];
  for (let i = 0; i < cards.length; i += 2) rows.push(`| ${cards[i]} | ${cards[i + 1] ?? ""} |`);
  rows.splice(1, 0, "| :--- | :--- |");
  const parts = [`## ${name}`, `${link(`Open all ${works.length} in the gallery`, `${url}m/${works[0].g.model}/`)} · [Back to models](#browse-by-model)`, rows.join("\n")];
  const rest = works.slice(limit);
  if (rest.length) {
    parts.push(`<details>\n<summary>Show ${rest.length} more from ${name}</summary>`);
    const groups = Map.groupBy(rest, (e) => e.section);
    for (const [key, title] of Object.entries(sections)) {
      const group = groups.get(key);
      if (group) parts.push(`**${title}**\n\n${line(group.map((e) => link(e.g.title, detail(e)) + (credits[e.g.id]?.note ? ` (${credits[e.g.id].note})` : "")))}`);
    }
    parts.push("</details>");
  }
  return parts.join("\n\n");
}

export function writeCatalog(site, models, url, limit) {
  const entries = site.map(entry);
  const pages = Map.groupBy(entries, (e) => e.file);
  const groups = Map.groupBy(entries, (e) => e.section);
  const counts = Object.fromEntries(Object.keys(sections).map((key) => [key, groups.get(key)?.length ?? 0]));
  const byModel = (list) => {
    const grouped = Map.groupBy(list, (e) => e.g.model);
    return Object.keys(models).filter((key) => grouped.has(key)).map((key) => [key, grouped.get(key)]);
  };
  const jumps = (buckets) => line(buckets.map(([key, list]) => link(`${models[key]} (${list.length})`, `#${modelAnchor(key)}`)));
  const nav = "[Awesome AI Games](../README.md) · [Genres](../README.md#browser-games) · [All by model](README.md)";
  mkdirSync("catalog", { recursive: true });
  for (const [key, list] of pages) {
    const buckets = byModel(list);
    const body = buckets.map(([model, works]) => `## ${models[model]}\n\n${works.map((e) => preview(e)).join("\n\n")}`);
    const title = browser[key]?.title ?? sections[key];
    write(`catalog/${key}.md`, [`# ${title} (${list.length})`, nav, buckets.length > 1 && jumps(buckets), ...body, nav].filter(Boolean).join("\n\n") + "\n");
  }

  const all = byModel(entries);
  const index = [`# All ${entries.length} works by model`, "[Awesome AI Games](../README.md) · Select a title for its preview, controls and source.", jumps(all)];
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
  const latest = site.reduce((date, g) => g.added > date ? g.added : date, "");
  const prompts = all.flatMap(([, works]) => works.filter(({ g }) => g.prompt_url));
  const values = {
    ...counts, total: entries.length, games: counts.play + counts.download + counts.watch,
    demoTotal: counts.explore + counts.demos, filmTotal: counts.films + counts.runway,
    site: url, submit: "https://github.com/theolundqvist/frontier-games/issues/new?template=submit.yml",
    latest, added: site.filter((g) => g.added === latest).length,
    contents: jumps(all), genres: shelfLinks.join("\n"),
    promptCount: prompts.length,
    prompts: prompts.map(({ g, by }) => `- ${line([link(g.title, g.play_url ?? `${url}g/${g.id}/`), by, g.model_name, link("Prompt", g.prompt_url)])}`).join("\n"),
    galleries: all.map(([model, list]) => modelGallery(models[model], list, url, limit)).join("\n\n"),
  };
  const template = readFileSync("scripts/README.template.md", "utf8");
  write("README.md", template.replace(/{{(\w+)}}/g, (_, key) => values[key]));
  return counts;
}
