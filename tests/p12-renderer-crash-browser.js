"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {runBrowserTest,waitForAsyncCondition}=require("./browser-test-harness.js");
const {committedAudioDigest}=require("./class-audio-test-digest.js");
// An intentional renderer crash can spend minutes writing a Linux core dump
// before CDP observes its death. Filter memory only in this test process and
// its future browser children; no host-wide setting or crash event is faked.
// https://github.com/microsoft/playwright/issues/44094
let previousCoreDumpFilter;
if(process.platform==="linux"&&fs.existsSync("/proc/self/coredump_filter")){
 previousCoreDumpFilter=fs.readFileSync("/proc/self/coredump_filter","utf8").trim();
 fs.writeFileSync("/proc/self/coredump_filter","0");
 assert.equal(parseInt(fs.readFileSync("/proc/self/coredump_filter","utf8"),16),0);
}
runBrowserTest("p12-renderer-crash",async test=>{
 const {context,baseURL}=test;let page=test.page;
 test.report.coreDumpFilter=previousCoreDumpFilter===undefined?{applied:false,reason:"kernel control unavailable"}:{
  previous:previousCoreDumpFilter,applied:"0",scope:"test process and inherited browser children"};
 assert.equal(test.engineName,"chromium","Renderer crash control requires Chromium CDP");
 const open=async()=>{
  await page.goto(baseURL,{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>ROBOTITO_MEMORY.active);
  await page.evaluate(()=>document.getElementById("languageGate").style.display="none");
  await page.locator('[data-tab="memory"]').click();await page.locator(".memory-scope details > summary").click();
 };
 await open();await page.locator("#visitorMemoryConsent").check();await page.locator("#createVisitorMemory").click();
 await page.waitForFunction(()=>ROBOTITO_MEMORY.owner().startsWith("visitor:"));
 const token=await page.locator("#visitorMemoryKey").inputValue(),owner=await page.evaluate(()=>ROBOTITO_MEMORY.owner());
 await page.locator('[data-tab="class"]').click();
 await page.evaluate(async()=>{
  await ROBOTITO_MEMORY.ready();window.crashContext=new AudioContext();await crashContext.resume();
  const oscillator=crashContext.createOscillator(),destination=crashContext.createMediaStreamDestination();
  oscillator.connect(destination);oscillator.start();state.stream=destination.stream;
  state.started=true;state.captureEpoch=1;state.captureRevision=1;state.captureSuspended=false;
 });
 assert.equal((await page.evaluate(()=>ROBOTITO_CLASS_AUDIO.start("Crash","Generated audio","renderer-crash"))).ok,true);
 await waitForAsyncCondition(page,async()=>(await ROBOTITO_CLASS_AUDIO.listPending())[0]?.chunkCount>=2);
 test.report.before=await page.evaluate(async()=>{
  const draft=(await ROBOTITO_CLASS_AUDIO.listPending())[0];
  return {id:draft.id,committedBytes:draft.committedBytes,chunkCount:draft.chunkCount,leaseUntil:draft.leaseUntil,
   recording:ROBOTITO_CLASS_AUDIO.isRecording()};
 });assert.equal(test.report.before.recording,true);
 test.report.before.digest=await page.evaluate(committedAudioDigest,test.report.before.id);
 assert.ok(test.report.before.digest.bytes>=test.report.before.committedBytes);
 test.phase("crash-native-renderer-without-pagehide");
 const cdp=await context.newCDPSession(page),crashed=page.waitForEvent("crash",{timeout:15000});
 const command=cdp.send("Page.crash").catch(error=>String(error.message));
 await crashed;test.report.rendererCrashObserved=true;await page.close();await command;
 page=await context.newPage();test.page=page;await open();
 await page.locator("#visitorMemoryKey").fill(token);await page.locator("#resumeVisitorMemory").click();
 await page.waitForFunction(value=>ROBOTITO_MEMORY.owner()===value,owner);await page.evaluate(()=>ROBOTITO_MEMORY.ready());
 test.report.after=await page.evaluate(async()=>{
  const drafts=await ROBOTITO_CLASS_AUDIO.listPending();
  return {drafts:drafts.map(row=>({id:row.id,committedBytes:row.committedBytes,chunkCount:row.chunkCount,leaseUntil:row.leaseUntil})),
   completeRecordings:(await ROBOTITO_CLASS_AUDIO.listRecordings()).filter(row=>row.complete===true).length};
 });
 assert.equal(test.report.after.completeRecordings,0);assert.equal(test.report.after.drafts.length,1);
 const draft=test.report.after.drafts[0];assert.equal(draft.id,test.report.before.id);
 assert.ok(draft.committedBytes>=test.report.before.committedBytes,"All acknowledged bytes survive a renderer crash");
 assert.ok(draft.chunkCount>=test.report.before.chunkCount);
 // The existing real-time writer lease must expire before another page claims it.
 await page.waitForTimeout(Math.max(0,draft.leaseUntil-Date.now()+100));
 test.report.recovered=await page.evaluate(async({id,prefixBytes})=>{
  const row=await ROBOTITO_CLASS_AUDIO.recoverRecording(id);await ROBOTITO_CLASS_AUDIO.render();
  const prefixSha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await row.blob.slice(0,prefixBytes).arrayBuffer()))).map(x=>x.toString(16).padStart(2,"0")).join("");
  return {complete:row.complete,bytes:row.size,blobBytes:row.blob.size,pending:(await ROBOTITO_CLASS_AUDIO.listPending()).length,prefixSha256};
 },{id:draft.id,prefixBytes:test.report.before.digest.bytes});
 assert.deepEqual(test.report.recovered,{complete:false,bytes:draft.committedBytes,blobBytes:draft.committedBytes,pending:0,prefixSha256:test.report.before.digest.sha256});
 await page.locator('[data-tab="class"]').click();await context.setOffline(true);
 test.report.replayed=await page.evaluate(async()=>{
  const player=document.querySelector("#classRecordingsList audio");await player.play();const result=!player.paused;player.pause();return result;
 });assert.equal(test.report.replayed,true);await context.setOffline(false);
 test.report.scope="Native Chromium renderer crash via CDP; generated audio; no graceful pagehide, no physical power-loss claim";
 console.log(JSON.stringify({passed:true,before:test.report.before,after:test.report.after,recovered:test.report.recovered}));
}).catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
 if(previousCoreDumpFilter!==undefined)fs.writeFileSync("/proc/self/coredump_filter","0x"+previousCoreDumpFilter);
});
