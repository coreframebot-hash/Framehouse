const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

test("profile accounts register, authenticate, sync, and revoke sessions", { timeout: 30000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "framehouse-accounts-"));
  const apkFile = path.join(directory, "framehouse.apk");
  fs.writeFileSync(apkFile, Buffer.from("apk-fixture"));
  const child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1", ACCOUNTS_FILE: path.join(directory, "accounts.json"), FRAMEHOUSE_APK_FILE: apkFile },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const port = await new Promise((resolve, reject) => {
    child.stdout.on("data", chunk => {
      const match = String(chunk).match(/127\.0\.0\.1:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.once("error", reject);
    child.once("exit", code => reject(new Error("Server exited: " + code)));
  });
  const base = "http://127.0.0.1:" + port;
  const request = (route, options = {}) => fetch(base + route, {
    ...options,
    headers: { Origin: "https://localhost", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
  });
  const credentials = { email: "Viewer@Example.com", password: "framehouse-test-password", displayName: "Viewer" };
  const apk = await request("/downloads/framehouse.apk");
  assert.equal(apk.status, 200);
  assert.equal(apk.headers.get("content-type"), "application/vnd.android.package-archive");
  assert.equal(await apk.text(), "apk-fixture");

  const anonymous = await request("/api/auth/me");
  assert.equal(anonymous.status, 401);
  const registration = await request("/api/auth/register", { method: "POST", body: JSON.stringify(credentials) });
  assert.equal(registration.status, 201);
  assert.equal(registration.headers.get("access-control-allow-origin"), "https://localhost");
  const created = await registration.json();
  assert.equal(created.user.email, "viewer@example.com");
  assert.equal(typeof created.token, "string");
  assert.deepEqual(created.data, { saved: [], history: [] });

  const duplicate = await request("/api/auth/register", { method: "POST", body: JSON.stringify(credentials) });
  assert.equal(duplicate.status, 409);
  const invalidPassword = await request("/api/auth/login", {
    method: "POST", body: JSON.stringify({ email: credentials.email, password: "incorrect-password" })
  });
  assert.equal(invalidPassword.status, 401);

  const payload = { saved: [{ id: "movie-1", title: "Movie One", description: "synopsis", unexpected: "discarded" }],
    history: [{ item: { id: "movie-1", title: "Movie One" }, season: 0, episode: 0, time: 45, duration: 100, updated: Date.now() }] };
  const synced = await request("/api/auth/data", {
    method: "PUT", headers: { Authorization: "Bearer " + created.token }, body: JSON.stringify(payload)
  });
  assert.equal(synced.status, 200);
  const savedData = await synced.json();
  assert.equal(savedData.data.saved[0].unexpected, undefined);
  assert.equal(savedData.data.history[0].time, 45);

  const profile = await request("/api/auth/me", { headers: { Authorization: "Bearer " + created.token } });
  assert.equal(profile.status, 200);
  assert.equal((await profile.json()).data.saved[0].title, "Movie One");

  const stored = JSON.parse(fs.readFileSync(path.join(directory, "accounts.json"), "utf8"));
  assert.equal(stored[0].password, undefined);
  assert.notEqual(stored[0].passwordHash, credentials.password);
  assert.equal(stored[0].sessions[0].tokenHash.length, 64);

  const logout = await request("/api/auth/logout", {
    method: "POST", headers: { Authorization: "Bearer " + created.token }, body: "{}"
  });
  assert.equal(logout.status, 200);
  const revoked = await request("/api/auth/me", { headers: { Authorization: "Bearer " + created.token } });
  assert.equal(revoked.status, 401);
  const preflight = await request("/api/auth/data", {
    method: "OPTIONS", headers: { "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "authorization,content-type" }
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("access-control-allow-headers"), /Authorization/i);
});
