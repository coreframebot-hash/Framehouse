(() => {
  if (!window.Capacitor?.isNativePlatform?.()) return;
  document.documentElement.classList.add("native-app");
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = "#09090B";
  const intro = document.createElement("div");
  intro.id = "native-intro";
  intro.setAttribute("role", "presentation");
  intro.innerHTML = '<img src="/assets/framehouse-mobile.svg" alt="Framehouse"/>';
  document.body.prepend(intro);

  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(48, context.currentTime);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.13, context.currentTime + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 2.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      context.resume().catch(error =>
        console.warn("[Framehouse] Intro audio could not start:", error.message));
      oscillator.start();
      oscillator.stop(context.currentTime + 2.25);
      window.setTimeout(() => context.close().catch(error =>
        console.warn("[Framehouse] Intro audio context could not close:", error.message)), 2400);
    }
  } catch (error) {
    console.warn("[Framehouse] Intro audio is unavailable:", error.message);
  }

  window.setTimeout(() => intro.classList.add("is-exiting"), 2150);
  window.setTimeout(() => intro.remove(), 2700);
})();
