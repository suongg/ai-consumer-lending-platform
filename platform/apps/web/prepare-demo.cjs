// Explicit list only. The private aggregate source and customer file stay outside public/.
const fs = require("node:fs");
const path = require("node:path");
const src = path.resolve(__dirname, "../../UIUX/Interactive");
const out = path.join(__dirname, "public/demo");
if (!fs.existsSync(src) && fs.existsSync(path.join(out, "index.html")))
  process.exit(0);
fs.mkdirSync(out, { recursive: true });
for (const name of [
  "index.html",
  "portfolio.html",
  "portfolio.css",
  "portfolio.js",
  "summary.js",
  "icons.js",
  "app.js",
  "style.css",
  "workspace.css",
  "screens.js",
  "workspace.js",
  "glass.svg",
  "DMsans.ttf",
  "OFL.txt",
  "lucian-LICENSE.txt",
  "lucide-LICENSE.txt",
]) {
  fs.copyFileSync(path.join(src, name), path.join(out, name));
}
