"use strict";
const assert=require("node:assert/strict");
const {words,distance,validateResume,aggregateRows}=require("../scripts/evaluate-public-asr.js");
assert.deepEqual(words("  CAFÉ, Straße! １２ "),["café","straße","12"]);
assert.deepEqual(distance("uno dos tres","uno cuatro tres"),{referenceWords:3,wordErrors:1,wer:1/3});
assert.deepEqual(distance("uno dos",""),{referenceWords:2,wordErrors:2,wer:1});
assert.deepEqual(distance("uno","uno dos tres"),{referenceWords:1,wordErrors:2,wer:2});
assert.equal(distance("a b c","a c").wordErrors,1);
assert.equal(distance("sí","si").wordErrors,1,"Accents remain significant");
assert.equal(distance("","extra").wer,null,"No invented denominator for empty reference");
const manifest={source:"immutable",selection:"first clips",clips:[{id:"1",language:"es",sha256:"clip",reference:"hola"}]};
const previous={protocolVersion:2,source:"immutable",selection:"first clips",sourceSha256:"code",modelLoaded:true,networkBlocked:true,
 rows:[{id:"1",language:"es",sha256:"clip",text:"hola",timedOut:false,referenceWords:1,wordErrors:0,wer:0}]};
assert.equal(validateResume(previous,manifest,"code"),1);
assert.throws(()=>validateResume(previous,manifest,"changed"),/implementations/);
assert.throws(()=>validateResume({...previous,networkBlocked:false},manifest,"code"),/offline/);
assert.throws(()=>validateResume({...previous,source:"other"},manifest,"code"),/corpus/);
assert.throws(()=>validateResume({...previous,protocolVersion:1},manifest,"code"),/protocol/);
assert.throws(()=>validateResume({...previous,rows:[{...previous.rows[0],id:"2"}]},manifest,"code"),/prefix/);
assert.throws(()=>validateResume({...previous,rows:[{...previous.rows[0],wer:1}]},manifest,"code"));
assert.throws(()=>validateResume({...previous,rows:[{...previous.rows[0],timedOut:true}]},manifest,"code"),/timed-out/);
assert.deepEqual(aggregateRows([
 {language:"es",text:"hola",referenceWords:1,wordErrors:0,timedOut:false},
 {language:"es",text:"",referenceWords:9,wordErrors:9,timedOut:false}
 ]),{es:{clips:2,referenceWords:10,wordErrors:9,emptyTranscripts:1,timeouts:0,wer:.9}},"Aggregate WER is word-weighted, not mean clip WER");
console.log("Public ASR evaluation: 16 metric and interruption-integrity checks passed");
