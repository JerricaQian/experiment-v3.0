import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const output = new URL("preview-dist/", root);
const files = [
  "app.js",
  "backup-questions.js",
  "config.js",
  "hc.js",
  "index.html",
  "prompt-settings.js",
  "site-access.js",
  "styles.css",
  "voice.js"
];

await rm(output, { recursive: true, force: true });
await mkdir(output);
await Promise.all(files.map(file => copyFile(new URL(file, root), new URL(file, output))));
await writeFile(new URL("_headers", output), [
  "/*",
  "  X-Robots-Tag: noindex, nofollow",
  "  Cache-Control: no-cache",
  ""
].join("\n"));
