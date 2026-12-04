"use strict";
const assert=require("node:assert/strict");
const {runBrowserTest}=require("./browser-test-harness.js");
runBrowserTest("p10-calendar-dialogue",async test=>{
 const {page,baseURL}=test;
 await page.goto(baseURL,{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.documentElement.dataset.robotitoUiReady==="true"&&
  !!window.ROBOTITO_MEMORY?.active);
 await page.locator('[data-start-language="es"]').click();
 await page.locator("#avatarChoices [data-avatar-id]").first().click();
 await page.locator("#languageGate").waitFor({state:"hidden"});
 await page.evaluate(()=>{state.voiceEnabled=false;});
 test.phase("calendar-question-through-visible-chat");
 const questions=["¿Qué día es?","¿En qué día estamos?","Decime la fecha"];
 for(const question of questions){
  const before=await page.evaluate(()=>({token:state.speechBubbleToken,
   expected:new Date().toLocaleDateString("es-UY",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}));
  await page.locator("#robotitoTextInput").fill(question);
  await page.locator("#robotitoTextSend").click();
  await page.waitForFunction(token=>state.speechBubbleToken>token&&!state.pendingSpeechLocalization,before.token);
  const after=await page.evaluate(()=>({reply:document.getElementById("speechBubble").textContent,
   expected:new Date().toLocaleDateString("es-UY",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}));
  assert.ok([before.expected,after.expected].includes(after.reply),
   question+" must return today's calendar date; received: "+after.reply);
 }
 test.phase("day-night-phrases-require-word-boundaries");
 const controls=await page.evaluate(async()=>{
  const unrelated=["¿Qué día es?","Que dia é hoje?","What day is it?","Quiero estudiar siete días"];
  const rejected=[];for(const text of unrelated)rejected.push(await handleWeatherAndDayQuestions(text));
  const explicit=["¿Es de noche?","Is it nighttime?","É noite?"];
  const accepted=[];for(const text of explicit)accepted.push(await handleWeatherAndDayQuestions(text));
  return {rejected,accepted};
 });
 assert.deepEqual(controls.rejected,[false,false,false,false]);
 assert.deepEqual(controls.accepted,[true,true,true]);
 assert.deepEqual(test.report.pageErrors,[]);
 test.report.result={typedCalendarQuestions:questions.length,substringNegatives:4,
  explicitDayNightControls:3,physicalHardware:false};
 console.log("P10 "+test.engineName+" calendar dialogue: visible chat, whole-word routing and day/night controls passed");
}).catch(error=>{console.error(error);process.exitCode=1;});
