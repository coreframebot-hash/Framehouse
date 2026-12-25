const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes, randomUUID, scrypt: scryptCallback, timingSafeEqual, createHash } = require("node:crypto");
const { promisify } = require("node:util");
const { Readable, pipeline } = require("node:stream");

const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/experience.css": ["experience.css", "text/css; charset=utf-8"],
  "/experience.js": ["experience.js", "text/javascript; charset=utf-8"],
  "/polish.css": ["polish.css", "text/css; charset=utf-8"],
  "/polish.js": ["polish.js", "text/javascript; charset=utf-8"],
  "/discovery.css": ["discovery.css", "text/css; charset=utf-8"],
  "/discovery.js": ["discovery.js", "text/javascript; charset=utf-8"],
  "/movie-library.css": ["movie-library.css", "text/css; charset=utf-8"],
  "/glass-controls.css": ["glass-controls.css", "text/css; charset=utf-8"],
  "/movie-library.js": ["movie-library.js", "text/javascript; charset=utf-8"],
  "/glass-controls.js": ["glass-controls.js", "text/javascript; charset=utf-8"],
  "/swirl.js": ["swirl.js", "text/javascript; charset=utf-8"],
  "/velvet.svg": ["velvet.svg", "image/svg+xml"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/apk-prompt.js": ["apk-prompt.js", "text/javascript; charset=utf-8"],
  "/apk-prompt.css": ["apk-prompt.css", "text/css; charset=utf-8"],
  "/native-loader.js": ["native-loader.js", "text/javascript; charset=utf-8"],
  "/native-intro.js": ["native-intro.js", "text/javascript; charset=utf-8"],
  "/native-cinema.js": ["dist/native-cinema.js", "text/javascript; charset=utf-8"],
  "/native-app.css": ["native-app.css", "text/css; charset=utf-8"],
  "/assets/framehouse-mobile.svg": ["assets/framehouse-mobile.svg", "image/svg+xml"],
  "/pwa.js": ["pwa.js", "text/javascript; charset=utf-8"],
  "/runtime-config.js": ["runtime-config.js", "text/javascript; charset=utf-8"],
  "/sw.js": ["sw.js", "text/javascript; charset=utf-8"],
  "/manifest.webmanifest": ["manifest.webmanifest", "application/manifest+json; charset=utf-8"],
  "/app-icon.svg": ["app-icon.svg", "image/svg+xml"],
  "/movie-index.json": ["movie-index.json", "application/json; charset=utf-8"],
  "/desert.svg": ["desert.svg", "image/svg+xml"]
};
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || (process.env.RENDER === "true" ? "0.0.0.0" : "127.0.0.1");
const commentsFile = process.env.COMMENTS_FILE || path.join(__dirname, "data", "comments.json");
const accountsFile = process.env.ACCOUNTS_FILE || path.join(__dirname, "data", "accounts.json");
const apkFile = process.env.FRAMEHOUSE_APK_FILE || path.join(__dirname, "dist", "downloads", "framehouse.apk");
const coreApiBase = "https://coreframemovies.up.railway.app";
const pakidevStreamURL = "https://api.pakidev.com/v1/moviebox/stream";
const mediaHosts = [".hakunaymatata.com", ".aoneroom.com"];
const refererHosts = new Set(["123moviesfree.club", "api3.aoneroom.com"]);
const capacitorOrigins = new Set(["https://localhost", "http://localhost", "capacitor://localhost"]);
let writes = Promise.resolve();
const watchParties = new Map();
function setNativeCors(request, response) {
  const origin = request.headers.origin;
  if (!capacitorOrigins.has(origin)) return false;
  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Vary", "Origin");
  response.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type, Cache-Control, Pragma, Range, If-Range");
  response.setHeader("Access-Control-Expose-Headers", "Accept-Ranges, Content-Length, Content-Range, Content-Type, Retry-After");
  return true;
}
function mediaTarget(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      mediaHosts.some(host => url.hostname.endsWith(host)) ? url : null;
  } catch { return null; }
}
function allowedReferer(value, target) {
  const fallback = target.hostname.endsWith(".aoneroom.com")
    ? "https://api3.aoneroom.com/" : "https://123moviesfree.club/";
  try {
    const url = new URL(value || fallback);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      refererHosts.has(url.hostname) ? url : null;
  } catch { return null; }
}
async function mediaRoute(request, response, url) {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Method not supported.");
    return;
  }
  const target = mediaTarget(url.searchParams.get("url"));
  const referer = target && allowedReferer(url.searchParams.get("referer"), target);
  const userAgent = url.searchParams.get("ua") || "Mozilla/5.0";
  if (!target || !referer || userAgent.length > 256 || /[\r\n]/.test(userAgent)) {
    response.writeHead(400, { "Cache-Control": "no-store" });
    response.end("Invalid media request.");
    return;
  }
  const controller = new AbortController();
  let timeout = setTimeout(() => controller.abort(new Error("Media request timed out.")), 60000);
  response.on("close", () => {
    if (!response.writableEnded) controller.abort();
  });
  try {
    const headers = { "accept-encoding": "identity", referer: referer.href,
      origin: referer.origin, "user-agent": userAgent };
    for (const name of ["range", "if-range"]) {
      if (request.headers[name]) headers[name] = request.headers[name];
    }
    let current = target;
    let upstream;
    for (let redirects = 0; redirects <= 5; redirects++) {
      upstream = await fetch(current, { method: request.method, headers, redirect: "manual", signal: controller.signal });
      if (![301, 302, 303, 307, 308].includes(upstream.status) || !upstream.headers.get("location")) break;
      const next = mediaTarget(new URL(upstream.headers.get("location"), current).href);
      await upstream.body?.cancel();
      if (!next || redirects === 5) throw new Error("Media redirect is outside the allowed hosts.");
      current = next;
    }
    clearTimeout(timeout);
    timeout = null;
    const forwarded = {};
    for (const name of ["accept-ranges", "content-length", "content-range", "content-type", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) forwarded[name] = value;
    }
    response.writeHead(upstream.status, { ...forwarded, "Cache-Control": "no-store" });
    if (request.method === "HEAD" || !upstream.body) {
      await upstream.body?.cancel();
      response.end();
      return;
    }
    await new Promise(resolve => pipeline(Readable.fromWeb(upstream.body), response, error => {
      if (error && !response.destroyed) response.destroy(error);
      if (error && error.code !== "ERR_STREAM_PREMATURE_CLOSE") console.error("[Framehouse media]", error.message);
      resolve();
    }));
  } catch (error) {
    if (!response.destroyed && !response.headersSent) {
      response.writeHead(502, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end("Media could not be loaded.");
    }
    console.error("[Framehouse media]", error.message);
  } finally { if (timeout) clearTimeout(timeout); }
}
async function coreApiRoute(request, response, url) {
  const endpoint = url.pathname.slice("/api/coreframe".length);
  if (request.method !== "GET" ||
      !/^\/(?:home|search|search\/suggest|detail\/[\w-]+|episodes\/[\w-]+|movies|tv-series|api\/stream\/[\w-]+(?:\/captions)?)$/.test(endpoint)) {
    response.writeHead(request.method === "GET" ? 404 : 405, { Allow: "GET" });
    response.end("API route not supported.");
    return;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("Movie API request timed out.")),
    endpoint.startsWith("/api/stream/") ? 65000 : 30000);
  response.on("close", () => {
    if (!response.writableEnded) controller.abort();
  });
  try {
    const upstream = await fetch(coreApiBase + endpoint + url.search, {
      headers: {
        Accept: request.headers.accept || "application/json",
        ...(request.headers["cache-control"] ? { "Cache-Control": request.headers["cache-control"] } : {}),
        ...(request.headers.pragma ? { Pragma: request.headers.pragma } : {})
      },
      signal: controller.signal
    });
    response.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(upstream.headers.get("retry-after") ? { "Retry-After": upstream.headers.get("retry-after") } : {})
    });
    if (!upstream.body) { response.end(); return; }
    await new Promise(resolve => pipeline(Readable.fromWeb(upstream.body), response, error => {
      if (error && !response.destroyed) response.destroy(error);
      if (error && error.code !== "ERR_STREAM_PREMATURE_CLOSE") console.error("[Framehouse API]", error.message);
      resolve();
    }));
  } catch (error) {
    if (!response.destroyed && !response.headersSent) {
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ error: "The movie service could not be reached." }));
    }
    console.error("[Framehouse API]", error.message);
  } finally { clearTimeout(timeout); }
}
async function nativeStreamRoute(request, response, url) {
  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET" });
    response.end("Method not supported.");
    return;
  }
  const subjectId = url.searchParams.get("subject_id") || "";
  const season = url.searchParams.get("season") || "0";
  const episode = url.searchParams.get("episode") || "0";
  if (!/^\d{1,32}$/.test(subjectId) || !/^\d{1,4}$/.test(season) || !/^\d{1,5}$/.test(episode)) {
    response.writeHead(400, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ error: "Invalid streaming title or episode." }));
    return;
  }
  const apiKey = process.env.PAKIDEV_API_KEY;
  if (!apiKey) {
    response.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ error: "Native streaming is not configured on this server." }));
    return;
  }
  const upstreamURL = new URL(pakidevStreamURL);
  upstreamURL.searchParams.set("subject_id", subjectId);
  upstreamURL.searchParams.set("action", "stream");
  upstreamURL.searchParams.set("season", season);
  upstreamURL.searchParams.set("episode", episode);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("Streaming request timed out.")), 65000);
  response.on("close", () => {
    if (!response.writableEnded) controller.abort();
  });
  try {
    const upstream = await fetch(upstreamURL, {
      headers: { Accept: "application/json", "x-api-key": apiKey },
      signal: controller.signal
    });
    const body = await upstream.text();
    let data;
    try { data = body ? JSON.parse(body) : {}; }
    catch {
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ error: "The streaming service returned an invalid response." }));
      return;
    }
    response.writeHead(upstream.status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
    response.end(JSON.stringify(data));
  } catch (error) {
    if (!response.destroyed && !response.headersSent) {
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ error: "The streaming service could not be reached." }));
    }
    console.error("[Framehouse native streaming]", error.message);
  } finally { clearTimeout(timeout); }
}
async function readComments() {
  try { return JSON.parse(await fs.promises.readFile(commentsFile, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
}
function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}
async function readBody(request, maxBytes = 8192) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > maxBytes) throw new Error("Request is too large.");
  }
  return JSON.parse(body);
}
const scrypt = promisify(scryptCallback);
let accountWrites = Promise.resolve();
function readAccounts() {
  return fs.promises.readFile(accountsFile, "utf8").then(contents => JSON.parse(contents))
    .catch(error => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
}
function updateAccounts(update) {
  const operation = accountWrites.then(async () => {
    const accounts = await readAccounts();
    const result = await update(accounts);
    await fs.promises.mkdir(path.dirname(accountsFile), { recursive: true });
    const temporary = accountsFile + "." + randomUUID() + ".tmp";
    await fs.promises.writeFile(temporary, JSON.stringify(accounts, null, 2), { mode: 0o600 });
    await fs.promises.rename(temporary, accountsFile);
    return result;
  });
  accountWrites = operation.catch(() => {});
  return operation;
}
function publicAccount(account) {
  return { id: account.id, email: account.email, displayName: account.displayName, createdAt: account.createdAt };
}
function bearerToken(request) {
  const match = String(request.headers.authorization || "").match(/^Bearer ([A-Za-z0-9_-]{40,100})$/);
  return match ? match[1] : "";
}
async function authenticatedAccount(request) {
  const token = bearerToken(request);
  if (!token) return null;
  await accountWrites;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  const accounts = await readAccounts();
  const account = accounts.find(user => user.sessions?.some(session =>
    session.tokenHash === tokenHash && session.expiresAt > now));
  return account ? { account, tokenHash } : null;
}
function cleanAccountData(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid profile data.");
  if ((Array.isArray(input.saved) && input.saved.length > 200) ||
      (Array.isArray(input.history) && input.history.length > 40)) throw new Error("Profile data exceeds its limits.");
  const cleanItem = value => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const text = (key, limit) => typeof value[key] === "string" ? value[key].trim().slice(0, limit) : "";
    const id = text("id", 128), title = text("title", 200);
    if (!id || !title) return null;
    return {
      id, title, year: text("year", 8), rating: text("rating", 16), genre: text("genre", 240),
      description: text("description", 1200), poster: text("poster", 2048), backdrop: text("backdrop", 2048),
      type: value.type === "series" ? "series" : "movie", slug: text("slug", 256)
    };
  };
  const saved = Array.isArray(input.saved) ? input.saved.map(cleanItem).filter(Boolean) : [];
  const history = Array.isArray(input.history) ? input.history.flatMap(entry => {
    const item = cleanItem(entry?.item);
    const time = Number(entry?.time), duration = Number(entry?.duration);
    if (!item || !Number.isFinite(time) || !Number.isFinite(duration) || time < 0 || duration <= 0 || time >= duration) return [];
    const boundedDuration = Math.min(duration, 86400);
    return [{ item, season: Math.max(0, Math.min(1000, Number(entry.season) || 0)),
      episode: Math.max(0, Math.min(10000, Number(entry.episode) || 0)),
      time: Math.min(time, Math.max(0, boundedDuration - 0.001)),
      duration: boundedDuration, updated: Math.max(0, Math.min(Date.now(), Number(entry.updated) || Date.now())) }];
  }) : [];
  return { saved, history };
}
const loginFailures = new Map();
function canAttemptLogin(key) {
  const attempts = loginFailures.get(key) || { count: 0, until: 0 };
  return attempts.until <= Date.now();
}
function recordLoginFailure(key) {
  const attempts = loginFailures.get(key) || { count: 0, until: 0 };
  attempts.count++;
  if (attempts.count >= 8) { attempts.count = 0; attempts.until = Date.now() + 15 * 60 * 1000; }
  loginFailures.set(key, attempts);
  if (loginFailures.size > 10000) loginFailures.delete(loginFailures.keys().next().value);
}
function resetLoginFailures(key) { loginFailures.delete(key); }
async function authRoute(request, response) {
  if (request.method === "POST" && (request.url === "/api/auth/register" || request.url === "/api/auth/login")) {
    let input;
    try { input = await readBody(request); } catch { return json(response, 400, { error: "Invalid account request." }); }
    if (!input || typeof input !== "object" || Array.isArray(input))
      return json(response, 400, { error: "Invalid account request." });
    const email = String(input.email || "").trim().toLowerCase();
    const password = String(input.password || "");
    const displayName = String(input.displayName || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return json(response, 400, { error: "Enter a valid email address." });
    if (Array.from(password).length < 12 || Buffer.byteLength(password) > 128)
      return json(response, 400, { error: "Use a password with at least 12 characters and no more than 128 bytes." });
    const key = String(request.socket.remoteAddress || "") + ":" + email;
    if (!canAttemptLogin(key)) return json(response, 429, { error: "Too many sign-in attempts. Try again in 15 minutes." });
    const isRegistration = request.url === "/api/auth/register";
    if (isRegistration && (!displayName || displayName.length > 40))
      return json(response, 400, { error: "Enter a display name of up to 40 characters." });
    if (!isRegistration) {
      await accountWrites;
      const accounts = await readAccounts();
      const account = accounts.find(user => user.email === email);
      const salt = account ? Buffer.from(account.salt, "hex") : Buffer.alloc(16);
      const hash = await scrypt(password, salt, 64);
      const expected = account ? Buffer.from(account.passwordHash, "hex") : Buffer.alloc(64);
      const valid = account && timingSafeEqual(hash, expected);
      if (!valid) {
        recordLoginFailure(key);
        return json(response, 401, { error: "Email or password is incorrect." });
      }
    }
    const salt = isRegistration ? randomBytes(16) : null;
    const passwordHash = isRegistration ? await scrypt(password, salt, 64) : null;
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    try {
      const account = await updateAccounts(accounts => {
        let user = accounts.find(entry => entry.email === email);
        if (isRegistration) {
          if (user) return null;
          user = { id: randomUUID(), email, displayName, salt: salt.toString("hex"),
            passwordHash: passwordHash.toString("hex"), createdAt: new Date().toISOString(), sessions: [], data: { saved: [], history: [] } };
          accounts.push(user);
        } else if (!user) return null;
        user.sessions = (user.sessions || []).filter(session => session.expiresAt > Date.now());
        user.sessions.push({ tokenHash, expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 });
        return { ...publicAccount(user), data: user.data };
      });
      if (!account) {
        recordLoginFailure(key);
        return json(response, isRegistration ? 409 : 401, {
          error: isRegistration ? "An account with this email already exists." : "Email or password is incorrect."
        });
      }
      resetLoginFailures(key);
      return json(response, isRegistration ? 201 : 200, { token, user: publicAccount(account), data: account.data });
    } catch (error) {
      console.error("[Framehouse accounts]", error.message);
      return json(response, 500, { error: "Your account could not be saved. Please try again." });
    }
  }
  const auth = await authenticatedAccount(request);
  if (!auth) return json(response, 401, { error: "Sign in to access this profile." });
  if (request.method === "GET" && request.url === "/api/auth/me")
    return json(response, 200, { user: publicAccount(auth.account), data: auth.account.data });
  if (request.method === "PUT" && request.url === "/api/auth/data") {
    let data;
    try { data = cleanAccountData(await readBody(request, 262144)); }
    catch (error) { return json(response, 400, { error: error.message === "Invalid profile data." ? error.message : "Invalid profile data." }); }
    try {
      const result = await updateAccounts(accounts => {
        const account = accounts.find(entry => entry.id === auth.account.id);
        if (!account || !account.sessions?.some(session => session.tokenHash === auth.tokenHash && session.expiresAt > Date.now())) return null;
        account.data = data;
        return { user: publicAccount(account), data: account.data };
      });
      return result ? json(response, 200, result) : json(response, 401, { error: "Your session has expired. Sign in again." });
    } catch (error) {
      console.error("[Framehouse accounts]", error.message);
      return json(response, 500, { error: "Your profile could not be synchronized." });
    }
  }
  if (request.method === "POST" && request.url === "/api/auth/logout") {
    const result = await updateAccounts(accounts => {
      const account = accounts.find(entry => entry.id === auth.account.id);
      if (account) account.sessions = (account.sessions || []).filter(session => session.tokenHash !== auth.tokenHash);
      return Boolean(account);
    });
    return json(response, 200, { loggedOut: result });
  }
  return json(response, 404, { error: "Account route not found." });
}
async function commentsRoute(request, response, url) {
  const titleId = url.searchParams.get("titleId") || "";
  if (!/^(\d+|preview-\d+)$/.test(titleId)) return json(response, 400, { error: "Invalid title." });
  if (request.method === "GET") {
    await writes;
    return json(response, 200, { comments: (await readComments()).filter(c => c.titleId === titleId).slice(-200).reverse() });
  }
  if (request.method !== "POST") return json(response, 405, { error: "Method not supported." });
  let input;
  try { input = await readBody(request); } catch { return json(response, 400, { error: "Invalid message." }); }
  const name = String(input.name || "").trim(), body = String(input.body || "").trim();
  const parentId = String(input.parentId || "");
  if (!name || name.length > 32 || !body || body.length > 1000)
    return json(response, 400, { error: "Enter a name and a message of up to 1,000 characters." });
  const operation = writes.then(async () => {
    const comments = await readComments();
    if (parentId && !comments.some(c => c.id === parentId && c.titleId === titleId && !c.parentId))
      throw new Error("The comment you replied to is unavailable.");
    const comment = { id: randomUUID(), titleId, name, body, parentId, createdAt: new Date().toISOString() };
    comments.push(comment);
    await fs.promises.mkdir(path.dirname(commentsFile), { recursive: true });
    const temporary = commentsFile + "." + randomUUID() + ".tmp";
    await fs.promises.writeFile(temporary, JSON.stringify(comments, null, 2));
    await fs.promises.rename(temporary, commentsFile);
    return comment;
  });
  writes = operation.catch(() => {});
  try { return json(response, 201, { comment: await operation }); }
  catch { return json(response, 400, { error: "Your message could not be saved. Please try again." }); }
}
function partyCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(6), value => alphabet[value % alphabet.length]).join("");
}
function expireWatchParties() {
  for (const [code, room] of watchParties) {
    if (Date.now() - room.createdAt > 6 * 60 * 60 * 1000) watchParties.delete(code);
  }
}
function partySnapshot(room) {
  return {
    code: room.code,
    mediaKey: room.mediaKey,
    state: room.state,
    participants: [...room.participants.values()].map(({ name }) => ({ name }))
  };
}
async function watchPartyRoute(request, response, url) {
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length === 2 && request.method === "POST") {
    expireWatchParties();
    let input;
    try { input = await readBody(request); } catch { return json(response, 400, { error: "Invalid watch party request." }); }
    const name = String(input.name || "").trim().slice(0, 32);
    const mediaKey = String(input.mediaKey || "").trim();
    if (!name || !mediaKey || mediaKey.length > 200) return json(response, 400, { error: "Enter your name to start a watch party." });
    let code;
    do { code = partyCode(); } while (watchParties.has(code));
    const participantId = randomUUID();
    const room = {
      code, mediaKey, hostId: participantId, createdAt: Date.now(),
      state: { currentTime: Math.max(0, Number(input.currentTime) || 0), paused: Boolean(input.paused), updatedAt: Date.now() },
      participants: new Map([[participantId, { name }]])
    };
    watchParties.set(code, room);
    return json(response, 201, { ...partySnapshot(room), participantId, host: true });
  }
  if (parts.length < 3 || !/^[A-Z0-9]{6}$/.test(parts[2])) return json(response, 404, { error: "Watch party not found." });
  const code = parts[2];
  const room = watchParties.get(code);
  if (!room || Date.now() - room.createdAt > 6 * 60 * 60 * 1000) {
    watchParties.delete(code);
    return json(response, 404, { error: "This watch party has ended." });
  }
  if (parts.length === 4 && parts[3] === "join" && request.method === "POST") {
    let input;
    try { input = await readBody(request); } catch { return json(response, 400, { error: "Invalid watch party request." }); }
    const name = String(input.name || "").trim().slice(0, 32);
    if (!name) return json(response, 400, { error: "Enter your name to join the watch party." });
    if (String(input.mediaKey || "") !== room.mediaKey) return json(response, 409, { error: "Open the same movie or episode before joining this party." });
    if (room.participants.size >= 10) return json(response, 409, { error: "This watch party is full." });
    const participantId = randomUUID();
    room.participants.set(participantId, { name });
    return json(response, 200, { ...partySnapshot(room), participantId, host: false });
  }
  const participantId = url.searchParams.get("participant") || "";
  if (!room.participants.has(participantId)) return json(response, 403, { error: "Join this watch party to continue." });
  if (parts.length === 3 && request.method === "GET") return json(response, 200, partySnapshot(room));
  if (parts.length === 4 && parts[3] === "sync" && request.method === "POST") {
    if (participantId !== room.hostId) return json(response, 403, { error: "Only the host can control synchronized playback." });
    let input;
    try { input = await readBody(request); } catch { return json(response, 400, { error: "Invalid playback update." }); }
    if (String(input.mediaKey || "") !== room.mediaKey) return json(response, 409, { error: "This party is for a different title or episode." });
    const currentTime = Number(input.currentTime);
    if (!Number.isFinite(currentTime) || currentTime < 0 || currentTime > 86400) return json(response, 400, { error: "Invalid playback position." });
    room.state = { currentTime, paused: Boolean(input.paused), updatedAt: Date.now() };
    return json(response, 200, partySnapshot(room));
  }
  if (parts.length === 4 && parts[3] === "leave" && request.method === "POST") {
    room.participants.delete(participantId);
    if (!room.participants.size) watchParties.delete(code);
    else if (participantId === room.hostId) watchParties.delete(code);
    return json(response, 200, { left: true, ended: !watchParties.has(code) });
  }
  return json(response, 404, { error: "Watch party route not found." });
}
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const route = url.pathname;
  const nativeOrigin = setNativeCors(request, response);
  if (request.method === "OPTIONS" && route.startsWith("/api/")) {
    response.writeHead(nativeOrigin ? 204 : 403);
    response.end();
    return;
  }
  if (route === "/health") {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ status: "ok" }));
    return;
  }
  if (route.startsWith("/api/coreframe/")) {
    coreApiRoute(request, response, url).catch(error => {
      console.error("[Framehouse API]", error.message);
      if (!response.headersSent) {
        response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: "The movie service could not be reached." }));
      }
    });
    return;
  }
  if (route === "/api/native-stream") {
    nativeStreamRoute(request, response, url).catch(error => {
      console.error("[Framehouse native streaming]", error.message);
      if (!response.headersSent) {
        response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: "The streaming service could not be reached." }));
      }
    });
    return;
  }
  if (route.startsWith("/api/auth/")) {
    authRoute(request, response).catch(error => {
      console.error("[Framehouse accounts]", error.message);
      if (!response.headersSent) json(response, 500, { error: "The account service is unavailable." });
    });
    return;
  }
  if (route === "/downloads/framehouse.apk" && request.method === "GET") {
    fs.readFile(apkFile, (error, contents) => {
      if (error) {
        response.writeHead(error.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
        response.end(error.code === "ENOENT" ? "Framehouse APK is not installed on this server." : "Unable to load APK.");
        return;
      }
      response.writeHead(200, { "Content-Type": "application/vnd.android.package-archive",
        "Content-Length": contents.length, "Content-Disposition": "attachment; filename=\"framehouse.apk\"" });
      response.end(contents);
    });
    return;
  }
  if (route === "/api/media") {
    mediaRoute(request, response, url).catch(error => {
      console.error("[Framehouse media]", error.message);
      if (!response.headersSent) {
        response.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Media could not be loaded.");
      }
    });
    return;
  }
  if (route === "/api/comments") {
    commentsRoute(request, response, url).catch(() => json(response, 500, { error: "Discussion is unavailable." }));
    return;
  }
  if (route.startsWith("/api/watch-party")) {
    watchPartyRoute(request, response, url).catch(error => {
      console.error("[Framehouse watch party]", error.message);
      if (!response.headersSent) json(response, 500, { error: "Watch party is unavailable." });
    });
    return;
  }
  const file = files[route];
  if (!file) { response.writeHead(404); response.end("Not found"); return; }
  fs.readFile(path.join(__dirname, file[0]), (error, contents) => {
    if (error) { response.writeHead(500); response.end("Unable to load file"); return; }
    const cacheControl = /^(?:text\/html|text\/css|text\/javascript)/.test(file[1])
      ? "no-cache" : "public, max-age=86400";
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": cacheControl });
    response.end(contents);
  });
});
server.listen(port, host, () => console.log("Framehouse is running at http://" + host + ":" + server.address().port));
