"use strict";
// Serialized by page.evaluate: read real stored chunks without changing them.
async function committedAudioDigest(id){
 const owner=ROBOTITO_MEMORY.owner(),store=ROBOTITO_STORE;
 const rows=(await store.queryRecords({type:"audios",owner,limit:Infinity}))
  .filter(row=>row.source==="class-recorder-part"&&row.data.recordingId===id)
  .sort((a,b)=>a.data.seq-b.data.seq);
 const parts=await Promise.all(rows.map(row=>store.getBlob(row.blobId)));
 if(parts.some(part=>!(part instanceof Blob)))throw Error("Missing committed audio chunk");
 const bytes=await new Blob(parts).arrayBuffer();
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(x=>x.toString(16).padStart(2,"0")).join("");
 return {bytes:bytes.byteLength,sha256};
}
module.exports={committedAudioDigest};
