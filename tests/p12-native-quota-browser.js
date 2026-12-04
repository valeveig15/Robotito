"use strict";
const assert=require("node:assert/strict");
const {runBrowserTest,waitForAsyncCondition}=require("./browser-test-harness.js");
const {committedAudioDigest}=require("./class-audio-test-digest.js");
runBrowserTest("p12-native-quota",async test=>{
 const {page,context,baseURL}=test;
 assert.equal(test.engineName,"chromium","Native quota override requires Chromium CDP");
 await page.addInitScript(()=>{
  // Observe real transactions and clones; never inject a failure or replace
  // the encoder, journal, storage contents or transaction result.
  window.quotaAborts=[];window.quotaClones=[];
  const transaction=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(...args){
   const tx=transaction.apply(this,args);
   tx.addEventListener("abort",()=>quotaAborts.push({name:tx.error?.name,message:tx.error?.message,at:Date.now()}));
   return tx;
  };
  const clone=MediaStreamTrack.prototype.clone;
  MediaStreamTrack.prototype.clone=function(...args){const track=clone.apply(this,args);quotaClones.push(track);return track;};
 });
 await page.goto(baseURL,{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>ROBOTITO_MEMORY.active);
 const activate=async()=>{
  await page.evaluate(()=>document.getElementById("languageGate").style.display="none");
  await page.locator('[data-tab="memory"]').click();await page.locator(".memory-scope details > summary").click();
 };
 await activate();await page.locator("#visitorMemoryConsent").check();await page.locator("#createVisitorMemory").click();
 await page.waitForFunction(()=>ROBOTITO_MEMORY.owner().startsWith("visitor:"));
 const token=await page.locator("#visitorMemoryKey").inputValue(),owner=await page.evaluate(()=>ROBOTITO_MEMORY.owner());
 await page.locator('[data-tab="class"]').click();
 await page.evaluate(async()=>{
  await ROBOTITO_MEMORY.ready();window.quotaContext=new AudioContext();await quotaContext.resume();
  window.quotaOscillator=quotaContext.createOscillator();const destination=quotaContext.createMediaStreamDestination();
  quotaOscillator.connect(destination);quotaOscillator.start();
  state.stream=destination.stream;state.started=true;state.captureEpoch=1;state.captureRevision=1;state.captureSuspended=false;
 });
 const started=await page.evaluate(()=>ROBOTITO_CLASS_AUDIO.start("Quota","Generated audio","native-quota"));
 assert.equal(started.ok,true,JSON.stringify(started));
 await waitForAsyncCondition(page,async()=>(await ROBOTITO_CLASS_AUDIO.listPending())[0]?.chunkCount>=2);
 const cdp=await context.newCDPSession(page),origin=new URL(baseURL).origin;
 test.report.before=await cdp.send("Storage.getUsageAndQuota",{origin});
 const quotaSize=Math.ceil(test.report.before.usage)+1024;
 await cdp.send("Storage.overrideQuotaForOrigin",{origin,quotaSize});
 test.report.limited=await cdp.send("Storage.getUsageAndQuota",{origin});
 assert.equal(test.report.limited.overrideActive,true);assert.equal(test.report.limited.quota,quotaSize);
 test.phase("native-quota-exhaustion");
 await page.waitForFunction(()=>!ROBOTITO_CLASS_AUDIO.isBusy(),null,{timeout:90000});
 test.report.failure=await page.evaluate(async()=>({
  aborts:quotaAborts,sharedTrackLive:state.stream.getTracks().every(track=>track.readyState==="live"),
  clonesEnded:quotaClones.length>0&&quotaClones.every(track=>track.readyState==="ended"),
  drafts:await ROBOTITO_CLASS_AUDIO.listPending(),
  saved:(await ROBOTITO_CLASS_AUDIO.listRecordings()).map(({blob,...row})=>row),
  status:document.getElementById("classRecordingLive").textContent
 }));
 const failure=test.report.failure;
 assert.ok(failure.aborts.some(error=>error.name==="QuotaExceededError"),"The browser must actually reject a transaction for quota");
 assert.ok(failure.sharedTrackLive&&failure.clonesEnded,"Recorder cleanup must preserve the shared stream");
 assert.ok(failure.saved.every(row=>row.complete===false),"Quota failure must never claim a complete recording");
 assert.ok(failure.drafts.length===1||failure.saved.length===1,"Committed audio must survive the native failure");
 const draft=failure.drafts[0],committedBytes=draft?.committedBytes||failure.saved[0].size;
 assert.ok(committedBytes>100);
 if(draft){
  test.report.committedDigest=await page.evaluate(committedAudioDigest,draft.id);
  assert.equal(test.report.committedDigest.bytes,committedBytes);
 }
 await cdp.send("Storage.overrideQuotaForOrigin",{origin});
 test.report.restored=await cdp.send("Storage.getUsageAndQuota",{origin});
 assert.equal(test.report.restored.overrideActive,false);
 await page.evaluate(async()=>{quotaOscillator.stop();state.stream.getTracks().forEach(track=>track.stop());state.started=false;await quotaContext.close();});
 // Recovery follows the real writer lease, rather than shortening its clock.
 if(draft)await page.waitForTimeout(Math.max(0,draft.leaseUntil-Date.now()+100));
 await page.reload();await page.waitForFunction(()=>ROBOTITO_MEMORY.active);await activate();
 await page.locator("#visitorMemoryKey").fill(token);await page.locator("#resumeVisitorMemory").click();
 await page.waitForFunction(value=>ROBOTITO_MEMORY.owner()===value,owner);
 await page.evaluate(()=>ROBOTITO_MEMORY.ready());
 test.report.recovery=await page.evaluate(async id=>{
  if(id)await ROBOTITO_CLASS_AUDIO.recoverRecording(id);
  const rows=await ROBOTITO_CLASS_AUDIO.listRecordings(),row=rows.find(value=>value.sessionId==="native-quota");
  await ROBOTITO_CLASS_AUDIO.render();
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await row.blob.arrayBuffer()))).map(x=>x.toString(16).padStart(2,"0")).join("");
  return {complete:row.complete,bytes:row.size,blobBytes:row.blob.size,pending:(await ROBOTITO_CLASS_AUDIO.listPending()).length,sha256};
 },draft?.id||null);
 assert.deepEqual({...test.report.recovery,sha256:undefined},{complete:false,bytes:committedBytes,blobBytes:committedBytes,pending:0,sha256:undefined});
 if(draft)assert.equal(test.report.recovery.sha256,test.report.committedDigest.sha256);
 await page.locator('[data-tab="class"]').click();await context.setOffline(true);
 test.report.replayed=await page.evaluate(async()=>{
  const player=document.querySelector("#classRecordingsList audio");await player.play();
  const played=!player.paused;player.pause();return played;
 });assert.equal(test.report.replayed,true);await context.setOffline(false);
 test.report.scope="Native Chromium IndexedDB quota rejection under a CDP-imposed limit; generated audio; not a full physical disk";
 console.log(JSON.stringify({passed:true,quotaSize,committedBytes,recovered:test.report.recovery,replayed:test.report.replayed}));
}).catch(error=>{console.error(error);process.exitCode=1;});
