"use strict";
const assert=require("node:assert/strict"),{runBrowserTest}=require("./browser-test-harness.js");
runBrowserTest("p01-p12-runtime-capabilities",async test=>{
 const {page,context,baseURL}=test;
 await context.grantPermissions(["camera","microphone"]);
 await page.goto(baseURL,{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>ROBOTITO_MEMORY.active);
 // No fake-device flags or replacement APIs. Any genuine stream is stopped
 // immediately; no camera frames or microphone audio are retained.
 const capabilities=await page.evaluate(async()=>{
  const bounded=async operation=>{let timer;try{return await Promise.race([operation(),new Promise(resolve=>{timer=setTimeout(()=>resolve({status:"timeout"}),5000);})]);}catch(error){return {status:error.name,message:error.message};}finally{clearTimeout(timer);}};
  const devices=await navigator.mediaDevices.enumerateDevices();
  const media={};
  for(const [kind,constraints] of [["camera",{video:true}],["microphone",{audio:true}]])media[kind]=await bounded(async()=>{
   const stream=await navigator.mediaDevices.getUserMedia(constraints);
   const tracks=stream.getTracks();const result={status:"available",tracks:tracks.map(track=>({kind:track.kind,state:track.readyState}))};
   tracks.forEach(track=>track.stop());return result;
  });
  speechSynthesis.getVoices();await new Promise(resolve=>setTimeout(resolve,1500));
  const languages=["es","en","pt","fr","it","de"],translations=[];
  for(const source of languages)for(const target of languages)if(source!==target)translations.push({source,target,
   availability:typeof Translator!=="undefined"&&Translator.availability?await bounded(()=>Translator.availability({sourceLanguage:source,targetLanguage:target})):"API absent"});
  const model=typeof LanguageModel!=="undefined"&&LanguageModel.availability?await bounded(()=>LanguageModel.availability()):"API absent";
  const gpu=navigator.gpu?.requestAdapter?await bounded(async()=>({adapterAvailable:!!await navigator.gpu.requestAdapter()})):"API absent";
  return {media,deviceKinds:devices.map(d=>d.kind),voices:speechSynthesis.getVoices().map(v=>({name:v.name,lang:v.lang,local:v.localService})),translations,languageModel:model,gpu};
 });
 test.report.capabilities=capabilities;
 await context.setOffline(true);
 test.report.unavailableTranslation=await page.evaluate(async()=>{
  const original="La muestra conserva 17 gramos y no debe calentarse.",element=document.createElement("div");document.body.append(element);
  document.documentElement.lang="de";ROBOTITO_LOCALIZED_CONTENT.render(element,original,"es");
  const result=await ROBOTITO_LOCALIZED_CONTENT.translate(original,"es","de");
  await new Promise(resolve=>setTimeout(resolve,100));
  return {original,result,preserved:element.querySelector(".localized-content-text")?.textContent===original,
   labelled:!!element.querySelector(".localized-content-status"),networkBlocked:await fetch(location.href,{cache:"no-store"}).then(()=>false,()=>true)};
 });
 const t=test.report.unavailableTranslation;assert.equal(t.networkBlocked,true);
 if(t.result===null){assert.equal(t.preserved,true);assert.equal(t.labelled,true);}
 // Absence is recorded as absence, not a failed application assertion and not
 // a successful physical-device/translation-quality acceptance test.
 test.report.acceptance={physicalDevices:capabilities.media.camera.status==="available"&&capabilities.media.microphone.status==="available"?"available, quality unmeasured":"not available in this runtime",
  pronunciation:"not measured",translationQuality:"not measured"};
 await context.setOffline(false);console.log(JSON.stringify(test.report.capabilities));
}).catch(error=>{console.error(error);process.exitCode=1;});
