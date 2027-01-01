// Builds the browser edition: the whole game (including the server logic)
// running in one static page with storage in the browser. Output: dist-browser/
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist-browser");
const shim = (f) => path.join(root, "browser/shims", f);

const redirect = {
  plugin: {
    name: "browser-edition",
    setup(b) {
      b.onResolve({ filter: /^next\/server$/ }, () => ({ path: shim("nextServer.ts") }));
      b.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: shim("nextDynamic.tsx") }));
      b.onResolve({ filter: /^(node:path|\.\/fileRepository|\.\/claudeInterpreter)$/ }, () => ({ path: shim("serverOnly.ts") }));
      b.onResolve({ filter: /^@\// }, async (args) =>
        b.resolve("./" + args.path.slice(2), { resolveDir: root, kind: args.kind }),
      );
    },
  },
};

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const js = await build({
  entryPoints: [path.join(root, "browser/main.tsx")],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  jsx: "automatic",
  write: false,
  legalComments: "none",
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.ANTHROPIC_API_KEY": "undefined",
    "process.env.CREATOR_ASSISTANT_MODEL": "undefined",
    "process.env.CREATOR_DATA_DIR": "undefined",
  },
  plugins: [redirect.plugin],
  logLevel: "warning",
});
await writeFile(path.join(out, "app.js"), js.outputFiles[0].contents);

const cssSource = await readFile(path.join(root, "app/globals.css"), "utf8");
const css = await postcss([tailwind({ base: root, optimize: { minify: true } })]).process(cssSource, {
  from: path.join(root, "app/globals.css"),
});
await writeFile(path.join(out, "app.css"), css.css);

const html = `<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#03040a">
<title>THE CREATOR</title>
<meta name="claude:search" content="THE CREATOR is a browser universe simulator where you play a creator god. Begin with a Genesis sequence, establish space, time and energy, then build star systems and planets in a 3D cosmos you can pan and zoom. A Creator Assistant turns plain-language requests into proposals you approve. A dark, starry god game and space sandbox.">
<link rel="stylesheet" href="app.css">
</head>
<body>
<div id="root"><p style="color:#8d99bd;font:14px system-ui;text-align:center;padding-top:40vh">Before existence, there was nothing…</p></div>
<script type="module" src="app.js"></script>
</body>
</html>
`;
await writeFile(path.join(out, "index.html"), html);
// --pages: also publish to the repo root for GitHub Pages (index.html + game/).
if (process.argv.includes("--pages")) {
  const game = path.join(root, "game");
  await rm(game, { recursive: true, force: true });
  await mkdir(game, { recursive: true });
  await writeFile(path.join(game, "app.js"), js.outputFiles[0].contents);
  await writeFile(path.join(game, "app.css"), css.css);
  await writeFile(path.join(root, "index.html"), html.replace('href="app.css"', 'href="game/app.css"').replace('src="app.js"', 'src="game/app.js"'));
  await writeFile(path.join(root, ".nojekyll"), "");
  console.log("GitHub Pages copy written to index.html and game/");
}
console.log(`Browser edition written to ${path.relative(root, out)}/ (app.js ${(js.outputFiles[0].contents.length / 1024).toFixed(0)} KB, app.css ${(css.css.length / 1024).toFixed(0)} KB)`);
