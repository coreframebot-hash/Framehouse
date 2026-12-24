import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { Directory, Filesystem } from "@capacitor/filesystem";

const preferenceKeys = {
  saved: "framehouse:play-later",
  downloads: "framehouse:downloads",
  history: "framehouse:watch-history",
  token: "framehouse:account-token",
  owner: "framehouse:account-owner",
  dirty: "framehouse:account-data-pending"
};
const icons = {
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg>'
};
let savedTitles = [];
let downloads = [];
let accountToken = "";
let account = null;
let activeTab = "home";
let activeDownload = null;
let downloadProgress = 0;
let syncTimer = 0;
let persistence = Promise.resolve();
let profileDataVersion = 0;
let renderViewBase;
let renderHeroBase;
let changeViewBase;
let openDetailBase;
let cardBase;
let bindCardsBase;

function initializeNativeApp() {
  document.documentElement.classList.add("native-app");
  const tabs = document.querySelector(".native-tabs");
  const profileButton = document.querySelector(".native-profile-button");
  tabs.querySelectorAll("[data-native-tab]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.nativeTab));
  });
  profileButton.addEventListener("click", () => navigate("profile"));
  document.querySelector(".native-brand").addEventListener("click", event => {
    event.preventDefault();
    navigate("home");
  });

  renderViewBase = window.renderView;
  renderHeroBase = window.renderHero;
  changeViewBase = window.changeView;
  openDetailBase = window.openDetail;
  cardBase = window.card;
  bindCardsBase = window.bindCards;
  window.card = nativeCard;
  window.bindCards = (...args) => {
    bindCardsBase(...args);
    bindNativeCardActions();
  };
  window.renderView = nativeRenderView;
  window.renderHero = function () {
    renderHeroBase();
    updateNativeHeroSave();
  };
  window.changeView = nativeChangeView;
  window.openDetail = nativeOpenDetail;
  window.saveList = nativeSaveList;
  if (typeof window.saveHistory === "function") window.saveHistory = nativeSaveHistory;

  loadDeviceData().then(() => {
    nativeRenderView();
    return restoreAccount();
  }).catch(error => {
    console.error("[Framehouse] Native data could not be restored:", error.message);
    notify("Your saved data could not be loaded. Check device storage.");
  }).finally(() => nativeRenderView());
}

function readJSON(value, fallback) {
  try {
    const parsed = JSON.parse(value || "");
    return Array.isArray(parsed) ? parsed : fallback;
  } catch { return fallback; }
}

async function loadPreference(key) {
  const result = await Preferences.get({ key });
  return result.value;
}

function queuePersistence(markAccountDataPending = true) {
  const operation = persistence.then(async () => {
    const writes = [
      Preferences.set({ key: preferenceKeys.saved, value: JSON.stringify(savedTitles) }),
      Preferences.set({ key: preferenceKeys.downloads, value: JSON.stringify(downloads) }),
      Preferences.set({ key: preferenceKeys.history, value: JSON.stringify(watchHistory) })
    ];
    if (markAccountDataPending && await loadPreference(preferenceKeys.owner))
      writes.push(Preferences.set({ key: preferenceKeys.dirty, value: "true" }));
    await Promise.all(writes);
  });
  persistence = operation.catch(() => {});
  return operation.then(() => true, error => {
    console.error("[Framehouse] Native data could not be saved:", error.message);
    notify("Framehouse could not save changes to this device.");
    return false;
  });
}

async function loadDeviceData() {
  const [storedSaved, storedDownloads, history] = await Promise.all([
    loadPreference(preferenceKeys.saved), loadPreference(preferenceKeys.downloads), loadPreference(preferenceKeys.history)
  ]);
  let oldSaved = [], oldHistory = [];
  try {
    oldSaved = readJSON(localStorage.getItem("framehouse-list"), []);
    oldHistory = readJSON(localStorage.getItem("framehouse-history"), []);
  } catch (error) { console.warn("[Framehouse] Previous browser data could not be migrated:", error.message); }
  savedTitles = storedSaved === null ? oldSaved : readJSON(storedSaved, []);
  downloads = readJSON(storedDownloads, []);
  watchHistory = history === null ? oldHistory : readJSON(history, []);
  saved = savedTitles;
  await queuePersistence(false);
  updateProfileBadge();
  updateBottomNavigation();
}

