import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const output = new URL("preview-dist/", root);
const files = [
  "app.js",
  "questions.js",
  "experiment-plan.js",
  "config.js",
  "prompt-settings.js",
  "task-content-editor.js",
  "site-access.js",
  "study-client.js",
  "styles.css",
  "voice.js"
];

await rm(output, { recursive: true, force: true });
await mkdir(output);
await Promise.all(files.map(file => copyFile(new URL(file, root), new URL(file, output))));
const revision = process.env.WORKERS_CI_COMMIT_SHA || "";
const indexHtml = await readFile(new URL("index.html", root), "utf8");
const indexWithRevision = /^[a-f0-9]{40}$/.test(revision)
  ? indexHtml.replace("</head>", `  <meta name="fieldwork-revision" content="${revision}" />\n  </head>`)
  : indexHtml;
await writeFile(new URL("index.html", output), indexWithRevision);
await writeFile(new URL("_headers", output), [
  "/*",
  "  X-Robots-Tag: noindex, nofollow",
  "  Cache-Control: no-cache",
  ""
].join("\n"));
