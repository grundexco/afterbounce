const {tool,look}=require("./studio-tools.cjs");
// Signed-out guest QA only. All saves stay in the disposable browser context.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {chromium}=require("playwright-core");
const origin=process.argv[2] || "http://127.0.0.1:3267";
const out=process.argv[3];
const looks=["Flyer press","Tube type","Prism disc","Dye front","Phosphor echo","Orbit","Ribbon","Signal","Ink bloom","Phase print","Halation","Slit scan","Iron filings","Soap film","Resonance plate"];
async function run(){
  const browser=await chromium.launch();
  try {
    for (const mobile of [false,true]) {
      const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1360,height:900},reducedMotion:mobile?"reduce":"no-preference"});
      const errors=[]; const page=await ctx.newPage();
      await page.addInitScript(()=>{
        // Observe the actual text sent to this browser's canvas, without changing its rendering.
        const proto=CanvasRenderingContext2D.prototype, clear=proto.clearRect, text=proto.fillText;
        proto.clearRect=function(...args){if(this.canvas.id==="studio-artwork")window.artText=[];return clear.apply(this,args);};
        proto.fillText=function(value,...args){if(this.canvas.id==="studio-artwork")window.artText.push([value,this.font]);return text.call(this,value,...args);};
      });
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto(origin+"/try");
      await page.getByRole("link",{name:/Try the visualizer/}).click();
      await page.getByRole("heading",{name:"Melody to master",exact:true}).waitFor();
      const face=page.getByLabel("Title font"), canvas=page.locator("#studio-artwork");

      const animate=page.getByLabel("Animate preview");
      assert.equal(await animate.isChecked(),!mobile);
      await tool(page,"Text");assert.equal(await face.inputValue(),"bricolage");
      assert.deepEqual(await face.locator("option").allTextContents(),["Bricolage Grotesque","Manrope","Bodoni Moda Italic","Barlow Semi Condensed"]);
      await page.getByLabel("Credit or subtitle").fill("Michelangelo");
      const tempo=page.getByLabel("Tempo (BPM)",{exact:true}), key=page.getByRole("button",{name:/^Musical key /});
      assert.equal(await tempo.inputValue(),"61");
      assert.equal(await page.getByLabel("Show key",{exact:true}).isChecked(),false);
      await page.getByLabel("Show key",{exact:true}).check();
      await key.click();await page.getByRole("radio",{name:"Minor",exact:true}).check();await page.getByRole("button",{name:"D minor",exact:true}).click(); // A disposable producer override, not a claim about the recording.
      await tempo.fill("120");
      const image=()=>canvas.evaluate(el=>el.toDataURL("image/png").split(",")[1]);
      if(mobile){
        await face.focus(); await face.press("m"); await page.waitForFunction(()=>document.querySelector(".title-face select").value==="manrope");
        assert.ok(await canvas.evaluate(el=>el.getBoundingClientRect().top>=0),"Artwork should stay in view");
        await page.getByRole("button",{name:"Play hook",exact:true}).click();
        await page.waitForFunction(()=>document.querySelector("audio").currentTime>.3);
        const still=await image();
        await page.waitForFunction(()=>document.querySelector("audio").currentTime>.85);
        assert.equal(await image(),still,"Reduced motion must hold the artwork still during playback");
        await page.getByRole("button",{name:"Pause hook",exact:true}).click();
      }
      for (const [index,name] of (mobile?["Dye front","Orbit","Resonance plate"]:looks).entries()) {
        const id=["bricolage","bodoni","manrope","barlow"][index%4];
        await look(page,name);await tool(page,"Text");await face.selectOption(id);
        await page.waitForFunction(name=>document.querySelector("#studio-artwork")?.getAttribute("aria-label").startsWith(name),name);
        await page.evaluate(()=>document.fonts.ready);
        const family={bricolage:"AB Bricolage",manrope:"AB Manrope",bodoni:"AB Bodoni",barlow:"AB Barlow"}[id];
        await page.waitForFunction(f=>{
          const calls=window.artText||[],credit=calls.filter(([v])=>!v.includes("BPM") && "Michelangelo".includes(v));
          return credit.map(([v])=>v).join("")==="Michelangelo" && credit.every(([,font])=>font.includes(f))
            && calls.some(([v,font])=>v.includes("120 BPM")&&v.includes("D minor")&&font.includes(f))
            && !calls.some(([v])=>v.includes("…"));
        },family);
        if(!mobile){
          if(index===0)await page.getByRole("button",{name:"Play hook",exact:true}).click();
          const at=await page.locator("audio").evaluate(a=>a.currentTime);
          await page.waitForFunction(at=>Math.abs(document.querySelector("audio").currentTime-at)>.28,at);
          if(out){await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,name+".png"),Buffer.from(await image(),"base64"));}
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      if(!mobile)await page.getByRole("button",{name:"Pause hook",exact:true}).click();
      if (!mobile) {
        await look(page,"Dye front");await tool(page,"Text");
        for(const [id,name] of [["bricolage","Bricolage Grotesque"],["bodoni","Bodoni Moda Italic"],["barlow","Barlow Semi Condensed"]]){
          await face.selectOption({label:name});
          assert.equal(await face.inputValue(),id);
          await page.evaluate(()=>document.fonts.ready);
          if(out) await fs.writeFile(path.join(out,"Type - "+name+".png"),Buffer.from(await image(),"base64"));
        }
      }
      await face.selectOption("bodoni");

      await look(page,"Phosphor echo");await tool(page,"Clip");
      const end=page.getByLabel("Hook end seconds");await end.fill("2.5");await end.press("Enter");
      await page.getByRole("button",{name:"Save visualizer",exact:true}).click();
      await page.waitForURL(/recipe=/); await page.reload();
      await page.getByRole("heading",{name:"Melody to master",exact:true}).waitFor();
      await tool(page,"Text");assert.equal(await face.inputValue(),"bodoni");
      assert.equal(await tempo.inputValue(),"120"); assert.match(await key.innerText(),/D minor/);
      assert.equal(await page.getByLabel("Credit or subtitle").inputValue(),"Michelangelo");
      await tool(page,"Look");assert.equal(await page.getByLabel("Visual style").inputValue(),"phosphor");
      if(!mobile){
        await tool(page,"Export");await page.getByRole("button",{name:"Export hook video"}).click();
        const link=page.getByRole("link",{name:/^Download (MP4|WEBM)/i});await link.waitFor({timeout:25000});
        if(out) {
          const dl=page.waitForEvent("download");await link.click();const file=await dl;
          await file.saveAs(path.join(out,"Verified hook."+file.suggestedFilename().split(".").pop()));
        }
      }else if(out){
        await tool(page,"Text");await face.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,"Mobile title controls.png")});
      }
      assert.deepEqual(errors,[]);console.log(mobile?"390px keyboard, reduced motion, persistence passed":"15 live looks, 4 faces, BPM and key, persistence and video export passed");
      await ctx.close();
    }
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
