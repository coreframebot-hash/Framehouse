(() => {
  if (window.Capacitor?.isNativePlatform?.()) return;
  const key = "framehouse-apk-remind-after";
  let remindAfter = 0;
  try { remindAfter = Number(localStorage.getItem(key)) || 0; } catch {}
  if (remindAfter > Date.now()) return;

  const dialog = document.createElement("dialog");
  dialog.className = "apk-prompt";
  dialog.setAttribute("aria-labelledby", "apk-prompt-title");
  let apkURL = "/downloads/framehouse.apk";
  try {
    const configured = new URL(window.FRAMEHOUSE_APK_URL || apkURL, location.origin);
    if (configured.protocol === "https:" || configured.protocol === "http:") apkURL = configured.href;
  } catch {}
  dialog.innerHTML = '<button class="apk-prompt-close" type="button" aria-label="Close">×</button>' +
    '<span class="apk-prompt-kicker">TAKE FRAMEHOUSE WITH YOU</span>' +
    '<h2 id="apk-prompt-title">Your next story, anywhere.</h2>' +
    '<p>Get the Framehouse Android app for a more cinematic mobile experience.</p>' +
    '<a class="apk-download-button" href="' + escapeAttribute(apkURL) + '">Download APK</a>' +
    '<small>1. Download the APK. 2. Open it and allow Android to install apps from this source if prompted.</small>' +
    '<button class="apk-remind-button" type="button">Remind Me Later</button>';
  document.body.append(dialog);
  const dismiss = () => { if (dialog.open) dialog.close(); };
  dialog.querySelector(".apk-prompt-close").onclick = dismiss;
  dialog.querySelector(".apk-remind-button").onclick = () => {
    try { localStorage.setItem(key, String(Date.now() + 24 * 60 * 60 * 1000)); } catch {}
    dismiss();
  };
  dialog.addEventListener("click", event => { if (event.target === dialog) dismiss(); });
  window.setTimeout(() => { if (!dialog.open) dialog.showModal(); }, 1600);

  function escapeAttribute(value) {
    return String(value).replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
  }
})();
