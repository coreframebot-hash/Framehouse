const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const output = path.join(root, "dist");
const files = [
  "index.html", "app.js", "experience.js", "polish.js", "discovery.js",
  "movie-library.js", "swirl.js", "glass-controls.js", "pwa.js",
  "styles.css", "experience.css", "polish.css", "discovery.css",
  "movie-library.css", "glass-controls.css", "movie-index.json",
  "velvet.svg", "desert.svg", "app-icon.svg", "manifest.webmanifest", "sw.js"
];

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const file of files) fs.copyFileSync(path.join(root, file), path.join(output, file));

const serverUrl = String(process.env.FRAMEHOUSE_SERVER_URL || "https://framehouse-movies.onrender.com").replace(/\/+$/, "");
fs.writeFileSync(
  path.join(output, "runtime-config.js"),
  "window.FRAMEHOUSE_SERVER_URL = " + JSON.stringify(serverUrl) + ";\n"
);
console.log("Built Framehouse web assets in dist/");
