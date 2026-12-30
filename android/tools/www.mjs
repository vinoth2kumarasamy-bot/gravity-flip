// Turns the readable index.html into the small copy that goes inside the app.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { minify } from "terser";
const root = new URL("../../", import.meta.url), out = new URL("../app/build/www/", import.meta.url);
let s = readFileSync(new URL("index.html", root), "utf8");
const cut = (re, to = "") => { if (!re.test(s)) throw new Error("not found: " + re); s = s.replace(re, () => to); };
cut(/<link rel="manifest"[^>]*>/); cut(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:,">');
cut(/<script>if\("serviceWorker"in navigator\)[^<]*<\/script>/);
// the page inside the app may not load or contact anything
cut(/<meta charset="utf-8">/, `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:">`);
const css = s.match(/<style>([\s\S]*?)<\/style>/)[1];
cut(/<style>[\s\S]*?<\/style>/, "<style>" + css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n+/g, "") + "</style>");
const js = s.match(/<script>([\s\S]*?)<\/script>/)[1];
const m = await minify(js, { ecma: 2017, compress: { passes: 2 }, mangle: true, format: { comments: false } });
if (/__GF=/.test(m.code) && !/GF_TEST/.test(m.code)) throw new Error("test hook left open");
cut(/<script>[\s\S]*?<\/script>/, "<script>" + m.code + "</script>");
if (/https?:\/\//.test(s)) throw new Error("web address found in the app page");
mkdirSync(out, { recursive: true });
writeFileSync(new URL("index.html", out), s);
console.log("app page:", s.length, "characters");
