"use strict";
// FLEURS (Google, CC BY 4.0). Runs Robotito's unchanged capture, segmentation,
// model loader and transcription path with public prerecorded speech.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {spawn,execFileSync}=require("node:child_process"),{chromium}=require("playwright");
const root=path.resolve(__dirname,".."),directory=path.resolve(process.argv[2]||"test-results/public-corpora/fleurs");
const reportName=process.argv.find(arg=>arg.startsWith("--report="))?.slice(9)||"robotito-asr-evaluation.json";
assert.match(reportName,/^[a-zA-Z0-9_-]+\.json$/,"Report must be a plain JSON basename");
const destination=path.join(directory,reportName);
function words(text){return String(text).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu," ").trim().split(/\s+/).filter(Boolean);}
function distance(reference,hypothesis){
 const a=words(reference),b=words(hypothesis);let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1]));prev=next;}
 return {referenceWords:a.length,wordErrors:prev.at(-1),wer:a.length?prev.at(-1)/a.length:null};
}
function aggregateRows(rows){
 const groups={};
 for(const row of rows){
  const group=groups[row.language]||={clips:0,referenceWords:0,wordErrors:0,emptyTranscripts:0,timeouts:0};
  group.clips++;group.referenceWords+=row.referenceWords;group.wordErrors+=row.wordErrors;
  group.emptyTranscripts+=Number(!row.text);group.timeouts+=Number(row.timedOut);
  group.wer=group.referenceWords?group.wordErrors/group.referenceWords:null;
 }
 return groups;
}
function validateResume(previous,manifest,sourceSha256){
 assert.equal(previous.protocolVersion,2,"Resume requires the same timing measurement protocol");
 assert.equal(previous.source,manifest.source,"Cannot mix corpus versions");
 assert.equal(previous.selection,manifest.selection,"Cannot mix sampling policies");
 assert.equal(previous.sourceSha256,sourceSha256,"Cannot mix different ASR implementations");
 assert.ok(previous.modelLoaded&&previous.networkBlocked,"Prior rows require genuine offline model inference");
 assert.ok(previous.rows.length<=manifest.clips.length);
 previous.rows.forEach((row,index)=>{
  const clip=manifest.clips[index];
  assert.deepEqual([row.language,row.id,row.sha256],[clip.language,clip.id,clip.sha256],"Resume only a matching, ordered prefix");
  assert.equal(row.timedOut,false,"A timed-out clip needs a separate diagnostic run");
  assert.deepEqual(distance(clip.reference,row.text),{referenceWords:row.referenceWords,wordErrors:row.wordErrors,wer:row.wer});
 });
 return previous.rows.length;
}
async function main(){
 const manifest=JSON.parse(fs.readFileSync(path.join(directory,"manifest.json"),"utf8"));
 const report={schemaVersion:1,protocolVersion:2,dataset:"FLEURS",source:manifest.source,license:manifest.license,
  selection:manifest.selection,physicalHardware:false,sourceType:"public prerecorded human speech into Web Audio MediaStream",
  inputProcessing:"Unmodified corpus amplitude; no getUserMedia microphone AGC, noise suppression or echo cancellation",
  timingMethod:"Real performance.now intervals between production processing/listening callbacks; afterAudioMs includes a deliberate >=4s settling wait and is not inference latency",
  softwareCommit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  sourceSha256:crypto.createHash("sha256").update(fs.readFileSync(path.join(root,"speech-fallback.js"))).digest("hex"),
  status:"running",startedAt:new Date().toISOString(),modelRequests:[],rows:[],perLanguage:{}};
 const save=()=>{fs.writeFileSync(destination+".tmp",JSON.stringify(report,null,2)+"\n");fs.renameSync(destination+".tmp",destination);};
 if(process.argv.includes("--resume")){
  const previous=JSON.parse(fs.readFileSync(destination,"utf8"));
  const count=validateResume(previous,manifest,report.sourceSha256);
  report.rows=previous.rows;report.perLanguage=aggregateRows(previous.rows);
  report.resumedFrom={startedAt:previous.startedAt,softwareCommit:previous.softwareCommit,browserVersion:previous.browserVersion,
   modelRequests:previous.modelRequests,modelLoadMs:previous.modelLoadMs,rows:count,reason:"previous execution interrupted"};
 }
 const port=Number(process.env.ROBOTITO_ASR_EVAL_PORT||8817),server=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{cwd:root,stdio:"ignore"});
 let browser;
 try{
  await new Promise(resolve=>setTimeout(resolve,450));
  browser=await chromium.launch({headless:true});const context=await browser.newContext();const page=await context.newPage();
  report.browserVersion=browser.version();report.platform=process.platform;
  page.on("request",request=>{const url=request.url();if(/huggingface\.co\/onnx-community\//.test(url)&&!report.modelRequests.includes(url))report.modelRequests.push(url.split("?")[0]);});
  page.on("console",message=>{if(["warning","error"].includes(message.type()))console.log(message.type(),message.text().slice(0,500));});
  await page.goto(`http://127.0.0.1:${port}/tests/audio-eval.html`);
  await page.addScriptTag({url:`http://127.0.0.1:${port}/speech-fallback.js`});
  await page.evaluate(()=>{const button=document.createElement("button");button.id="activateAudio";button.textContent="Start benchmark";document.body.append(button);button.onclick=async()=>{
   window.publicContext=new AudioContext();await publicContext.resume();window.publicDestination=publicContext.createMediaStreamDestination();
  };});
  await page.locator("#activateAudio").click();await page.waitForFunction(()=>window.publicDestination);
  const loadStart=performance.now();
  const loading=page.evaluate(async()=>{
   window.publicRows=[];window.publicStatus={};window.publicStatusHistory=[];
   const statusCallback=(text,kind)=>{publicStatus={text,kind,at:performance.now()};publicStatusHistory.push(publicStatus);};
   const started=await RobotitoLocalASR.start({stream:publicDestination.stream,lang:"es",
    onTranscript:(text,meta)=>{publicRows.push({text,meta,at:performance.now(),epochAt:Date.now()});},statusCallback});
   window.publicASRReady=started;return started;
  });
  let timer;
  try{assert.equal(await Promise.race([loading,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Actual ASR model load exceeded five minutes")),300000);})]),true);}
  finally{clearTimeout(timer);}
  report.modelLoadMs=performance.now()-loadStart;report.modelLoaded=true;save();
  await context.setOffline(true);
  report.networkBlocked=await page.evaluate(()=>fetch(location.href,{cache:"no-store"}).then(()=>false,()=>true));
  assert.equal(report.networkBlocked,true);
  for(const clip of manifest.clips.slice(report.rows.length)){
   const file=path.resolve(directory,clip.path);assert.ok(file.startsWith(directory+path.sep));
   const bytes=fs.readFileSync(file);assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),clip.sha256);
   const started=performance.now();
   const outcome=await page.evaluate(async({file,language})=>{
    RobotitoLocalASR.pause(true);RobotitoLocalASR.setLanguage(language);publicRows=[];publicStatusHistory=[];RobotitoLocalASR.pause(false);
    const bytes=Uint8Array.from(atob(file),x=>x.charCodeAt(0)),buffer=await publicContext.decodeAudioData(bytes.buffer);
    const source=publicContext.createBufferSource();source.buffer=buffer;source.connect(publicDestination);
    const start=performance.now();await new Promise(resolve=>{source.onended=resolve;source.start();});
    const ended=performance.now();source.disconnect();
    // Capture final silence/segment, then wait for genuine model processing to
    // settle. Empty output remains a measured miss, never an invented transcript.
    let timedOut=false;
    while(true){
     const now=performance.now(),last=Math.max(publicStatus.at||0,publicRows.at(-1)?.at||0);
     if(now-ended>4000&&publicStatus.kind!=="processing"&&now-last>2500)break;
     if(now-ended>180000){timedOut=true;break;}
     await new Promise(resolve=>setTimeout(resolve,250));
    }
    let processingAt=null;const inferenceMs=[];
    for(const event of publicStatusHistory){
     if(event.kind==="processing")processingAt=event.at;
     else if(event.kind==="listening"&&processingAt!==null){inferenceMs.push(event.at-processingAt);processingAt=null;}
    }
    return {durationSeconds:buffer.duration,text:publicRows.map(x=>x.text).join(" "),segments:publicRows.length,
     elapsedMs:performance.now()-start,afterAudioMs:performance.now()-ended,timedOut,status:publicStatus.kind,
     inferenceMs,transcriptTiming:publicRows.map(row=>({fromPlaybackStartMs:row.at-start,fromFileEndMs:row.at-ended,
      afterSegmentFinalizedMs:row.meta?.endedAt?row.epochAt-row.meta.endedAt:null,segmentDurationSeconds:row.meta?.duration??null}))};
   },{file:bytes.toString("base64"),language:clip.language});
   const row={id:clip.id,language:clip.language,sha256:clip.sha256,...outcome,...distance(clip.reference,outcome.text),wallMs:performance.now()-started};
   report.rows.push(row);report.perLanguage=aggregateRows(report.rows);
   save();console.log(JSON.stringify({language:row.language,id:row.id,wer:row.wer,seconds:Math.round(row.wallMs/1000),segments:row.segments}));
   if(row.timedOut)throw Error("Inference timed out; remaining clips not evaluated");
  }
  await page.evaluate(async()=>{RobotitoLocalASR.stop();publicDestination.stream.getTracks().forEach(t=>t.stop());await publicContext.close();});
  assert.equal(report.rows.length,manifest.clips.length);
  report.status="completed";report.finishedAt=new Date().toISOString();
 }catch(error){report.status="failed";report.error=String(error.stack||error);process.exitCode=1;}
 finally{save();console.log(JSON.stringify({status:report.status,modelLoaded:report.modelLoaded,perLanguage:report.perLanguage,error:report.error}));if(browser)await browser.close();server.kill();}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={words,distance,validateResume,aggregateRows};
