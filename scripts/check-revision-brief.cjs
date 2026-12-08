// Run against a disposable AFTERBOUNCE_DATA_DIR. The producer uses the local adapter.
const {chromium} = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const {createSampleProject} = require("./check-project-order.cjs");
const {audioDigest} = require("./check-mix-approval.cjs");
const btn = (p, name) => p.getByRole("button", {name, exact:true});
async function check(base, dir) {
  if (new URL(base).hostname !== "127.0.0.1") throw Error("Use an isolated loopback workspace.");
  const browser = await chromium.launch();
  try {
    const owner = await browser.newPage({viewport:{width:1160,height:820}});
    const listener = await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors = [];
    for (const page of [owner,listener]) page.on("pageerror", e => errors.push(e.message));
    const capture = async (page,file) => {
      if (dir) await page.screenshot({path:path.join(dir,file+".png"),animations:"disabled"});
    };
    await owner.goto(base);
    await createSampleProject(owner,"Mix review " + randomUUID().slice(0,5),["Night Signal"]);
    await btn(owner,"Open track Night Signal").click();
    const original = new URL(owner.url()).searchParams.get("mix");
    await btn(owner,"Share track").press("Enter");
    const d = owner.getByRole("dialog");
    await d.getByLabel("Track link access").selectOption("link");
    await btn(d,"Create listening link").click();
    const link = d.getByRole("link",{name:"Open listening room"});
    await link.waitFor();
    const url = new URL(await link.getAttribute("href"),base);
    assert.equal(url.search,"");
    await btn(d,"Close dialog").click();
    await listener.goto(url.href);
    await listener.getByLabel("Playback position").fill("3");
    await btn(listener,"Note at 0:03").click();
    const author=listener.getByRole("textbox",{name:"Your name"});
    await author.fill("Artist");
    const msg="Lift the kick into the downbeat.";
    await listener.getByRole("textbox",{name:"Comment"}).fill(msg);
    await btn(listener,"Post note").click();
    await listener.locator(".comment").filter({hasText:msg}).waitFor();
    const firstHash = await audioDigest(listener.locator("audio"));
    await btn(owner,"Upload revision").click();
    await btn(d,"Use sample revision").click();
    await btn(d,"Save new mix").click();
    await d.waitFor({state:"hidden"});
    const second = new URL(owner.url()).searchParams.get("mix");
    assert.notEqual(second,original);
    // This artist still has A loaded. Posting later must still refer to A.
    const late="Leave the tail on the first print.";
    await listener.getByRole("textbox",{name:"Comment"}).fill(late);
    await btn(listener,"Post note").click();
    await listener.locator(".comment").filter({hasText:late}).waitFor();
    const fresh = await browser.newPage({viewport:{width:1160,height:820}});
    await fresh.goto(url.href);
    await btn(fresh,"Play").click();
    await fresh.waitForFunction(id => {
      const a=document.querySelector("audio");
      return a && !a.paused && a.currentTime>.3 && new URL(a.currentSrc).pathname.endsWith("/"+id);
    },second);
    assert.notEqual(await audioDigest(fresh.locator("audio")),firstHash);
    await btn(fresh,"Pause").click();
    assert.equal(await fresh.locator(".comment").count(),0);
    assert.equal(await btn(fresh,"Revision brief").count(),0);
    await capture(fresh,"03-listener-after");
    const hist = fresh.getByRole("group",{name:"Mix history"});
    await hist.getByRole("button",{name:/Drum arrangement/}).press("Enter");
    await fresh.locator(".comment").filter({hasText:late}).waitFor();
    assert.equal(await audioDigest(fresh.locator("audio")),firstHash);
    await owner.reload();
    await btn(owner,"Track tools").press("Enter");
    await d.getByRole("link",{name:/Workspace appearance/}).waitFor();
    await owner.keyboard.press("Escape");
    assert.ok(await btn(owner,"Track tools").evaluate(e=>e===document.activeElement));
    await btn(owner,"Revision brief").press("Enter");
    await btn(d,"Download checklist").waitFor();
    assert.equal(await btn(d,"Download checklist").isEnabled(),false);
    await d.getByLabel("Source recording").selectOption(original);
    await d.getByText(msg,{exact:false}).waitFor();
    for (const [name, pattern] of [["Download checklist",/Mix 1 · Drum arrangement\n2 open notes/],["Export Audacity labels",/3\.000000\t3\.000000\tArtist — Lift the kick/]]) {
      const pending = owner.waitForEvent("download");
      await btn(d,name).click();
      const download = await pending;
      assert.match(download.suggestedFilename(),/Night-Signal-mix-1/);
      assert.match(await fs.readFile(await download.path(),"utf8"),pattern);
    }
    await capture(owner,"04-revision-brief");
    await owner.setViewportSize({width:320,height:640});
    assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await d.getByRole("button",{name:new RegExp(msg)}).press("Enter");
    await d.waitFor({state:"hidden"});
    await owner.waitForFunction(id=>new URL(location.href).searchParams.get("mix")===id,original);
    await owner.locator(".timestamp:focus").waitFor();
    assert.equal(await owner.locator(".timestamp:focus").getAttribute("aria-label"),"Play note at 0:03");
    assert.ok(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await fresh.setViewportSize({width:320,height:640});
    await fresh.evaluate(()=>scrollTo(0,0));
    assert.ok(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await capture(fresh,"05-phone-listening-room");
    assert.deepEqual(errors,[]);
    console.log("Passed project → A → stable share → artist notes before/after B → fresh B playback; A/B audio hashes, brief downloads, empty state, keyboard focus and 320px overflow.");
    console.log("Local producer entry",owner.url());
  } finally { await browser.close(); }
}
check(process.argv[2] || "http://127.0.0.1:3267",process.argv[3]).catch(e=>{console.error(e);process.exitCode=1});
