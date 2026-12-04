"use strict";
// The OS/Node timezone implementation is real. Only the observation time is
// injected; this does not claim a physical device or elapsed-duration trial.
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const temporal=require("../nlu-temporal.js");
const {createEngine}=require("../temporal-rules.js");
const cases=[
 {zone:"UTC",days:[[2026,3,8,24],[2026,11,1,24]]},
 {zone:"America/Montevideo",days:[[2026,3,8,24],[2026,11,1,24]]},
 {zone:"Asia/Kathmandu",days:[[2026,3,8,24],[2026,11,1,24]]},
 {zone:"America/New_York",days:[[2026,3,8,23],[2026,11,1,25]],gap:[2026,3,8,"02:30"],
  fold:["2026-11-01T05:30:00Z","2026-11-01T06:30:00Z","01:30"]},
 {zone:"Europe/Berlin",days:[[2026,3,29,23],[2026,10,25,25]],gap:[2026,3,29,"02:30"],
  fold:["2026-10-25T00:30:00Z","2026-10-25T01:30:00Z","02:30"]},
 {zone:"Australia/Lord_Howe",days:[[2026,4,5,24.5],[2026,10,4,23.5]],gap:[2026,10,4,"02:15"],
  fold:["2026-04-04T14:45:00Z","2026-04-04T15:15:00Z","01:45"]}
];
function evaluate(config){
 let checks=0;const eq=(actual,expected,message)=>{assert.deepEqual(actual,expected,message);checks++;};
 eq([config.zone,...(config.zone==="Asia/Kathmandu"?["Asia/Katmandu"]:[])].includes(Intl.DateTimeFormat().resolvedOptions().timeZone),true,"Requested timezone active");
 const languages={es:"hoy",en:"today",pt:"hoje",fr:"aujourd'hui",it:"oggi",de:"heute"};
 for(const [year,month,day,hours] of config.days){
  const now=new Date(year,month-1,day,12),start=new Date(year,month-1,day),end=new Date(year,month-1,day+1);
  for(const [language,word] of Object.entries(languages)){
   const result=temporal.resolve(word,{language,now});
   eq([result.start,result.end],[+start,+end],"Calendar day keeps both local midnights");
   eq((result.end-result.start)/3600000,hours,"Local day need not last 24 hours");
  }
  const yesterday=temporal.resolve("ayer",{now:new Date(year,month-1,day+1,12)});
  eq([yesterday.start,yesterday.end],[+start,+end],"Relative date survives offset transition");
  const explicit=temporal.resolve(temporal.iso(start),{now});
  eq([explicit.start,explicit.end],[+start,+end],"Explicit dates use local boundaries");
 }
 function fixture(initial){
  let clock=+new Date(initial),raw="[]",writes=0;
  const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;writes++;}},log=[];
  let engine=createEngine({storage,now:()=>clock});
  return {get engine(){return engine;},log,get writes(){return writes;},
   at:value=>{clock=+new Date(value);},reload:()=>{engine=createEngine({storage,now:()=>clock});},
   tick:options=>engine.tick({owner:"Ada",emit:value=>log.push(value),...options})};
 }
 if(config.fold){
  const [first,second,time]=config.fold,f=fixture(first);
  f.engine.create({kind:"daily",time,text:"daily"},"Ada");
  eq(f.tick(),1,"First occurrence fires");f.reload();f.at(second);
  eq(f.tick(),0,"Repeated civil hour does not duplicate after reload");
  const next=new Date(second);next.setDate(next.getDate()+1);f.at(next);
  eq(f.tick(),1,"Next calendar day still fires");eq(f.log,["daily","daily"],"Exactly once on each date");
  const missed=fixture(first);missed.engine.create({kind:"daily",time,text:"second occurrence"},"Ada");
  eq(missed.tick({visible:false}),0,"Hidden first occurrence stays silent");missed.at(second);
  eq(missed.tick(),1,"Visible second occurrence can deliver when the first was never delivered");
  let transition=+new Date(first),offset=new Date(first).getTimezoneOffset();
  while(transition<+new Date(second)&&new Date(transition).getTimezoneOffset()===offset)transition+=60000;
  eq(new Date(transition).getTimezoneOffset()>offset,true,"The fixture crosses the actual backward offset change");
  const relative=fixture(transition-30000);
  relative.engine.create({kind:"once",ms:60000,text:"relative"},"Ada",{persist:false});
  relative.at(transition+29999);eq(relative.tick(),0,"Relative timer cannot fire early");
  relative.at(transition+30000);eq(relative.tick(),1,"Relative timer uses elapsed epoch milliseconds");
  eq(relative.writes,0,"Conversation timer remains only in RAM");
 }
 if(config.gap){
  const [year,month,day,time]=config.gap;
  const start=+new Date(year,month-1,day),end=+new Date(year,month-1,day+1),f=fixture(start);
  f.engine.create({kind:"daily",time,text:"gap"},"Ada");
  for(let instant=start;instant<end;instant+=60000){f.at(instant);eq(f.tick(),0,"Nonexistent civil minute is skipped");}
  const [hour,minute]=time.split(":").map(Number);f.reload();f.at(new Date(year,month-1,day+1,hour,minute));
  eq(f.tick(),1,"A skipped civil minute does not disable tomorrow's rule");
  const transition=config.days.find(row=>row[3]<24),jumpHours=24-transition[3];
  // Immediately before the jump, a relative 60-second timer remains a minute.
  const before=+new Date(year,month-1,day,2)-30000,relative=fixture(before);
  relative.engine.create({kind:"once",ms:60000,text:"relative gap"},"Ada",{persist:false});
  relative.at(before+60000);eq(relative.tick(),1,"Relative timer ignores the civil-hour jump");
  eq(jumpHours>0,true,"The fixture includes an actual offset advance");
 }
 return {zone:config.zone,checks,calendarHours:config.days.map(row=>row[3]),status:"passed"};
}
if(process.argv[2]==="--zone")console.log(JSON.stringify(evaluate(JSON.parse(process.argv[3]))));
else{
 const results=cases.map(config=>JSON.parse(execFileSync(process.execPath,[__filename,"--zone",JSON.stringify(config)],
  {env:{...process.env,TZ:config.zone},encoding:"utf8"})));
 const {writeEvidence}=require("./test-evidence.js");
 writeEvidence("p10-p11-timezones.json",{status:"passed",clock:"injected timestamps with real OS timezone rules",results});
 console.log(JSON.stringify({zones:results.length,checks:results.reduce((sum,row)=>sum+row.checks,0),results}));
}
