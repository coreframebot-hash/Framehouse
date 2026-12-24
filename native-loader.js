(() => {
  if (!window.Capacitor?.isNativePlatform?.()) return;
  const script = document.createElement("script");
  script.src = "/native-cinema.js";
  script.onerror = () => console.error("[Framehouse] Native app module failed to load.");
  document.head.append(script);
})();
