import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";

const movieBoxBase = "https://moviebox.davidcyril.name.ng";
const storageKeys = {
  saved: "framehouse:play-later",
  downloads: "framehouse:downloads",
  history: "framehouse:watch-history",
  theme: "framehouse:theme"
};
const icons = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10.5 9-7 9 7v10H14v-6h-4v6H3z"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>',
  later: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>',
  downloads: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg>',
  profile: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>'
};

if (Capacitor.isNativePlatform()) initializeNativeCinema();

function initializeNativeCinema() {
  const core = window.FramehouseCore;
  if (!core) {
    console.error("[Framehouse] Native app cannot start because the main catalog bridge is unavailable.");
    return;
  }

  const root = document.createElement("div");
  root.id = "native-app-root";
  root.innerHTML = '<header class="native-topbar"><a class="native-brand" href="#" aria-label="Framehouse home">' +
    '<img src="/assets/framehouse-mobile.svg" alt=""/><span>FRAMEHOUSE</span></a>' +
    '<button class="native-profile-button" type="button" data-profile aria-label="Profile and account">' +
    icons.profile + '</button></header><main class="native-page" id="native-page"></main>' +
    '<nav class="native-bottom-nav" aria-label="Primary navigation">' +
    tabButton("home", "Home", icons.home) + tabButton("search", "Search", icons.search) +
    tabButton("profile", "Profile", icons.profile) + tabButton("downloads", "Downloads", icons.downloads) +
    '</nav><dialog class="native-sheet-dialog" id="native-details" aria-label="Movie details"></dialog>' +
    '<div class="native-toast" role="status" aria-live="polite"></div>';
  document.body.append(root);

  let activeTab = "home";
  let profileSection = "overview";
  let heroTimer = 0;
  let featureIndex = 0;
  let currentTheme = "dark";
  let savedTitles = [];
  let downloads = [];
  let searchQuery = "";
  let searchResults = [];
  let searchTimer = 0;
  let selectedItem = null;
  let downloadOptions = [];
  let activeDownload = null;
  let detailsCloseTimer = 0;
  let toastTimer = 0;
  let storageReady = false;
  let persistence = Promise.resolve();

  const page = root.querySelector("#native-page");
  const details = root.querySelector("#native-details");
  const toast = root.querySelector(".native-toast");
  const systemTheme = window.matchMedia?.("(prefers-color-scheme: light)");
  systemTheme?.addEventListener?.("change", () => {
    if (currentTheme === "system") applyTheme();
  });

  const saveHistoryBase = window.saveHistory;
  window.saveHistory = function (...args) {
    if (typeof saveHistoryBase === "function") saveHistoryBase.apply(window, args);
    if (storageReady) void persistState().catch(error => {
      console.error("[Framehouse] Watch history could not be saved:", error.message);
      showToast("Watch progress could not be saved on this device.");
    });
  };

  root.querySelector(".native-brand").addEventListener("click", event => {
    event.preventDefault();
    navigate("home");
  });
  root.addEventListener("click", handleClick);
  root.addEventListener("input", event => {
    if (event.target.matches("#native-search-input")) {
      searchQuery = event.target.value;
      clearTimeout(searchTimer);
      searchTimer = window.setTimeout(runSearch, 260);
      const status = page.querySelector(".native-search-status");
      if (status) status.textContent = searchQuery.trim() ? "Searching…" : "";
    }
  });
  root.addEventListener("change", event => {
    if (event.target.matches("#native-theme-select")) void saveTheme(event.target.value);
  });
  details.addEventListener("click", event => {
    if (event.target === details) closeDetails();
  });
  details.addEventListener("cancel", event => {
    event.preventDefault();
    closeDetails();
  });
  let dragStart = 0;
  details.addEventListener("pointerdown", event => {
    if (event.target.closest(".native-sheet-handle")) dragStart = event.clientY;
  });
  details.addEventListener("pointerup", event => {
    if (dragStart && event.clientY - dragStart > 100) closeDetails();
    dragStart = 0;
  });

  window.addEventListener("framehouse:catalog-ready", render);
  window.FramehouseNativeRefresh = render;

  loadDeviceState().then(render).catch(error => {
    console.error("[Framehouse] Native preferences could not be loaded:", error.message);
    showToast("Saved titles and downloads could not be loaded.");
    render();
  });

  function tabButton(name, label, icon) {
    return '<button type="button" class="native-tab" data-tab="' + name + '" aria-current="' +
      (name === "home" ? "page" : "false") + '">' + icon + '<span>' + label + '</span></button>';
  }

  async function loadDeviceState() {
    const [storedSaved, storedDownloads, storedHistory, storedTheme] = await Promise.all([
      Preferences.get({ key: storageKeys.saved }),
      Preferences.get({ key: storageKeys.downloads }),
      Preferences.get({ key: storageKeys.history }),
      Preferences.get({ key: storageKeys.theme })
    ]);
    savedTitles = readArray(storedSaved.value, readBrowserList("framehouse-list"));
    downloads = readArray(storedDownloads.value, []);
    core.setSaved(savedTitles);
    core.setWatchHistory(readArray(storedHistory.value, readBrowserList("framehouse-history")));
    currentTheme = ["dark", "light", "system"].includes(storedTheme.value) ? storedTheme.value : "dark";
    applyTheme();
    storageReady = true;
    await persistState();
  }

  function readArray(value, fallback) {
    if (!value) return fallback;
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (error) {
      console.warn("[Framehouse] Stored native data could not be parsed:", error.message);
      return fallback;
    }
  }

  function readBrowserList(key) {
    try {
      const value = localStorage.getItem(key);
      return value ? readArray(value, []) : [];
    } catch (error) {
      console.warn("[Framehouse] Browser data could not be migrated:", error.message);
      return [];
    }
  }

  function persistState() {
    const operation = persistence.then(() => Promise.all([
      Preferences.set({ key: storageKeys.saved, value: JSON.stringify(savedTitles) }),
      Preferences.set({ key: storageKeys.downloads, value: JSON.stringify(downloads) }),
      Preferences.set({ key: storageKeys.history, value: JSON.stringify(core.watchHistory) })
    ]));
    persistence = operation.catch(() => {});
    return operation;
  }

  function navigate(tab) {
    activeTab = tab;
    if (tab === "profile") profileSection = "overview";
    root.querySelectorAll("[data-tab]").forEach(button => {
      button.setAttribute("aria-current", button.dataset.tab === tab ? "page" : "false");
    });
    page.scrollTop = 0;
    render();
  }

  function render() {
    clearInterval(heroTimer);
    heroTimer = 0;
    if (activeTab === "home") renderHome();
    else if (activeTab === "search") renderSearch();
    else if (activeTab === "profile" && profileSection === "play-later") renderPlayLater();
    else if (activeTab === "downloads") renderDownloads();
    else renderProfile();
  }

  function renderHome() {
    if (!core.catalogReady) {
      page.innerHTML = '<div class="native-tab-content"><div class="native-skeleton native-skeleton-hero"></div>' +
        skeletonShelf() + skeletonShelf() + '</div>';
      return;
    }
    const featured = core.features[0] || core.catalog[0];
    const shelves = core.homeShelves.length ? core.homeShelves : [
      { title: "Trending now", items: core.catalog.slice(0, 12) },
      { title: "Popular movies", items: core.catalog.filter(item => item.type !== "series") },
      { title: "TV series", items: core.catalog.filter(item => item.type === "series") }
    ];
    page.innerHTML = '<div class="native-tab-content">' +
      (featured ? heroMarkup(featured) : '<div class="native-empty">No titles are available right now.</div>') +
      shelves.map(shelf => posterShelf(shelf.title, shelf.items)).join("") + '</div>';
    if (core.features.length > 1) {
      heroTimer = window.setInterval(rotateFeature, 7000);
    }
  }

  function rotateFeature() {
    if (activeTab !== "home" || !core.features.length) return;
    featureIndex = (featureIndex + 1) % core.features.length;
    const current = page.querySelector(".native-hero");
    if (!current) return;
    const template = document.createElement("template");
    template.innerHTML = heroMarkup(core.features[featureIndex]);
    current.replaceWith(template.content.firstElementChild);
  }

  function heroMarkup(item) {
    const art = core.heroArt(item) || core.image(item);
    return '<section class="native-hero" aria-label="Featured title" style="background-image:url(&quot;' +
      escapeHTML(art) + '&quot;)"><div class="native-hero-content"><h1>' + escapeHTML(item.title) +
      '</h1><div class="native-metadata">' + metadata(item) + '</div><div class="native-hero-actions">' +
      '<button class="native-button native-button-primary" data-action="hero-play" data-id="' +
      escapeHTML(item.id) + '">▶ Play</button><button class="native-button native-button-secondary" ' +
      'data-action="save" data-id="' + escapeHTML(item.id) + '">' +
      (isSaved(item) ? "✓ Play Later" : "+ Play Later") + '</button></div></div></section>';
  }

  function metadata(item) {
    const genre = String(item.genre || "").split(/[·,]/)[0].trim();
    return [item.year || "", genre, "HD"].filter(Boolean).slice(0, 3)
      .map(value => "<span>" + escapeHTML(value) + "</span>").join("");
  }

  function posterShelf(title, items) {
    if (!items?.length) return "";
    return '<section class="native-shelf"><div class="native-shelf-heading"><h2>' +
      escapeHTML(title) + '</h2></div><div class="native-poster-row">' +
      items.map(posterCard).join("") + '</div></section>';
  }

  function posterCard(item) {
    const poster = core.image(item);
    return '<article class="native-poster-card"><button class="native-poster" type="button" data-open-id="' +
      escapeHTML(item.id) + '" aria-label="View details for ' + escapeHTML(item.title) + '">' +
      '<img loading="lazy" src="' + escapeHTML(poster) + '" alt=""/></button><span class="native-poster-title">' +
      escapeHTML(item.title) + '</span></article>';
  }

  function skeletonShelf() {
    return '<section class="native-shelf"><div class="native-shelf-heading"><h2 class="native-skeleton" ' +
      'style="width:150px;height:20px;border-radius:5px"></h2></div><div class="native-skeleton-row">' +
      Array.from({ length: 4 }, () => '<div class="native-skeleton native-skeleton-poster"></div>').join("") +
      '</div></section>';
  }

  function renderSearch() {
    page.innerHTML = '<div class="native-tab-content"><div class="native-page-heading"><h1>Search</h1>' +
      '<p>Find your next movie or series.</p></div><label class="native-search">' + icons.search +
      '<input id="native-search-input" type="search" placeholder="Search movies and series" value="' +
      escapeHTML(searchQuery) + '" autocomplete="off"/></label><p class="native-search-status" role="status"></p>' +
      '<div class="native-poster-grid" id="native-search-results">' +
      searchResults.map(posterCard).join("") + '</div></div>';
  }

  async function runSearch() {
    const query = searchQuery.trim();
    const resultArea = page.querySelector("#native-search-results");
    const status = page.querySelector(".native-search-status");
    if (!resultArea || !query) {
      if (resultArea) resultArea.replaceChildren();
      if (status) status.textContent = "";
      return;
    }
    if (status) status.textContent = "Searching…";
    try {
      searchResults = await core.search(query);
      if (activeTab !== "search" || searchQuery.trim() !== query) return;
      resultArea.innerHTML = searchResults.length ? searchResults.map(posterCard).join("") :
        '<p class="native-empty">No titles found.</p>';
      if (status) status.textContent = "";
    } catch (error) {
      console.error("[Framehouse] Native search failed:", error.message);
      if (status) status.textContent = "Search is unavailable. Try again in a moment.";
    }
  }

  function renderPlayLater() {
    page.innerHTML = '<div class="native-tab-content"><div class="native-page-heading">' +
      '<button class="native-back-link" type="button" data-action="profile-back">‹ Profile</button>' +
      '<h1>My List</h1><p>Your saved titles, ready when you are.</p></div>' +
      (savedTitles.length ? '<div class="native-poster-grid">' + savedTitles.map(posterCard).join("") + '</div>' :
        '<div class="native-empty">Your Play Later list is empty.</div>') + '</div>';
  }

  function renderDownloads() {
    const current = activeDownload ? '<div class="native-download-card"><div></div><div><h2>' +
      escapeHTML(activeDownload.title) + '</h2><p>Downloading… ' + activeDownload.progress + '%</p>' +
      progressMarkup(activeDownload.progress) + '</div></div>' : "";
    const cards = downloads.map(entry => '<article class="native-download-card"><img src="' +
      escapeHTML(entry.poster || "") + '" alt=""/><div><h2>' + escapeHTML(entry.title) +
      '</h2><p>Available offline</p><div class="native-download-actions">' +
      '<button type="button" data-action="play-offline" data-file="' + escapeHTML(entry.fileName) +
      '">Play</button><button type="button" data-action="delete-download" data-file="' +
      escapeHTML(entry.fileName) + '">Delete</button></div></div></article>').join("");
    page.innerHTML = '<div class="native-tab-content"><div class="native-page-heading">' +
      '<h1>Downloads</h1><p>Watch without an internet connection.</p></div><div class="native-download-list">' +
      current + cards + (!current && !cards ? '<div class="native-empty">No downloads yet.</div>' : "") +
      '</div></div>';
  }

  function progressMarkup(progress) {
    return '<div class="native-progress-track" role="progressbar" aria-valuenow="' + progress +
      '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + progress + '%"></i></div>';
  }

  function renderProfile() {
    page.innerHTML = '<div class="native-tab-content"><div class="native-page-heading">' +
      '<h1>Profile</h1><p>Your Framehouse, your way.</p></div>' +
      '<div class="native-profile-content"><button class="native-profile-link" type="button" data-action="profile-list">' +
      icons.later + '<span><strong>My List</strong><small>' + savedTitles.length +
      (savedTitles.length === 1 ? ' title' : ' titles') + ' saved</small></span><b>›</b></button>' +
      '<label class="native-theme-setting">App theme<select id="native-theme-select">' +
      '<option value="system" ' + (currentTheme === "system" ? "selected" : "") + '>System default</option>' +
      '<option value="dark" ' + (currentTheme === "dark" ? "selected" : "") + '>Dark</option>' +
      '<option value="light" ' + (currentTheme === "light" ? "selected" : "") + '>Light</option>' +
      '</select></label><p>Play Later titles and watch progress are saved on this device. Offline downloads stay available in Downloads.</p></div></div>';
  }

  async function saveTheme(theme) {
    if (!["dark", "light", "system"].includes(theme)) return;
    currentTheme = theme;
    applyTheme();
    try {
      await Preferences.set({ key: storageKeys.theme, value: theme });
    } catch (error) {
      console.error("[Framehouse] App theme could not be saved:", error.message);
      showToast("Your theme preference could not be saved.");
    }
  }

  function applyTheme() {
    const resolvedTheme = systemTheme?.matches ? "light" : "dark";
    root.dataset.theme = currentTheme === "system" ? resolvedTheme : currentTheme;
  }

  async function handleClick(event) {
    const tab = event.target.closest("[data-tab]");
    if (tab) return navigate(tab.dataset.tab);
    if (event.target.closest("[data-profile]")) {
      navigate("profile");
      page.scrollTop = 0;
      return;
    }
    const action = event.target.closest("[data-action]");
    const poster = event.target.closest("[data-open-id]");
    if (poster) {
      const item = core.findTitle(poster.dataset.openId) ||
        [...searchResults, ...savedTitles].find(entry => String(entry.id) === poster.dataset.openId);
      if (item) openDetails(item);
      return;
    }
    if (!action) return;
    if (action.dataset.action === "profile-list") {
      profileSection = "play-later";
      render();
      return;
    }
    if (action.dataset.action === "profile-back") {
      profileSection = "overview";
      render();
      return;
    }
    const item = action.dataset.id ? core.findTitle(action.dataset.id) ||
      [...searchResults, ...savedTitles].find(entry => String(entry.id) === action.dataset.id) : selectedItem;
    if (action.dataset.action === "hero-play" && item) return playOnline(item);
    if (action.dataset.action === "save" && item) return toggleSaved(item);
    if (action.dataset.action === "watch" && item) return playOnline(item);
    if (action.dataset.action === "download" && item) return prepareDownload(item);
    if (action.dataset.action === "download-selected") return startSelectedDownload();
    if (action.dataset.action === "close-details") return closeDetails();
    if (action.dataset.action === "delete-download") return deleteDownload(action.dataset.file);
    if (action.dataset.action === "play-offline") return playOffline(action.dataset.file);
  }

  function isSaved(item) {
    return savedTitles.some(entry => String(entry.id) === String(item.id));
  }

  async function toggleSaved(item) {
    core.toggleSaved(item);
    savedTitles = [...core.saved];
    try {
      await persistState();
      showToast(isSaved(item) ? "Added to Play Later." : "Removed from Play Later.");
      render();
      if (selectedItem && String(selectedItem.id) === String(item.id) && details.open) renderDetails();
    } catch (error) {
      console.error("[Framehouse] Play Later could not be saved:", error.message);
      showToast("Framehouse could not save this title.");
    }
  }

  function openDetails(item) {
    clearTimeout(detailsCloseTimer);
    details.classList.remove("is-closing");
    selectedItem = item;
    downloadOptions = [];
    renderDetails();
    if (!details.open) details.showModal();
    requestAnimationFrame(() => details.classList.add("is-visible"));
    details.querySelector(".native-sheet-handle").focus({ preventScroll: true });
    if (!item.preview) {
      core.detail(item.id).then(data => {
        const subject = data?.subject || data?.data?.subject;
        if (!subject || selectedItem !== item || !details.open) return;
        item.description = item.description || subject.description || subject.synopsis || "";
        item.rating = item.rating || subject.imdbRatingValue || subject.rating || "";
        item.backdrop = item.backdrop || subject.stills?.url || subject.trailer?.cover?.url || "";
        renderDetails();
      }).catch(error => console.warn("[Framehouse] Native title details are unavailable:", error.message));
    }
  }

  function renderDetails() {
    if (!selectedItem) return;
    const item = selectedItem;
    const art = core.heroArt(item) || core.image(item);
    const isSeries = item.type === "series";
    details.innerHTML = '<article class="native-sheet"><button class="native-sheet-handle" type="button" ' +
      'data-action="close-details" aria-label="Close details"></button><div class="native-sheet-art" style="background-image:linear-gradient(0deg,#11111555,transparent),url(&quot;' +
      escapeHTML(art) + '&quot;)"></div><div class="native-sheet-body"><h2>' + escapeHTML(item.title) +
      '</h2><div class="native-metadata">' + metadata(item) + (item.rating ? '<span>★ ' +
      escapeHTML(item.rating) + '</span>' : "") + '</div><p>' +
      escapeHTML(item.description || "A synopsis is not available for this title.") + '</p>' +
      (isSeries ? '<div class="native-sheet-extras"><label>Season<input id="native-season" type="number" min="1" value="1"/></label>' +
      '<label>Episode<input id="native-episode" type="number" min="1" value="1"/></label></div>' : "") +
      '<div class="native-sheet-actions"><button class="native-button native-button-primary" data-action="watch">▶ Watch Now</button>' +
      '<button class="native-button native-button-secondary" data-action="save">' +
      (isSaved(item) ? "✓ Play Later" : "+ Play Later") + '</button>' +
      '<button class="native-button native-button-secondary" data-action="download">⬇ Download</button></div>' +
      (downloadOptions.length > 1 ? qualityMarkup() : "") +
      '<p class="native-details-status" role="status"></p></div></article>';
  }

  function qualityMarkup() {
    return '<div class="native-quality"><label>Download quality<select id="native-quality-select">' +
      downloadOptions.map((option, index) => '<option value="' + index + '">' +
        escapeHTML(option.label) + '</option>').join("") + '</select></label>' +
      '<button class="native-button native-button-primary" data-action="download-selected" style="width:100%;margin-top:12px">⬇ Download</button></div>';
  }

  function closeDetails() {
    if (!details.open) return;
    details.classList.remove("is-visible");
    details.classList.add("is-closing");
    clearTimeout(detailsCloseTimer);
    detailsCloseTimer = window.setTimeout(() => {
      details.close();
      details.classList.remove("is-closing");
      selectedItem = null;
    }, 350);
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3600);
  }

  function playOnline(item) {
    const season = Math.max(0, Number(details.querySelector("#native-season")?.value) || 0);
    const episode = Math.max(0, Number(details.querySelector("#native-episode")?.value) || 0);
    if (item.type === "series" && (!season || !episode)) {
      showToast("Choose a season and episode first.");
      return;
    }
    closeDetails();
    core.play(item, season, episode);
  }

  function episodeNumbers(item) {
    if (item.type !== "series") return { season: 0, episode: 0 };
    return {
      season: Math.max(1, Number(details.querySelector("#native-season")?.value) || 1),
      episode: Math.max(1, Number(details.querySelector("#native-episode")?.value) || 1)
    };
  }

  async function prepareDownload(item) {
    if (activeDownload) {
      showToast("A download is already in progress.");
      return;
    }
    const status = details.querySelector(".native-details-status");
    if (status) status.textContent = "Finding offline sources…";
    try {
      const numbers = episodeNumbers(item);
      downloadOptions = await findDownloadSources(item, numbers.season, numbers.episode);
      if (!downloadOptions.length) throw new Error("The download service returned no downloadable sources.");
      if (downloadOptions.length > 1) {
        renderDetails();
        const updatedStatus = details.querySelector(".native-details-status");
        if (updatedStatus) updatedStatus.textContent = "Choose a quality, then download.";
        return;
      }
      await downloadSource(item, downloadOptions[0], numbers.season, numbers.episode);
    } catch (error) {
      console.error("[Framehouse] Offline sources could not be loaded:", error.message);
      if (status?.isConnected) status.textContent = error.message || "Download sources are unavailable. Please try again.";
      else showToast("Download sources are unavailable. Please try again.");
    }
  }

  async function findDownloadSources(item, season, episode) {
    let id = item.movieboxId || item.subjectId || item.subject_id || "";
    let titleSearchError;
    if (!id) {
      try {
        const searchUrl = movieBoxBase + "/api/search/" + encodeURIComponent(item.title.trim());
        const searchData = await movieBoxJSON(searchUrl);
        const matches = collectObjects(searchData, ["items", "results", "subjects", "list"]);
        const normalized = normalizeTitle(item.title);
        const match = matches.find(entry => normalizeTitle(entry.title || entry.name) === normalized);
        id = match?.subjectId || match?.subject_id || match?.id || "";
      } catch (error) {
        titleSearchError = error;
      }
    }
    if (!id && titleSearchError) throw titleSearchError;
    if (!id) throw new Error("MovieBox could not find an exact title match.");
    const sourceURL = new URL(movieBoxBase + "/api/sources/" + encodeURIComponent(id));
    if (item.type === "series") {
      sourceURL.searchParams.set("season", String(season));
      sourceURL.searchParams.set("episode", String(episode));
    }
    const result = await movieBoxJSON(sourceURL.href);
    const entries = collectObjects(result, ["downloads", "downloadSources", "download_sources", "sources"]);
    return entries.map(entry => {
      const rawURL = entry.url || entry.downloadUrl || entry.download_url || "";
      const suppliedProxy = entry.proxyUrl || entry.proxy_url || "";
      const candidate = suppliedProxy || rawURL;
      if (!candidate) return null;
      let url;
      if (/^\/api\/download(?:[/?#]|$)/i.test(candidate)) url = new URL(candidate, movieBoxBase).href;
      else if (/^https?:\/\//i.test(candidate) && /\/api\/download(?:[/?#]|$)/i.test(candidate))
        url = candidate;
      else if (/^https?:\/\//i.test(suppliedProxy)) url = suppliedProxy;
      else if (/^https?:\/\//i.test(rawURL))
        url = movieBoxBase + "/api/download?url=" + encodeURIComponent(rawURL);
      else url = new URL(candidate, movieBoxBase).href;
      const parsedURL = new URL(url, movieBoxBase);
      if (parsedURL.protocol !== "https:") throw new Error("MovieBox returned an insecure download URL.");
      const quality = Number(entry.resolution || entry.quality || entry.quality_value) || 0;
      return { url: parsedURL.href, label: quality ? quality + "p" : "Original", quality };
    }).filter(Boolean).sort((a, b) => b.quality - a.quality);
  }

  async function movieBoxJSON(url) {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    let data;
    try { data = await response.json(); }
    catch { throw new Error("MovieBox returned invalid JSON."); }
    if (!response.ok) throw new Error(data.message || data.error || "MovieBox returned " + response.status + ".");
    if (data.status === "error" || data.success === false)
      throw new Error(data.message || data.error || "MovieBox could not find this title.");
    return data;
  }

  function collectObjects(data, keys, seen = new Set()) {
    if (!data || typeof data !== "object" || seen.has(data)) return [];
    seen.add(data);
    if (Array.isArray(data)) return data.flatMap(value => collectObjects(value, keys, seen));
    const result = [];
    for (const key of keys) {
      if (Array.isArray(data[key])) result.push(...data[key]);
      else if (data[key] && typeof data[key] === "object") result.push(data[key]);
    }
    if (result.length) return result;
    for (const value of Object.values(data)) {
      if (value && typeof value === "object") result.push(...collectObjects(value, keys, seen));
    }
    return result;
  }

  function normalizeTitle(value) {
    return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  async function startSelectedDownload() {
    const item = selectedItem;
    const selected = Number(details.querySelector("#native-quality-select")?.value) || 0;
    if (!item || !downloadOptions[selected]) return;
    const numbers = episodeNumbers(item);
    await downloadSource(item, downloadOptions[selected], numbers.season, numbers.episode);
  }

  async function downloadSource(item, source, season, episode) {
    if (activeDownload) {
      showToast("A download is already in progress.");
      return;
    }
    const fileName = safeFileName(item, season, episode);
    activeDownload = { title: item.title, fileName, progress: 0 };
    renderDownloadsIfActive();
    const status = details.querySelector(".native-details-status");
    if (status) status.textContent = "Starting download…";
    let listener;
    try {
      listener = await Filesystem.addListener("progress", event => {
        const total = Number(event.contentLength) || 0;
        if (total > 0 && activeDownload) {
          activeDownload.progress = Math.min(100, Math.floor((Number(event.bytes) || 0) / total * 100));
          const label = details.querySelector(".native-details-status");
          if (label) label.textContent = "Downloading… " + activeDownload.progress + "%";
          renderDownloadsIfActive();
        }
      });
      const result = await Filesystem.downloadFile({
        url: source.url, path: fileName, directory: Directory.Data, progress: true
      });
      const fileUri = result.path || (await Filesystem.getUri({
        path: fileName, directory: Directory.Data
      })).uri;
      downloads = [...downloads.filter(entry => entry.fileName !== fileName), {
        id: String(item.id),
        title: item.title,
        poster: core.image(item),
        item: { ...item },
        localPath: fileUri,
        fileName,
        season,
        episode,
        downloadedAt: Date.now()
      }];
      await persistState();
      showToast(item.title + " is ready to watch offline.");
      if (details.querySelector(".native-details-status")) details.querySelector(".native-details-status").textContent =
        "Download complete.";
    } catch (error) {
      console.error("[Framehouse] Movie download failed:", error.message);
      showToast("Download failed. Check your connection and try again.");
      const label = details.querySelector(".native-details-status");
      if (label) label.textContent = "Download failed. Please try again.";
    } finally {
      activeDownload = null;
      if (listener) {
        try { await listener.remove(); }
        catch (error) { console.warn("[Framehouse] Download progress listener could not be removed:", error.message); }
      }
      renderDownloadsIfActive();
    }
  }

  function renderDownloadsIfActive() {
    if (activeTab === "downloads") renderDownloads();
  }

  function safeFileName(item, season, episode) {
    const title = String(item.title || "movie").toLowerCase().normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 44) || "movie";
    const id = String(item.id || "title").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "title";
    const part = item.type === "series" ? "-s" + season + "e" + episode : "";
    return title + "-" + id + part + ".mp4";
  }

  async function deleteDownload(fileName) {
    const entry = downloads.find(item => item.fileName === fileName);
    if (!entry) return;
    try {
      await Filesystem.deleteFile({ path: entry.fileName, directory: Directory.Data });
      downloads = downloads.filter(item => item.fileName !== fileName);
      await persistState();
      renderDownloads();
      showToast(entry.title + " was removed from Downloads.");
    } catch (error) {
      console.error("[Framehouse] Offline video could not be deleted:", error.message);
      showToast("This download could not be deleted.");
    }
  }

  function playOffline(fileName) {
    const entry = downloads.find(item => item.fileName === fileName);
    if (!entry) return;
    const dialog = document.createElement("dialog");
    dialog.className = "watch-dialog native-offline-player";
    dialog.setAttribute("aria-label", "Offline video player");
    dialog.innerHTML = '<section class="watch-player-shell"><button class="player-modal-close" type="button" aria-label="Close player">←</button>' +
      '<video class="player" controls autoplay playsinline></video></section>';
    const video = dialog.querySelector("video");
    video.src = Capacitor.convertFileSrc(entry.localPath);
    if (entry.item && typeof window.trackPlayback === "function") window.trackPlayback(video, entry.item, entry.season, entry.episode);
    document.body.append(dialog);
    dialog.querySelector(".player-modal-close").onclick = () => dialog.close();
    dialog.addEventListener("close", () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
      dialog.remove();
    });
    video.addEventListener("error", () => showToast("This offline video could not be opened."));
    dialog.showModal();
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character =>
      ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
  }
}
