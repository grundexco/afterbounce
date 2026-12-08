import { test } from "node:test";
import assert from "node:assert/strict";
import { visualizerStyles } from "../lib/visualizer-styles.mjs";
import { drawVisualizer, PALETTES } from "../lib/visualizer-renderer.js";

// Capture drawing commands without browser, graphics, or audio dependencies.
class Gradient {
  stops = [];
  addColorStop(offset, color) {
    assert.ok(Number.isFinite(offset) && offset >= 0 && offset <= 1);
    this.stops.push([offset, color]);
  }
}
function canvas() {
  const calls = [];
  const ctx = {
    calls,
    font: "10px sans-serif",
    createLinearGradient() { return new Gradient(); },
    createRadialGradient() { return new Gradient(); },
    measureText(text) {
      const size = Number(this.font.match(/([\d.]+)px/)?.[1] || 10);
      return { width: String(text).length * size * 0.55 };
    },
  };
  for (const name of [
    "translate",
    "scale",
    "transform",
    "save",
    "restore",
    "clearRect",
    "fillRect",
    "beginPath",
    "rect",
    "clip",
    "fill",
    "moveTo",
    "lineTo",
    "stroke",
    "arc",
    "closePath",
    "fillText",
  ]) {
    ctx[name] = (...args) => {
      for (const value of args)
        if (typeof value === "number")
          assert.ok(
            Number.isFinite(value),
            name + " received non-finite geometry",
          );
      calls.push([
        name,
        ...args,
        ctx.font,
        ctx.globalAlpha,
        ctx.fillStyle,
        ctx.strokeStyle,
        ctx.lineWidth,
      ]);
    };
  }
  return ctx;
}
function frame(style, loud = false, size = [360, 640], extra = {}) {
  const ctx = canvas();
  drawVisualizer(ctx, {
    width: size[0],
    height: size[1],
    time: 1.5,
    progress: 0.35,
    frequencyData: new Uint8Array(128).fill(loud ? 180 : 0),
    timeData: Uint8Array.from({ length: 128 }, (_, i) =>
      loud ? 128 + Math.round(Math.sin(i / 4) * 80) : 128,
    ),
    settings: {
      style,
      title: "Afterbounce sound study",
      subtitle: "Original mix",
      ...extra,
    },
  });
  return ctx.calls;
}

test("all visual styles are deterministic and react to actual audio samples", () => {
  for (const style of Object.keys(visualizerStyles)) {
    assert.deepEqual(frame(style, true), frame(style, true));
    assert.notDeepEqual(frame(style, false), frame(style, true));
  }
});

test("every palette and aspect renders finite geometry and restores the context", () => {
  for (const palette of Object.keys(PALETTES))
    for (const size of [
      [360, 640],
      [400, 400],
      [640, 360],
    ]) {
      for (const style of Object.keys(visualizerStyles)) {
        const calls = frame(style, true, size, { palette });
        assert.equal(calls[0][0], "save");
        assert.equal(calls.at(-1)[0], "restore");
        const text = calls.filter((c) => c[0] === "fillText");
        assert.ok(
          text.every(
            (c) => c[2] >= 0 && c[2] <= size[0] && c[3] >= 0 && c[3] <= size[1],
          ),
        );
      }
    }
});

test("long titles stay within the canvas and remain separated from subtitles", () => {
  for (const size of [
    [360, 640],
    [400, 400],
    [640, 360],
  ]) {
    const calls = frame("orbit", false, size, {
      title:
        "A very long title about an unforgettable sound and the next version of that sound",
      subtitle: "Subtitle",
    });
    const text = calls.filter((c) => c[0] === "fillText").slice(2);
    for (let i = 1; i < text.length; i++)
      assert.ok(text[i][3] - text[i - 1][3] >= size[0] * 0.015);
    assert.ok(text.every((c) => c[3] < size[1]));
  }
});

test("empty audio and invalid dimensions are safe; hidden titles do not leak", () => {
  const ctx = canvas();
  drawVisualizer(ctx, { width: 0, height: 640 });
  assert.equal(ctx.calls.length, 0);
  drawVisualizer(ctx, {
    width: 360,
    height: 640,
    time: NaN,
    progress: Infinity,
    settings: {
      intensity: NaN,
      style: "unknown",
      palette: "unknown",
      showTitle: false,
      title: "Hidden private title",
    },
  });
  assert.ok(ctx.calls.length > 0);
  assert.ok(
    !ctx.calls.some(
      (c) => c[0] === "fillText" && c[1] === "Hidden private title",
    ),
  );
});

