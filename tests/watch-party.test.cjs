const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");

test("watch parties synchronize playback for members and reserve controls for the host", { timeout: 20000 }, async t=>{
  const child=spawn(process.execPath,[path.join(__dirname,"..","server.js")],{
    env:{...process.env,PORT:"0",HOST:"127.0.0.1"},
    stdio:["ignore","pipe","pipe"]
  });
  t.after(async()=>{
    if(child.exitCode===null){const exited=once(child,"exit");child.kill();await exited;}
  });
  const port=await new Promise((resolve,reject)=>{
    child.stdout.on("data",chunk=>{
      const match=String(chunk).match(/127\.0\.0\.1:(\d+)/);
      if(match)resolve(Number(match[1]));
    });
    child.once("error",reject);
    child.once("exit",code=>reject(new Error("Server exited: "+code)));
  });
  const base="http://127.0.0.1:"+port+"/api/watch-party";
  const post=async(url,body)=>{
    const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    return {status:response.status,data:await response.json()};
  };
  const created=await post(base,{name:"Host",mediaKey:"movie-1:0:0",currentTime:10,paused:false});
  assert.equal(created.status,201);
  const {code,participantId:hostId}=created.data;
  const wrongTitle=await post(base+"/"+code+"/join",{name:"Guest",mediaKey:"movie-2:0:0"});
  assert.equal(wrongTitle.status,409);
  const joined=await post(base+"/"+code+"/join",{name:"Guest",mediaKey:"movie-1:0:0"});
  assert.equal(joined.status,200);
  const guestId=joined.data.participantId;
  const guestSync=await post(base+"/"+code+"/sync?participant="+guestId,{
    mediaKey:"movie-1:0:0",currentTime:20,paused:true
  });
  assert.equal(guestSync.status,403);
  const hostSync=await post(base+"/"+code+"/sync?participant="+hostId,{
    mediaKey:"movie-1:0:0",currentTime:25,paused:true
  });
  assert.equal(hostSync.status,200);
  const snapshot=await fetch(base+"/"+code+"?participant="+guestId);
  assert.equal(snapshot.status,200);
  const state=await snapshot.json();
  assert.equal(state.state.currentTime,25);
  assert.equal(state.state.paused,true);
  assert.equal(state.participants.length,2);
});