function mergeItems(...lists) {
  const merged = new Map();
  for (const item of lists.flat()) {
    if (item?.id && item?.title) merged.set(String(item.id), { ...merged.get(String(item.id)), ...item });
  }
  return [...merged.values()].slice(-200);
}

function mergeHistory(...lists) {
  const entries = new Map();
  for (const entry of lists.flat()) {
    if (!entry?.item?.id) continue;
    const key = String(entry.item.id) + ":" + (Number(entry.season) || 0) + ":" + (Number(entry.episode) || 0);
    const old = entries.get(key);
    if (!old || Number(entry.updated) > Number(old.updated)) entries.set(key, entry);
  }
  return [...entries.values()].sort((a, b) => Number(b.updated) - Number(a.updated)).slice(0, 40);
}

function profileURL(path) {
  const base = String(window.FRAMEHOUSE_SERVER_URL || "").replace(/\/+$/, "");
  if (!base) throw new Error("The Framehouse account server URL is not configured.");
  return base + path;
}

async function profileRequest(path, options = {}) {
  const response = await fetch(profileURL(path), {
    ...options,
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(accountToken ? { Authorization: "Bearer " + accountToken } : {}), ...options.headers }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "The account service could not complete the request.");
    error.status = response.status;
    throw error;
  }
  return result;
}

async function restoreAccount() {
  accountToken = await loadPreference(preferenceKeys.token) || "";
  if (!accountToken) return;
  try {
    const result = await profileRequest("/api/auth/me");
    account = result.user;
    const owner = await loadPreference(preferenceKeys.owner) || "";
    const pending = await loadPreference(preferenceKeys.dirty) === "true";
    const remote = { saved: result.data?.saved || [], history: result.data?.history || [] };
    const importLocal = !owner && !hasProfileData(remote);
    let syncAfterRestore = false;
    if (owner === account.id && pending) {
      syncAfterRestore = true;
    } else if (importLocal) {
      setSavedTitles(mergeItems(savedTitles, remote.saved));
      watchHistory = mergeHistory(watchHistory, remote.history);
      await Preferences.set({ key: preferenceKeys.dirty, value: "true" });
      syncAfterRestore = true;
    } else {
      setSavedTitles(remote.saved);
      watchHistory = remote.history;
      await Preferences.remove({ key: preferenceKeys.dirty });
    }
    await Preferences.set({ key: preferenceKeys.owner, value: account.id });
    await queuePersistence(false);
    updateProfileBadge();
    if (syncAfterRestore) scheduleAccountSync();
  } catch (error) {
    if (error.status === 401) {
      accountToken = "";
      await Preferences.remove({ key: preferenceKeys.token });
      return;
    }
    console.error("[Framehouse] Account could not be restored:", error.message);
    setProfileMessage("Account sync is unavailable. Your data is still saved on this device.");
  }
}

function hasProfileData(data) {
  return Boolean(data?.saved?.length || data?.history?.length);
}

function accountData() {
  return JSON.stringify({ saved: savedTitles.slice(-200), history: watchHistory.slice(0, 40) });
}

