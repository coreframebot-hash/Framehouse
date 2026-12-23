const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

test("comments and replies persist in an isolated store", { timeout: 20000 }, async t=>{
  const file=path.join(os.tmpdir(),"framehouse-test-"+randomUUID()+".json");
  const child=spawn(process.execPath,[path.join(__dirname,"..","server.js")],{
    env:{...process.env,PORT:"0",HOST:"127.0.0.1",COMMENTS_FILE:file},
    stdio:["ignore","pipe","pipe"]
  });
  t.after(async()=>{
    if (child.exitCode===null) {const exited=once(child,"exit");child.kill();await exited;}
    await fs.unlink(file).catch(()=>{});
  });
  const port=await new Promise((resolve,reject)=>{
    child.stdout.on("data",chunk=>{
      const match=String(chunk).match(/127\.0\.0\.1:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.once("error",reject);
    child.once("exit",code=>reject(new Error("Server exited: "+code)));
  });
  const endpoint="http://127.0.0.1:"+port+"/api/comments?titleId=123";
  const post=body=>fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  assert.deepEqual((await (await fetch(endpoint)).json()).comments,[]);
  const first=await post({name:"Viewer",body:"A discussion question"});
  assert.equal(first.status,201);
  const root=(await first.json()).comment;
  assert.equal((await post({name:"Another viewer",body:"A reply",parentId:root.id})).status,201);
  assert.equal((await post({name:"Viewer",body:"Invalid reply",parentId:"missing"})).status,400);
  const comments=(await (await fetch(endpoint)).json()).comments;
  assert.equal(comments.length,2);
  assert.equal(comments[0].parentId,root.id);
  assert.equal(JSON.parse(await fs.readFile(file,"utf8")).length,2);
});
