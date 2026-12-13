import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const covers = [
  "hitofude", "windloom-ridge", "piano-in-miniature", "turbo-kart-rush",
  "water-lilies", "splashline", "forest-walks", "snow-rush",
];
const img = (id) => `<img src="data:image/jpeg;base64,${readFileSync(`media/${id}/cover.jpg`).toString("base64")}">`;
const html = `<style>
body { margin: 0; height: 100vh; display: grid; grid-template: repeat(2, 1fr) / repeat(4, 1fr); gap: 4px; background: #101013; }
img { width: 100%; height: 100%; min-width: 0; min-height: 0; object-fit: cover; }
</style>${covers.map(img).join("")}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.screenshot({ path: "og.jpg", type: "jpeg", quality: 88 });
await browser.close();