function scheduleAccountSync() {
  if (!accountToken) return;
  clearTimeout(syncTimer);
  syncTimer = window.setTimeout(async () => {
    const version = profileDataVersion;
    const snapshot = accountData();
    try {
      await profileRequest("/api/auth/data", { method: "PUT", body: snapshot });
      await persistence;
      if (version === profileDataVersion) {
        await Preferences.remove({ key: preferenceKeys.dirty });
        if (version !== profileDataVersion) {
          await Preferences.set({ key: preferenceKeys.dirty, value: "true" });
          scheduleAccountSync();
        } else setProfileMessage("Your watchlist and progress are synced.");
      } else scheduleAccountSync();
    } catch (error) {
      console.error("[Framehouse] Profile sync failed:", error.message);
      setProfileMessage(error.status === 401 ? "Sign in again to sync your profile." : "Sync is unavailable. Changes remain on this device.");
      if (error.status === 401) {
        accountToken = "";
        account = null;
        await Preferences.remove({ key: preferenceKeys.token });
      }
    }
  }, 700);
}

function persistAndSync() {
  profileDataVersion++;
  queuePersistence();
  scheduleAccountSync();
  if (activeTab === "play-later" || activeTab === "downloads") nativeRenderView();
}

function nativeSaveList() {
  window.__framehouseSaveListBase();
  setSavedTitles(saved);
  syncCardActions();
  persistAndSync();
}

function setSavedTitles(titles) {
  savedTitles = titles;
  saved = titles;
}

function nativeSaveHistory() {
  window.__framehouseSaveHistoryBase();
  persistAndSync();
}

function nativeCard(item) {
  const markup = cardBase(item);
  if (!Capacitor.isNativePlatform()) return markup;
  const later = savedTitles.some(entry => String(entry.id) === String(item.id));
  return '<div class="native-card">' + markup +
    '<div class="native-card-actions">' +
    '<button type="button" data-native-save="' + escapeHTML(item.id) + '" aria-label="' +
    (later ? "Remove " : "Add ") + escapeHTML(item.title) + ' ' + (later ? "from Play Later" : "to Play Later") +
    '" aria-pressed="' + later + '">' + (later ? icons.check : icons.plus) + '</button>' +
    '<button type="button" data-native-download="' + escapeHTML(item.id) + '">' + icons.download + '<span>Download</span></button>' +
    '</div></div>';
}

function nativeRenderView(results) {
  if (!Capacitor.isNativePlatform()) return renderViewBase(results);
  if (view === "saved" && activeTab === "play-later") return renderPlayLater();
  if (view === "native-downloads") return renderDownloads();
  if (view === "native-profile") return renderProfile();
  renderViewBase(results);
  updateNativeHeroSave();
  updateBottomNavigation();
}

function nativeChangeView(next) {
  if (!Capacitor.isNativePlatform()) return changeViewBase(next);
  if (next === "saved" || next === "play-later") return navigate("play-later");
  if (next === "native-downloads") return navigate("downloads");
  if (next === "native-profile") return navigate("profile");
  activeTab = next === "search" ? "search" : "home";
  return changeViewBase(next);
}

