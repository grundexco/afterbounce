// Exercise the signed-out editor in clean, browser-local workspaces. Safe against the public demo.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"), path=require("node:path");
const {chromium}=require("playwright-core"), {tool,look}=require("./studio-tools.cjs");
const origin=process.argv[2]||"http://127.0.0.1:3267", out=process.argv[3];
async function run(){
  const b=await chromium.launch();
  try{
    for(const [width,height] of [[1280,800],[790,900],[390,844],[320,568],[568,320]]){
      const phone=width<=390, ctx=await b.newContext({viewport:{width,height},hasTouch:phone,reducedMotion:phone?"reduce":"no-preference"});
      const p=await ctx.newPage();p.setDefaultTimeout(8000);
      const errors=[];p.on("pageerror",e=>errors.push(e.message));const button=n=>p.getByRole("button",{name:n,exact:true});
      async function visiblePreview(what){
        const dims=await p.evaluate(()=>{const r=document.querySelector("#studio-artwork").getBoundingClientRect();return {y:scrollY,w:document.documentElement.scrollWidth,top:r.top,bottom:r.bottom,h:r.height,view:innerHeight};});
        assert.ok(dims.w<=width+1 && dims.top>=-1 && dims.bottom<=dims.view+1 && dims.h>=45,what+" "+JSON.stringify(dims));
        if(height>=568)assert.equal(dims.y,0,what+" scrolled the whole document");
      }
      const capture=async name=>{if(out && [1280,390].includes(width)){await fs.mkdir(out,{recursive:true});await p.screenshot({path:path.join(out,name+" "+width+".png")});}};
      await p.goto(origin+"/try/visualizer/demo?look=flyer");await p.getByLabel("Visual style").waitFor();
      assert.equal(await p.getByRole("tab").count(),4);assert.equal(await p.getByRole("tabpanel").count(),1);
      const overlay=button("Play hook preview"), pause=button("Pause hook");
      await overlay.waitFor();
      const surface=await overlay.boundingBox(),stage=await p.locator(".visualizer-stage").boundingBox(),circle=await overlay.locator("span").boundingBox();
      assert.ok(Math.abs(stage.width-surface.width)<=2 && Math.abs(stage.height-surface.height)<=2);
      assert.ok(Math.abs((circle.x+circle.width/2)-(stage.x+stage.width/2))<=1 && Math.abs((circle.y+circle.height/2)-(stage.y+stage.height/2))<=1);
      await capture("Paused preview");
      if(phone)await overlay.tap({position:{x:8,y:8}});
      else if(width===790){await overlay.focus();await overlay.press("Enter");}
      else await overlay.click();
      await pause.and(p.locator(":focus")).waitFor();
      assert.equal(await overlay.count(),0);
      await p.waitForFunction(()=>!document.querySelector("audio").paused && document.querySelector("audio").currentTime>.1);
      await pause.click(); await overlay.waitFor();
      const play=button("Play hook"), glyph=play.locator('svg[aria-hidden="true"] path');
      assert.equal((await play.innerText()).trim(),"");
      const box=await play.boundingBox(), triangle=await glyph.getAttribute("d");
      assert.ok(box.width>=44 && box.height>=44 && triangle);
      if(phone)await play.tap();else{await play.focus();await play.press("Space");}
      await pause.waitFor();
      assert.notEqual(await pause.locator("svg path").getAttribute("d"),triangle);
      await p.waitForFunction(()=>document.querySelector("audio").currentTime>.1);
      if(phone)await pause.tap();else await pause.press("Enter");
      assert.equal(await play.locator("svg path").getAttribute("d"),triangle);
      assert.ok(await p.locator("audio").evaluate(el=>el.paused));
      const palette=p.getByRole("group",{name:"Palette",exact:true});
      await button("Mono palette").click();
      const swatches=await palette.getByRole("button").evaluateAll(buttons=>buttons.map(b=>{
        const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
        return {target:box(b),ring:box(b.querySelector("span")),label:box(b.querySelector("small"))};
      }));
      assert.equal(swatches.length,5);
      for(const [i,v] of swatches.entries()){
        assert.ok(v.target.width>=44 && v.target.height>=44 && v.label.x>=v.target.x-1 && v.label.right<=v.target.right+1, "Palette target or label bounds at "+width+"×"+height+" "+JSON.stringify(v));
        for(const other of swatches.slice(i+1)){
          assert.ok(other.target.top>=v.target.bottom+7 || other.target.x>=v.target.right+7,"Swatch controls crowd each other");
          assert.ok(other.ring.top>=v.ring.bottom+8 || other.ring.x>=v.ring.right+8,"Selected outlines touch");
        }
      }
      await button("Ember palette").click();await visiblePreview("color");await p.evaluate(()=>document.fonts.ready);await capture("After palette");
      await p.getByRole("radiogroup",{name:"Preview range"}).getByText("Highlight",{exact:true}).click();
      const scrub=p.getByLabel("Preview position"),start=Number(await scrub.getAttribute("min")),end=Number(await scrub.getAttribute("max"));
      assert.ok(end>start && end-start<=4.001);await button("Play highlight preview").click();
      await look(p,"Tube type");await button("Pause highlight").waitFor();assert.equal(Number(await scrub.getAttribute("min")),start);
      await button("Undo style change").click();assert.equal(await p.getByLabel("Visual style").inputValue(),"flyer");
      assert.equal(await button("Ember palette").getAttribute("aria-pressed"),"true");await button("Pause highlight").click();
      await p.getByRole("tab",{name:"Look",exact:true}).press("ArrowRight");
      assert.equal(await p.getByRole("tab",{name:"Text",exact:true}).getAttribute("aria-selected"),"true");
      const bpm=p.getByLabel("Tempo (BPM)",{exact:true});await bpm.fill("121.5");await button("Increase tempo").click();assert.equal(await bpm.inputValue(),"122.5");
      await button("Decrease tempo").click();assert.equal(await bpm.inputValue(),"121.5");await bpm.press("ArrowUp");assert.equal(await bpm.inputValue(),"122.5");
      await bpm.fill("20");assert.ok(await button("Decrease tempo").isDisabled());await bpm.fill("300");assert.ok(await button("Increase tempo").isDisabled());await bpm.fill("120.5");
      await p.getByLabel("Show key",{exact:true}).check();const key=p.getByRole("button",{name:/^Musical key /});
      await key.press("ArrowDown");const dialog=p.getByRole("dialog",{name:"Choose musical key"});await dialog.waitFor();
      assert.ok(await dialog.evaluate(el=>{
        const panel=el.closest(".studio-tools").getBoundingClientRect(), box=el.getBoundingClientRect();
        return box.height>panel.height || (box.bottom<=panel.bottom+1 && box.top>=panel.top-1);
      }),"The whole key picker should open in view when the panel has room");
      const major=dialog.getByRole("radio",{name:"Major",exact:true});
      assert.equal(await major.isChecked(),true);await major.press("ArrowRight");
      assert.ok(await dialog.getByRole("radio",{name:"Minor",exact:true}).isChecked());
      assert.equal(await dialog.locator(".key-notes button").count(),21);
      await dialog.getByRole("button",{name:"D♭ minor",exact:true}).click();
      assert.match(await key.innerText(),/D♭ minor/);await key.and(p.locator(":focus")).waitFor();
      await visiblePreview("key choice");await capture("After text");
      await key.click();await dialog.getByRole("button",{name:"D♭ minor",exact:true}).scrollIntoViewIfNeeded();await capture("Key choices");
      await p.keyboard.press("Escape");await key.and(p.locator(":focus")).waitFor();await visiblePreview("key dismissal");
      await tool(p,"Clip");const input=p.getByLabel("Hook end seconds");await input.fill("2");await input.press("Enter");await visiblePreview("trim");
      // Bad timings return to the exact field even when saving from another tab.
      await input.fill("40");await tool(p,"Export");await button("Save visualizer").click();
      await input.and(p.locator(':focus[aria-invalid="true"]')).waitFor();await input.fill("2");await input.press("Enter");
      await button("Save visualizer").click();await p.waitForURL(/recipe=/);await p.reload();await tool(p,"Text");
      assert.equal(await bpm.inputValue(),"120.5");assert.match(await key.innerText(),/D♭ minor/);
      await key.click();await button("Clear key").click();assert.match(await key.innerText(),/Choose key/);
      assert.deepEqual(errors,[]);console.log(width+"×"+height+" play, palette, four-second highlight, undo, keyboard, tempo limits, keys, invalid range and reload passed");await ctx.close();
    }
  }finally{await b.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
