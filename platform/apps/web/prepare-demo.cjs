// Publish only the synthetic, offline prototype. Never include the project root or API.
const fs = require("node:fs");
const path = require("node:path");
const src = path.resolve(__dirname, "../../UIUX/Interactive");
const out = path.join(__dirname, "public/demo");
fs.mkdirSync(out, { recursive: true });
for (const name of [
  "index.html",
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
