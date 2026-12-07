// Generated PCM only. Measure the rendered artwork, excluding the title and transport.
const {chromium}=require("playwright-core");
const {upload}=require("./check-mix-approval.cjs");
const assert=require("node:assert/strict");
const path=require("node:path");
function fixture(){
  const rate=24000,n=rate*6,b=Buffer.alloc(44+2*n);
  b.write("RIFF"); b.writeUInt32LE(b.length-8,4); b.write("WAVEfmt ",8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
  b.write("data",36);b.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++){
    const t=i/rate,amp=t>=1 && t<2.4?.008:t>=2.6 && t<3.15?.84:t>=3.9 && t<4.45?.60:0;
    b.writeInt16LE(Math.round(32000*amp*(.9*Math.sin(2*Math.PI*82*t)+.1*Math.sin(2*Math.PI*246*t))),44+i*2);
  }
  return b;
}
async function measure(page){
  await page.getByRole("button",{name:"Play hook",exact:true}).click();
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const media=document.querySelector("audio"),art=document.querySelector(".visualizer-stage canvas");
    const small=document.createElement("canvas");small.width=64;small.height=64;
    const ctx=small.getContext("2d",{willReadFrequently:true});
    const reference=[], groups={quiet:[],hit:[],release:[]};
    const timer=setTimeout(()=>reject(Error("The real playback clock did not advance")),12000);
    function frame(){
      const t=media.currentTime;
      if(t>=3.8){
        clearTimeout(timer);
        const mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
        resolve(Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,Number(mean(v).toFixed(3))])));
        return;
      }
      const group=t>.35&&t<.85?"ref":t>1.4&&t<2.15?"quiet":t>2.69&&t<3.07?"hit":t>3.55&&t<3.76?"release":"";
      if(group){
        ctx.drawImage(art,art.width*.06,art.height*.12,art.width*.88,art.height*.62,0,0,64,64);
        const data=ctx.getImageData(0,0,64,64).data;
        if(group==="ref"){if(!reference.length)reference.push(...data);}
        else if(reference.length){
          let sum=0;for(let i=0;i<data.length;i++)if(i%4!==3)sum+=Math.abs(reference[i]-data[i]);
          groups[group].push(sum/(64*64*3));
        }
      }
      requestAnimationFrame(frame);
    }
    frame();
  }));
}
async function run(){
  const base=process.argv[2]||"http://127.0.0.1:3267",mode=process.argv[3]||"dynamic",dir=process.argv[4];
  if (new URL(base).hostname!=="127.0.0.1") throw Error("Use a loopback guest workspace.");
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:1100,height:820}});
    await page.goto(base+"/try");
    await upload(page,fixture(),false,"Quiet to downbeat");
    const studio=page.getByRole("link",{name:"Make visualizer",exact:true});
    const url=new URL(await studio.getAttribute("href"),base).href;
    await studio.click();
    const intensity=page.getByRole("slider",{name:"Motion intensity"});
    const initial=Number(await intensity.inputValue());
    const result=await measure(page);
    await page.getByRole("button",{name:"Pause hook",exact:true}).click();
    assert.ok(result.hit>result.quiet,"Expected a larger visual displacement on the bass hit");
    console.log(JSON.stringify({mode,intensity:initial,...result}));
    if(mode==="baseline")return;
    assert.equal(initial,.85);assert.ok(result.hit>5 && result.hit>result.quiet*3);
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(()=>!Array.from(document.querySelectorAll("label")).find(l=>l.textContent.includes("Animate preview")).querySelector("input").checked);
    await page.getByLabel("Preview position").press("Home");
    const still=await measure(page);
    assert.deepEqual(still,{quiet:0,hit:0,release:0});
    await page.getByRole("button",{name:"Pause hook",exact:true}).click();
    await intensity.press("Home");
    for(let i=0;i<7;i++)await intensity.press("ArrowRight");
    await page.getByRole("button",{name:"Save visualizer",exact:true}).click();
    await page.waitForURL("**/*recipe=*");
    const saved=page.url();
    await page.goto(base+"/settings/appearance?guest=1");
    const preferred=page.getByRole("slider",{name:"Starting intensity"});
    await preferred.press("Home");
    for(let i=0;i<10;i++)await preferred.press("ArrowRight");
    await page.goto(url);assert.equal(await intensity.inputValue(),"0.5");
    await page.goto(saved);assert.equal(await intensity.inputValue(),"0.35");
    await page.setViewportSize({width:320,height:640});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(dir)await page.locator(".visualizer-stage").screenshot({path:path.join(dir,"06-saved-visualizer.png")});
    console.log("Passed actual PCM upload from /try, frozen artwork with advancing reduced-motion playback, saved recipe vs new default and 320px studio.");
  } finally {await browser.close();}
}
module.exports={fixture,measure};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
