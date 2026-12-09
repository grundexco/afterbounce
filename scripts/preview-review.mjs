// Local-only rehearsal. Generated PCM and SQLite live under a new temporary directory.
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

function sketch(stage) {
  const rate=22050, beat=60/96, count=Math.round(16*beat*rate), out=Buffer.alloc(44+2*count);
  out.write("RIFF"); out.writeUInt32LE(out.length-8,4); out.write("WAVEfmt ",8);
  out.writeUInt32LE(16,16); out.writeUInt16LE(1,20); out.writeUInt16LE(1,22);
  out.writeUInt32LE(rate,24); out.writeUInt32LE(rate*2,28); out.writeUInt16LE(2,32);
  out.writeUInt16LE(16,34); out.write("data",36); out.writeUInt32LE(count*2,40);
  let random=123,old=0;
  for(let i=0;i<count;i++) {
    const t=i/rate, step=Math.floor(t/beat*2), at=t%(beat/2), kickTime=t%beat;
    const midi=[60,67,70,63,58,65,67,62][step%8],freq=440*2**((midi-69)/12);
    const tau=2*Math.PI, env=(time,decay)=>Math.min(1,time*300)*Math.exp(-time*decay);
    let sample=.26*env(at,7)*Math.sin(tau*freq*at);
    random=(Math.imul(random,1664525)+1013904223)>>>0;
    const noise=random/2147483648-1;
    if(stage>=1)sample+=.09*(noise-old)*env(at,56);
    if(stage>=2)sample+=.55*env(kickTime,14)*Math.sin(tau*(49*kickTime+1.4*(1-Math.exp(-36*kickTime))));
    if(stage===3)sample+=.22*env(kickTime,4)*Math.sin(tau*(step%8<4?65.4:58.27)*kickTime);
    old=noise;
    out.writeInt16LE(Math.round(29500*Math.tanh(sample)*Math.min(1,(count-i)/(rate*.07))),44+2*i);
  }
  return out;
}

const demoFolder = fileURLToPath(new URL("../../Afterbounce Demo Project/", import.meta.url));
const demoSources = ["Afterbounce Demo V1 Melody.mp3", "Afterbounce Demo V1 w Percussion.mp3",
  "Afterbounce Demo V1 w Drums Arranged.mp3", "Afterbounce Full WAV Mastered.wav"];
export async function seedPreview() {
  // Refuse personal or hosted stores, including accidental imports without the launcher.
  const dir=process.env.AFTERBOUNCE_DATA_DIR;
  if(!dir || !path.basename(dir).startsWith("afterbounce-") ||
      ![tmpdir(),"/tmp","/private/tmp"].map(d=>path.resolve(d)).includes(path.dirname(path.resolve(dir))))
    throw Error("Choose a temporary Afterbounce preview directory.");
  const store=await import("../lib/store.mjs");
  const project=store.saveProject("Listening session");
  const names=["Melody","Percussion","Drum arrangement","Final master"];
  const changes=["An original synth phrase.","Hi-hats enter around the melody.","Kick pattern under the hats.","Bass fills out the final pass."];
  const artistAudio = !process.argv.includes("--synthetic") && demoSources.every(name => existsSync(path.join(demoFolder, name)));
  let track,first;
  for(let i=0;i<4;i++) {
    track=store.addAudio({bytes:artistAudio ? readFileSync(path.join(demoFolder, demoSources[i])) : sketch(i),filename:artistAudio ? demoSources[i] : "synthetic-mix-"+(i+1)+".wav",title:"Melody to master",
      projectId:project.id,trackId:track?.id,label:names[i],change_note:changes[i],bpm:artistAudio ? null : 96,musical_key:artistAudio ? "" : "C minor",tags:artistAudio ? "Artist demo" : "Synthetic demo"});
    if(!i) {
      first=track.current_version_id;
      store.commentOnVersion(first,{author:"Studio guide",time:2.5,body:"Hear the melody on its own. Compare this cue after the drums enter."});
    }
  }
  store.editTrack(track.id,{allow_comments:false,downloads:false});
  const shared=store.shareTrack(track.id,true);
  return {demo:shared.share_token+"/"+first,producer:"/?project="+project.id+"&track="+track.id+"&mix="+first};
}

async function main() {
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
  const port=Number(process.argv[2]||3267);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error("Choose a local port from 1024 to 65535.");
  const data=mkdtempSync(path.join(tmpdir(),"afterbounce-preview-"));
  process.env.AFTERBOUNCE_DATA_DIR=data;
  const {demo,producer}=await seedPreview();
  console.log("Product home: http://127.0.0.1:"+port+"/welcome");
  console.log("Demo workspace: http://127.0.0.1:"+port+"/demo/workspace");
  console.log("Producer and revision brief: http://127.0.0.1:"+port+producer);
  console.log("Disposable library:",data);
  const child=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--webpack","--hostname","127.0.0.1","--port",String(port)],{
    cwd:root,stdio:"inherit",env:{...process.env,NEXT_TELEMETRY_DISABLED:"1",AFTERBOUNCE_MODE:"local",VERCEL:"0",
      NEXT_PUBLIC_SUPABASE_URL:"",NEXT_PUBLIC_SUPABASE_ANON_KEY:"",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"",AFTERBOUNCE_DEMO_LINK:demo}});
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>child.kill(signal));
  child.on("exit",code=>{process.exitCode=code??0;});
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exitCode=1;});