function navigate(tab) {
  activeTab = tab;
  if (tab === "profile") {
    view = "native-profile";
    nativeRenderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (tab === "play-later") {
    view = "saved";
    nativeRenderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (tab === "downloads") {
    view = "native-downloads";
    nativeRenderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    window.changeView(tab === "search" ? "search" : "home");
  }
}

function updateBottomNavigation() {
  document.querySelectorAll("[data-native-tab]").forEach(button => {
    if (button.dataset.nativeTab === activeTab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
}

function updateProfileBadge() {
  const button = document.querySelector(".native-profile-button");
  if (button) {
    button.textContent = account?.displayName?.trim()?.charAt(0)?.toUpperCase() || "";
    if (!account) button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>';
    button.setAttribute("aria-label", account ? "Profile for " + account.displayName : "Profile and sign in");
  }
  updateBottomNavigation();
}

function updateNativeHeroSave() {
  const button = $("hero-save");
  const item = features[slide];
  if (!button || !item) return;
  const inList = savedTitles.some(entry => String(entry.id) === String(item.id));
  button.setAttribute("aria-label", inList ? "Remove from Play Later" : "Add to Play Later");
  button.title = "Play Later";
}

function findTitle(id) {
  const historyItems = watchHistory.map(entry => entry.item);
  return [...catalog, ...savedTitles, ...features, ...(lastResults || []), ...historyItems]
    .find(item => String(item?.id) === String(id));
}

function nativeRenderPlayLater() {
  const titles = savedTitles;
  $("hero").hidden = true;
  $("catalog").innerHTML = '<div class="page-head"><h1 class="page-title">Play Later</h1>' +
    '<p class="page-sub">Your personal watchlist, saved on this device.</p></div>' +
    (titles.length ? '<div class="card-grid">' + titles.map(card).join("") + '</div>' :
      '<div class="native-empty"><strong>Your Play Later list is empty</strong>Add a title from any movie card to keep it close.</div>');
  bindCards();
  bindNativeCardActions();
  updateBottomNavigation();
}

function renderPlayLater() {
  nativeRenderPlayLater();
}

function renderDownloads() {
  $("hero").hidden = true;
  const cards = downloads.map(entry => {
    const percent = activeDownload?.fileName === entry.fileName ? downloadProgress : 0;
    return '<article class="native-download-card"><img loading="lazy" src="' + escapeHTML(entry.poster || "") +
      '" alt=""/><div><h2>' + escapeHTML(entry.title) + '</h2><p>Saved for offline viewing</p>' +
      (activeDownload?.fileName === entry.fileName ? '<div class="native-download-progress" role="progressbar" aria-valuenow="' +
        percent + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + percent + '%"></i></div>' : "") +
      '<div class="native-download-actions"><button class="native-download-play" type="button" data-play-download="' +
      escapeHTML(entry.fileName) + '">Play</button><button type="button" data-delete-download="' +
      escapeHTML(entry.fileName) + '">Delete</button></div></div></article>';
  }).join("");
  const current = activeDownload ? '<div class="native-download-current"><p class="native-profile-message" role="status">' +
    (downloadProgress ? "Downloading… " + downloadProgress + "%" : "Preparing download…") +
    '</p><div class="native-download-progress" role="progressbar" aria-valuenow="' + downloadProgress +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + downloadProgress + '%"></i></div></div>' : "";
  $("catalog").innerHTML = '<div class="page-head"><h1 class="page-title">Downloads</h1>' +
    '<p class="page-sub">Movies you have saved for offline viewing.</p></div>' + current +
    (cards ? '<div class="native-download-list" style="display:grid;gap:12px">' + cards + '</div>' :
      '<div class="native-empty"><strong>No downloads yet</strong>Download a movie over Wi-Fi or mobile data to watch it offline.</div>');
  bindDownloadActions();
  updateBottomNavigation();
}

function renderProfile() {
  $("hero").hidden = true;
  $("catalog").innerHTML = account ? renderSignedInProfile() : renderSignInForm();
  bindProfileForm();
  updateBottomNavigation();
}

function renderSignInForm() {
  return '<section class="native-profile"><h1>Your Framehouse</h1><p class="page-sub">Sign in to sync your watchlist and continue watching across devices.</p>' +
    '<form class="native-auth-form" id="native-auth-form"><label>Display name <input name="displayName" maxlength="40" autocomplete="nickname" placeholder="Your name" hidden/></label>' +
    '<label>Email <input name="email" type="email" maxlength="254" autocomplete="email" required/></label>' +
    '<label>Password <input name="password" type="password" minlength="12" maxlength="128" autocomplete="current-password" required/></label>' +
    '<button type="submit" id="native-auth-submit">Sign in</button><button class="native-auth-switch" type="button" id="native-auth-switch">Create an account</button>' +
    '<p class="native-profile-message" id="native-profile-message" role="status"></p></form>' +
    '<p class="notice">Use at least 12 characters. Offline video files stay on this device; your watchlist and progress sync to your account.</p></section>';
}

function renderSignedInProfile() {
  const historyCount = watchHistory.filter(entry => entry.item && entry.time < entry.duration).length;
  return '<section class="native-profile"><h1>Profile</h1><p class="page-sub">Your Framehouse account and viewing activity.</p>' +
    '<div class="native-account-card"><strong>' + escapeHTML(account.displayName) + '</strong><p>' + escapeHTML(account.email) +
    '</p><p>' + savedTitles.length + ' saved titles · ' + historyCount + ' titles in Continue Watching · ' + downloads.length +
    ' downloads on this device</p><p class="native-profile-message" id="native-profile-message" role="status">Your watchlist and progress are synced.</p>' +
    '<button class="native-profile-action" type="button" id="native-sync-now">Sync now</button>' +
    '<button class="native-profile-action" type="button" id="native-sign-out">Sign out</button></div></section>';
}

function setProfileMessage(message) {
  const element = document.querySelector("#native-profile-message");
  if (element) element.textContent = message;
}

function bindProfileForm() {
  const form = $("native-auth-form");
  if (!form) {
    $("native-sync-now")?.addEventListener("click", async () => {
      setProfileMessage("Syncing…");
      try {
        const version = profileDataVersion;
        await profileRequest("/api/auth/data", { method: "PUT", body: accountData() });
        await persistence;
        if (version === profileDataVersion) await Preferences.remove({ key: preferenceKeys.dirty });
        if (version === profileDataVersion) setProfileMessage("Your watchlist and progress are synced.");
        else {
          setProfileMessage("A newer change is waiting to sync.");
          scheduleAccountSync();
        }
      } catch (error) {
        setProfileMessage(error.message);
      }
    });
    $("native-sign-out")?.addEventListener("click", signOut);
    return;
  }
  let registering = false;
  const nameInput = form.elements.displayName;
  const password = form.elements.password;
  const switchButton = $("native-auth-switch");
  const submitButton = $("native-auth-submit");
  const setMode = value => {
    registering = value;
    nameInput.hidden = !value;
    nameInput.required = value;
    nameInput.parentElement.hidden = !value;
    password.autocomplete = value ? "new-password" : "current-password";
    password.minLength = value ? 12 : 1;
    submitButton.textContent = value ? "Create account" : "Sign in";
    switchButton.textContent = value ? "I already have an account" : "Create an account";
  };
  setMode(false);
  switchButton.onclick = () => setMode(!registering);
  form.onsubmit = async event => {
    event.preventDefault();
    submitButton.disabled = true;
    setProfileMessage("Connecting to your account…");
    try {
      const result = await profileRequest(registering ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.elements.email.value, password: password.value,
          ...(registering ? { displayName: nameInput.value } : {}) })
      });
      clearTimeout(syncTimer);
      const previousOwner = await loadPreference(preferenceKeys.owner) || "";
      const pending = await loadPreference(preferenceKeys.dirty) === "true";
      accountToken = result.token;
      account = result.user;
      await Preferences.set({ key: preferenceKeys.token, value: accountToken });
      const remote = { saved: result.data?.saved || [], history: result.data?.history || [] };
      const importLocal = !previousOwner && (registering || !hasProfileData(remote));
      const keepPendingLocal = previousOwner === account.id && pending;
      if (keepPendingLocal) {
        await Preferences.set({ key: preferenceKeys.dirty, value: "true" });
      } else if (importLocal) {
        setSavedTitles(mergeItems(savedTitles, remote.saved));
        watchHistory = mergeHistory(watchHistory, remote.history);
        await Preferences.set({ key: preferenceKeys.dirty, value: "true" });
      } else {
        setSavedTitles(remote.saved);
        watchHistory = remote.history;
        await Preferences.remove({ key: preferenceKeys.dirty });
      }
      await Preferences.set({ key: preferenceKeys.owner, value: account.id });
      await queuePersistence(false);
      updateProfileBadge();
      renderProfile();
      if (keepPendingLocal || importLocal) scheduleAccountSync();
    } catch (error) {
      setProfileMessage(error.message);
    } finally { submitButton.disabled = false; }
  };
}

async function signOut() {
  clearTimeout(syncTimer);
  const token = accountToken;
  setProfileMessage("Signing out…");
  try {
    if (token) await profileRequest("/api/auth/logout", { method: "POST", body: "{}" });
  } catch (error) {
    console.error("[Framehouse] Server sign-out failed:", error.message);
  }
  accountToken = "";
  account = null;
  await Preferences.remove({ key: preferenceKeys.token });
  renderProfile();
  setProfileMessage("Signed out. Your saved downloads remain on this device.");
  updateProfileBadge();
}

function bindNativeCardActions() {
  document.querySelectorAll("[data-native-save]").forEach(button => {
    button.onclick = event => {
      event.stopPropagation();
      const item = findTitle(button.dataset.nativeSave);
      if (item) toggleSaved(item);
    };
  });
  document.querySelectorAll("[data-native-download]").forEach(button => {
    button.onclick = event => {
      event.stopPropagation();
      const item = findTitle(button.dataset.nativeDownload);
      if (item) downloadTitle(item);
    };
  });
}

function syncCardActions() {
  document.querySelectorAll("[data-native-save]").forEach(button => {
    const inList = savedTitles.some(item => String(item.id) === button.dataset.nativeSave);
    button.innerHTML = inList ? icons.check : icons.plus;
    button.setAttribute("aria-pressed", String(inList));
    button.setAttribute("aria-label", (inList ? "Remove " : "Add ") +
      (findTitle(button.dataset.nativeSave)?.title || "title") + (inList ? " from Play Later" : " to Play Later"));
  });
}

function bindDownloadActions() {
  document.querySelectorAll("[data-play-download]").forEach(button => {
    button.onclick = () => playDownloaded(button.dataset.playDownload);
  });
  document.querySelectorAll("[data-delete-download]").forEach(button => {
    button.onclick = () => deleteDownload(button.dataset.deleteDownload);
  });
}

async function resolveDirectDownload(item) {
  const originalId = String(item.id);
  const detail = detailsCache.get(originalId) || await getDetailData(originalId);
  const subject = detail?.subject || {};
  const subjectId = subjectIdAliases.get(originalId) || String(subject.subjectId || subject.subject_id || subject.id || originalId);
  const response = await api(API_ROUTES.sources(subjectId, 0, 0, subject.detailPath || subject.detail_path || item.slug || ""), 70000);
  const media = response.data?.media || response.data?.result || response.data || response;
  return playbackDownloads(media);
}

async function downloadTitle(item) {
  if (activeDownload) {
    notify("One download is already in progress. Please wait for it to finish.");
    return;
  }
  if (item.preview) {
    notify("This sample title is not available for download.");
    return;
  }
  let listener;
  const fileName = safeFileName(item);
  activeDownload = { fileName, url: "" };
  downloadProgress = 0;
  if (activeTab === "downloads") renderDownloads();
  try {
    const sources = await resolveDirectDownload(item);
    if (!sources.length) {
      notify("This title uses an embedded or streamed source; a direct offline download is unavailable.");
      return;
    }
    const source = sources[0].downloadUrl;
    activeDownload.url = source;
    listener = await Filesystem.addListener("progress", event => {
      const total = Number(event.contentLength) || 0;
      const current = Number(event.bytes) || 0;
      if (total > 0) downloadProgress = Math.min(100, Math.floor(current / total * 100));
      if (activeTab === "downloads") renderDownloads();
    });
    const result = await Filesystem.downloadFile({
      url: source, path: fileName, directory: Directory.Data, progress: true
    });
    downloads = [...downloads.filter(entry => entry.fileName !== fileName), {
      id: String(item.id), title: item.title, poster: imageFor(item), item: { ...item },
      localPath: result.path || fileName, fileName,
      downloadedAt: Date.now()
    }];
    downloadProgress = 100;
    if (await queuePersistence(false)) notify(item.title + " is ready to watch offline.");
    else notify(item.title + " downloaded, but its offline listing could not be saved.");
  } catch (error) {
    console.error("[Framehouse] Movie download failed:", error.message);
    notify("Download failed. Check your connection and try again.");
  } finally {
    activeDownload = null;
    downloadProgress = 0;
    if (listener) {
      try { await listener.remove(); }
      catch (error) { console.warn("[Framehouse] Download progress listener could not be removed:", error.message); }
    }
    if (activeTab === "downloads") renderDownloads();
  }
}

function safeFileName(item) {
  const title = String(item.title || "movie").toLowerCase().normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "movie";
  const id = String(item.id).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "title";
  return title + "-" + id + ".mp4";
}

async function deleteDownload(fileName) {
  const entry = downloads.find(item => item.fileName === fileName);
  if (!entry) return;
  try {
    await Filesystem.deleteFile({ path: entry.fileName, directory: Directory.Data });
    downloads = downloads.filter(item => item.fileName !== fileName);
    const persisted = await queuePersistence(false);
    renderDownloads();
    notify(persisted ? entry.title + " was removed from downloads." :
      "The video was deleted, but the download list could not be updated.");
  } catch (error) {
    console.error("[Framehouse] Download could not be deleted:", error.message);
    notify("The saved video could not be deleted. Try again.");
  }
}

function playDownloaded(fileName) {
  const entry = downloads.find(item => item.fileName === fileName);
  if (!entry) return;
  const dialog = document.createElement("dialog");
  dialog.className = "watch-dialog";
  dialog.setAttribute("aria-label", "Offline video player");
  dialog.innerHTML = '<section class="watch-player-shell"><button class="player-modal-close" type="button" aria-label="Close player">←</button>' +
    '<video class="player" controls autoplay playsinline></video></section>';
  const video = dialog.querySelector("video");
  video.src = Capacitor.convertFileSrc(entry.localPath);
  if (entry.item && typeof window.trackPlayback === "function") window.trackPlayback(video, entry.item);
  document.body.append(dialog);
  dialog.querySelector(".player-modal-close").onclick = () => dialog.close();
  dialog.addEventListener("close", () => { video.pause(); video.removeAttribute("src"); video.load(); dialog.remove(); });
  video.addEventListener("error", () => notify("This offline video could not be opened on this device."));
  dialog.showModal();
}

async function nativeOpenDetail(item) {
  await openDetailBase(item);
  if (!Capacitor.isNativePlatform()) return;
  const actions = $("detail-content").querySelector(".detail-body .hero-actions") ||
    document.querySelector(".detail-tools");
  if (!actions || actions.querySelector("#native-detail-download")) return;
  const saveButton = $("detail-content").querySelector("#detail-save") || $("page-save");
  if (saveButton) {
    saveButton.innerHTML = (savedTitles.some(entry => String(entry.id) === String(item.id)) ? icons.check : icons.plus) + " Play Later";
    saveButton.setAttribute("aria-label", "Toggle Play Later");
    saveButton.onclick = () => {
      toggleSaved(item);
      saveButton.innerHTML = (savedTitles.some(entry => String(entry.id) === String(item.id)) ? icons.check : icons.plus) + " Play Later";
    };
  }
  const downloadButton = document.createElement("button");
  downloadButton.className = "secondary";
  downloadButton.classList.add("native-detail-download");
  downloadButton.id = "native-detail-download";
  downloadButton.type = "button";
  downloadButton.innerHTML = icons.download + " Download";
  downloadButton.onclick = () => downloadTitle(item);
  actions.append(downloadButton);
}

function notify(message) {
  let toast = document.querySelector(".native-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "native-toast";
    toast.setAttribute("role", "status");
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toast._timer);
  toast._timer = window.setTimeout(() => toast.classList.remove("is-visible"), 4200);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
}

window.__framehouseSaveListBase = window.saveList;
window.__framehouseSaveHistoryBase = window.saveHistory;

if (Capacitor.isNativePlatform()) initializeNativeApp();
