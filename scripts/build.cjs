const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const root = path.join(__dirname, "..");
const output = path.join(root, "dist");
const apkSource = path.join(root, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const files = [
  "index.html", "app.js", "experience.js", "polish.js", "discovery.js",
  "movie-library.js", "swirl.js", "glass-controls.js", "pwa.js",
  "styles.css", "experience.css", "polish.css", "discovery.css",
  "movie-library.css", "glass-controls.css", "native-app.css", "apk-prompt.css",
  "native-intro.js", "native-loader.js", "apk-prompt.js", "playback-source.js", "movie-index.json",
  "velvet.svg", "desert.svg", "app-icon.svg", "assets/framehouse-mobile.svg",
  "assets/icon-only.png", "assets/icon-foreground.png", "assets/icon-background.png",
  "assets/splash.png", "manifest.webmanifest", "sw.js"
];

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const file of files) {
  const destination = path.join(output, file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, file), destination);
}
esbuild.buildSync({
  entryPoints: [path.join(root, "native-cinema.js")],
  outfile: path.join(output, "native-cinema.js"),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  legalComments: "none"
});

const serverUrl = String(process.env.FRAMEHOUSE_SERVER_URL || "https://framehouse-eiqi.onrender.com").replace(/\/+$/, "");
fs.writeFileSync(
  path.join(output, "runtime-config.js"),
  "window.FRAMEHOUSE_SERVER_URL = " + JSON.stringify(serverUrl) + ";\n"
);
if (fs.existsSync(apkSource)) {
  const downloads = path.join(output, "downloads");
  fs.mkdirSync(downloads, { recursive: true });
  fs.copyFileSync(apkSource, path.join(downloads, "framehouse.apk"));
}
console.log("Built Framehouse web assets in dist/");
