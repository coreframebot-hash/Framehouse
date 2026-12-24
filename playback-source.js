(function (root) {
  const playback = Object.freeze({
    isSupported(source) {
      if (!source || String(source.format || "").toUpperCase() !== "MP4") return false;
      const url = String(source.url || source.streamUrl || "");
      return Boolean(url) && !/\.mpd(?:$|[?#])/i.test(url);
    }
  });
  root.FramehousePlayback = playback;
  if (typeof module !== "undefined" && module.exports) module.exports = playback;
})(typeof window === "undefined" ? globalThis : window);
