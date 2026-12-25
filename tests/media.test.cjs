const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");

test("media relay restricts targets and referers before fetching", { timeout: 20000 }, async t=>{
  const child=spawn(process.execPath,[path.join(__dirname,"..","server.js")],{
    env:{...process.env,PORT:"0",HOST:"127.0.0.1",PAKIDEV_API_KEY:""},
    stdio:["ignore","pipe","pipe"]
  });
  t.after(async()=>{
    if (child.exitCode===null) {const exited=once(child,"exit");child.kill();await exited;}
  });
  const port=await new Promise((resolve,reject)=>{
    child.stdout.on("data",chunk=>{
      const match=String(chunk).match(/127\.0\.0\.1:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.once("error",reject);
    child.once("exit",code=>reject(new Error("Server exited: "+code)));
  });
  const base="http://127.0.0.1:"+port;
  const url=(media,referer)=>base+"/api/media?"+new URLSearchParams({url:media,referer});
  const untrusted=await fetch(url("https://example.com/video.mp4","https://123moviesfree.club/"));
  assert.equal(untrusted.status,400);
  const invalidReferer=await fetch(url("https://bcdnxw.hakunaymatata.com/video.mp4","https://example.com/"));
  assert.equal(invalidReferer.status,400);
  const unsupported=await fetch(base+"/api/coreframe/unlisted");
  assert.equal(unsupported.status,404);
  const invalidNativeStream=await fetch(base+"/api/native-stream?subject_id=not-a-number&season=0&episode=0");
  assert.equal(invalidNativeStream.status,400);
  const unconfiguredNativeStream=await fetch(base+"/api/native-stream?subject_id=4949326225560011416&season=0&episode=0",{
    headers:{Origin:"https://localhost"}
  });
  assert.equal(unconfiguredNativeStream.status,503);
  assert.equal(unconfiguredNativeStream.headers.get("access-control-allow-origin"),"https://localhost");
  assert.match((await unconfiguredNativeStream.json()).error,/not configured/i);
  const health=await fetch(base+"/health");
  assert.equal(health.status,200);
  const manifest=await fetch(base+"/manifest.webmanifest");
  assert.equal(manifest.status,200);
  assert.equal(manifest.headers.get("content-type"),"application/manifest+json; charset=utf-8");
  const webManifest=await manifest.json();
  assert.equal(webManifest.display,"standalone");
  assert.equal(webManifest.icons[0].src,"/app-icon.svg");
  const worker=await fetch(base+"/sw.js");
  assert.equal(worker.status,200);
  assert.match(await worker.text(),/pathname\.startsWith\("\/api\/"\)/);
  const nativePreflight=await fetch(base+"/api/watch-party",{
    method:"OPTIONS",
    headers:{Origin:"https://localhost","Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type"}
  });
  assert.equal(nativePreflight.status,204);
  assert.equal(nativePreflight.headers.get("access-control-allow-origin"),"https://localhost");
  const nativeComments=await fetch(base+"/api/comments?titleId=123",{
    headers:{Origin:"https://localhost"}
  });
  assert.equal(nativeComments.status,200);
  assert.equal(nativeComments.headers.get("access-control-allow-origin"),"https://localhost");
  const untrustedPreflight=await fetch(base+"/api/watch-party",{
    method:"OPTIONS",
    headers:{Origin:"https://untrusted.example","Access-Control-Request-Method":"POST"}
  });
  assert.equal(untrustedPreflight.status,403);
});
