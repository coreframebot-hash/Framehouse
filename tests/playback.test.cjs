const test = require("node:test");
const assert = require("node:assert/strict");
const playback = require("../playback-source.js");

test("Coreframe mobile CDN MP4 streams are playable", () => {
  assert.equal(playback.isSupported({
    source: "Mobile Native CDN",
    format: "MP4",
    quality: "1080p",
    url: "https://macdn.aoneroom.com/movie.mp4",
    headers: { Referer: "https://api3.aoneroom.com/" }
  }), true);
});

test("playback source filter still rejects non-MP4 and DASH sources", () => {
  assert.equal(playback.isSupported({ format: "HLS", url: "https://media.example/video.m3u8" }), false);
  assert.equal(playback.isSupported({ format: "MP4", url: "https://media.example/manifest.mpd" }), false);
  assert.equal(playback.isSupported({ format: "MP4", url: "" }), false);
});
