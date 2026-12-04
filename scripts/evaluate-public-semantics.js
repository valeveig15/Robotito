"use strict";
// Diagnostic, not a fabricated pass gate: preserve misses and abstentions.
// MASSIVE 1.0 / SLURP, CC BY 4.0. These three domain mappings are fixed before
// inference. Date/time is one coarse domain; slots and responses are not scored.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {execFileSync}=require("node:child_process"),planner=require("../semantic-planner.js");
const directory=path.resolve(process.argv[2]||"test-results/public-corpora/massive");
const mapping={weather_query:["weather"],datetime_query:["date","time"],qa_definition:["definition"]};
const locales=["es-ES","en-US","pt-PT","fr-FR","it-IT","de-DE"];
const hash=value=>crypto.createHash("sha256").update(value).digest("hex");
const report={schemaVersion:1,source:"MASSIVE 1.0 test partition (Amazon Science; derived from SLURP)",
 sourceURL:"https://github.com/alexa/massive",license:"CC-BY-4.0",mapping,
 softwareCommit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
 plannerSha256:hash(fs.readFileSync(require.resolve("../semantic-planner.js"))),
 scope:"Coarse intent routing only; no claim of slot, factual answer, speech or open-language accuracy",
 tunedOnTheseResults:null,tuningHistoryVerified:false,perLanguage:{},uniqueParallelIds:0,rows:[]};
const ids=new Set();
for(const locale of locales){
 const bytes=fs.readFileSync(path.join(directory,locale+".jsonl"));
 const all=bytes.toString().trim().split(/\r?\n/).map(line=>JSON.parse(line));
 if(all.some(row=>row.partition!=="test"||row.locale!==locale))throw Error("Unexpected corpus split or locale");
 const rows=all.filter(row=>Object.hasOwn(mapping,row.intent)),language=locale.slice(0,2);
 const summary={rows:rows.length,correctIntent:0,correctExecutableIntent:0,abstentions:0,unexpectedClassRead:0,
  corpusSha256:hash(bytes),byIntent:{},missIds:[]};
 const seen=new Set();
 for(const row of rows){
  if(seen.has(row.id))throw Error("Repeated corpus ID");seen.add(row.id);ids.add(row.id);
  const plan=planner.plan(row.utt,{language,channel:"typed",now:new Date("2026-11-27T12:00:00Z")});
  const correct=mapping[row.intent].includes(plan.intent),executable=correct&&plan.shouldExecute===true;
  const group=summary.byIntent[row.intent]||={rows:0,correctIntent:0,correctExecutableIntent:0};
  group.rows++;group.correctIntent+=Number(correct);group.correctExecutableIntent+=Number(executable);
  summary.correctIntent+=Number(correct);summary.correctExecutableIntent+=Number(executable);
  summary.abstentions+=Number(!plan.shouldExecute);summary.unexpectedClassRead+=Number(plan.mayReadClass===true);
  if(!correct&&summary.missIds.length<20)summary.missIds.push(row.id);
  report.rows.push({id:row.id,language,declaredIntent:row.intent,predictedIntent:plan.intent,
   correct,shouldExecute:plan.shouldExecute,mayReadClass:plan.mayReadClass});
 }
 summary.intentAccuracy=summary.correctIntent/summary.rows;
 summary.executableIntentAccuracy=summary.correctExecutableIntent/summary.rows;
 report.perLanguage[language]=summary;
}
report.uniqueParallelIds=ids.size;report.evaluatedRows=report.rows.length;
report.independence="The six translations of an original ID are related, not six independent requests; independence from model pretraining is unverified.";
report.createdAt=new Date().toISOString();
fs.writeFileSync(path.join(directory,"robotito-semantic-evaluation.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({...report,rows:undefined},null,2));
