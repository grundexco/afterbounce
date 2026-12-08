const {tool,look}=require("./studio-tools.cjs");
// Compare three public art directions on the same passage without altering any hosted track.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
const fs=require("node:fs/promises"),path=require("node:path");
async function run(){
  const base=process.argv[2]||"http://127.0.0.1:3267",out=process.argv[3];
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
    const failures=[];page.on("pageerror",e=>failures.push(e.message));
    for(const [id,name,font] of [["flyer","Flyer press","bricolage"],["tube","Tube type","bodoni"],["disc","Prism disc","manrope"]]){
      await page.goto(base+"/try/visualizer/demo?look="+id);
      await page.getByRole("heading",{name:"Melody to master",exact:true}).waitFor();
      await tool(page,"Text");
      assert.equal(await page.getByLabel("Title font").inputValue(),font);
      assert.equal(await page.getByLabel("Tempo (BPM)",{exact:true}).inputValue(),"61");
      const canvas=page.locator("#studio-artwork");
      assert.ok((await canvas.getAttribute("aria-label")).startsWith(name));
      await page.getByRole("button",{name:"Play hook",exact:true}).click();
      await page.waitForFunction(()=>document.querySelector("audio").currentTime>1);
      const before=await canvas.evaluate(c=>c.toDataURL());
      await page.waitForFunction(()=>document.querySelector("audio").currentTime>1.55);
      const frame=await canvas.evaluate(c=>c.toDataURL());
      assert.notEqual(frame,before);await page.getByRole("button",{name:"Pause hook",exact:true}).click();
      if(out){await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,id+".png"),Buffer.from(frame.split(",")[1],"base64"));}
    }
    await look(page,"Tube type");await tool(page,"Text");
    assert.equal(await page.getByLabel("Title font").inputValue(),"bodoni");
    await tool(page,"Clip");const end=page.getByLabel("Hook end seconds");await end.fill("2");await end.press("Enter");
    await page.getByRole("button",{name:"Save visualizer",exact:true}).click();await page.waitForURL(/recipe=/);
    await page.reload();await page.locator('#studio-artwork[aria-label^="Tube type"]').waitFor();
    await tool(page,"Export");await page.getByRole("button",{name:"Export hook video"}).click();
    await page.getByRole("progressbar",{name:"Video export"}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Play hook preview",exact:true}).count(),0);
    const link=page.getByRole("link",{name:/^Download (MP4|WEBM)/i});await link.waitFor({timeout:25000});
    await page.getByRole("button",{name:"Play hook preview",exact:true}).waitFor();
    if(out){const next=page.waitForEvent("download");await link.click();const dl=await next;
      await dl.saveAs(path.join(out,"Tube type."+dl.suggestedFilename().split(".").pop()));}
    assert.deepEqual(failures,[]);
    console.log("Three public presets play the artist master with distinct moving frames, correct fonts and tempo. Phone audition, save and reopen passed.");
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