for (const style of ["halation", "slitscan", "filings", "soapfilm", "cymatics", "dyefront", "phosphor"]) {
  test(`${style} responds to each band and the waveform while zero intensity holds the image still`, () => {
    const silence = new Uint8Array(128), flat = new Uint8Array(128).fill(128);
    function exposure(frequencyData, timeData = flat, intensity = 0.7, time = 0) {
      const ctx = canvas();
      drawVisualizer(ctx, { width: 160, height: 96, artOnly: true, frequencyData, timeData, time,
        settings: { style, intensity } });
      return ctx.calls;
    }
    const neutral = exposure(silence);
    for (const [start, end] of [[0, 7], [7, 40], [40, 128]]) {
      const spectrum = silence.slice();
      spectrum.fill(200, start, end);
      assert.notDeepEqual(exposure(spectrum), neutral);
    }
    const waveform = Uint8Array.from(flat, (_, i) => 128 + 70 * Math.sin(i / 4));
    assert.notDeepEqual(exposure(silence, waveform), neutral);
    assert.deepEqual(exposure(silence, flat, 0), exposure(silence.map(() => 220), waveform, 0, 12));
  });
}

test("edge-to-edge keeps optional track credits and legacy posters retain their printed frame", () => {
  const titles = options => frame("phosphor", true, [360, 640], options)
    .filter(call => call[0] === "fillText").map(call => call[1]);
  assert.deepEqual(titles({}), titles({ edgeToEdge: false }));
  assert.ok(titles({}).includes("AFTERBOUNCE"));
  assert.deepEqual(titles({ edgeToEdge: true }), ["Afterbounce sound study", "Original mix"]);
  assert.deepEqual(titles({ edgeToEdge: true, showTitle: false }), []);
});

test("each short-form look has its own safe portrait anchor and selected face", () => {
  const positions = new Set();
  for (const style of Object.keys(visualizerStyles)) {
    const calls=frame(style, true, [360,640], { font:"newsreader", edgeToEdge:true });
    const i=calls.findIndex(c=>c[0]==="fillText" && c[1].toLowerCase().includes("afterbounce"));
    assert.ok(i>=0, style);
    assert.match(calls[i].find(v=>typeof v==="string" && v.includes("px")),/AB Bodoni/);
    const anchor=calls.slice(0,i).findLast(c=>c[0]==="translate");
    assert.ok(anchor[1]>=360*.08 && anchor[1]<=360*.80 && anchor[2]>=640*.15 && anchor[2]<=640*.72, style);
    positions.add(anchor[1].toFixed(1)+"/"+anchor[2].toFixed(1));
  }
  assert.equal(positions.size,Object.keys(visualizerStyles).length);
});

test("musical details render independently from titles using the same ink and position in exported frames",()=>{
  const meta={showBpm:true,bpm:92,showKey:true,key:"G minor"};
  const labels=options=>frame("dyefront",true,[360,640],{...options,edgeToEdge:true,font:"syne",musicInfo:meta}).filter(c=>c[0]==="fillText").map(c=>c[1]);
  assert.deepEqual(labels({showTitle:false}),["92 BPM   /   G minor"]);
  assert.ok(labels({}).includes("92 BPM   /   G minor"));
});

test("credits and musical details inherit the chosen face with every character present",()=>{
  const musicInfo={showBpm:true,bpm:61,showKey:true,key:"F♯ minor"};
  for (const [font,family] of Object.entries({bricolage:"AB Bricolage",manrope:"AB Manrope",bodoni:"AB Bodoni",barlow:"AB Barlow"})){
    for(const size of [[360,640],[400,400],[640,360]]){
      const title="MIDNIGHT WAVES ".repeat(5).trim();
      const subtitle="Michelangelo ".repeat(7).trim();
      const text=frame("flyer",true,size,{title,subtitle,font,musicInfo,edgeToEdge:true}).filter(c=>c[0]==="fillText");
      assert.deepEqual(text.map(c=>c[1]).join("").replace(/\s/g,""),("61 BPM / F♯ minor"+title+subtitle).replace(/\s/g,""));
      assert.ok(text.every(c=>c.some(v=>typeof v==="string" && v.includes(family))),font);
    }
  }
});
test("long unbroken artist names remain complete on a legacy poster as well as a new cover",()=>{
  const credit="W".repeat(100);
  for(const font of [undefined,"bricolage","bodoni"]) {
    const text=frame("orbit",true,[360,640],{font,subtitle:credit,title:"",edgeToEdge:true}).filter(c=>c[0]==="fillText");
    assert.equal(text.map(c=>c[1]).join(""),credit);
  }
});
