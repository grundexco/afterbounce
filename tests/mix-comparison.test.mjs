import assert from "node:assert/strict";
import test from "node:test";
import { comparisonGains, createMixComparison } from "../lib/mix-comparison.mjs";

const a = { id: "a", url: "/audio/a", duration: 12 };
const b = { id: "b", url: "/audio/b", duration: 8 };

function fixture(options = {}) {
  const audio = Object.assign(new EventTarget(), {
    currentTime: 0, duration: NaN, readyState: 0, paused: true, src: "",
    getAttribute(name) { return this[name] || null; },
    hasAttribute(name) { return !!this[name]; },
    removeAttribute(name) { this[name] = ""; },
    load() { this.currentTime = 0; this.readyState = 0; this.duration = NaN; },
    pause() { this.paused = true; this.dispatchEvent(new Event("pause")); },
    play() { this.paused = false; return Promise.resolve(); },
    ready(duration) {
      this.readyState = 4;
      this.duration = duration;
      this.dispatchEvent(new Event("loadedmetadata"));
      if (!this.paused) this.dispatchEvent(new Event("playing"));
    },
  });
  let state;
  const controller = createMixComparison(audio, { a, b, initialTime: 3.37, volume: 0.75,
    ...options, onChange: value => { state = value; } });
  return { audio, controller, state: () => state };
}

test("paused audition and switching preserve the playhead without loading either source", () => {
  const { audio, controller, state } = fixture();
  assert.equal(audio.hasAttribute("src"), false);
  assert.equal(audio.volume, .75);
  assert.equal(state().time, 3.37);
  controller.switchTo("b");
  assert.equal(state().time, 3.37);
  assert.equal(audio.hasAttribute("src"), false);
  controller.togglePlay();
  assert.equal(audio.src, "/audio/b#t=3.37");
  controller.seek(4.52);
  assert.equal(audio.src, "/audio/b#t=4.52");
  controller.switchTo("a");
  assert.equal(audio.src, "/audio/a#t=4.52");
  audio.ready(12);
  assert.equal(audio.currentTime, 4.52);
  assert.equal(state().playing, true);
  audio.currentTime = 5.34;
  controller.switchTo("b");
  assert.equal(audio.src, "/audio/b#t=5.34");
  controller.togglePlay();
  audio.ready(8);
  assert.equal(state().playing, false);
  assert.equal(audio.currentTime, 5.34);
  controller.dispose();
  assert.equal(audio.src, "");
});

test("a shorter recording ends paused and can be replayed from zero", () => {
  const { audio, controller, state } = fixture();
  controller.togglePlay();
  audio.ready(12);
  audio.currentTime = 10;
  controller.switchTo("b");
  assert.equal(state().time, 8);
  assert.equal(state().playing, false);
  assert.equal(audio.hasAttribute("src"), false);
  controller.togglePlay();
  assert.equal(audio.src, b.url);
  assert.equal(audio.currentTime, 0);
  controller.dispose();
});

test("a timeline cue starts on the active recording and its last frame stays paused", () => {
  const { audio, controller, state } = fixture();
  controller.switchTo("b");
  controller.playFrom(b.duration);
  assert.equal(state().time, b.duration);
  assert.equal(audio.hasAttribute("src"), false);
  controller.playFrom(3.27);
  assert.equal(audio.src, "/audio/b#t=3.27");
  audio.ready(b.duration);
  assert.equal(audio.currentTime, 3.27);
  controller.playFrom(1.81);
  assert.equal(state().playing, true);
  assert.equal(audio.currentTime, 1.81);
  controller.playFrom(b.duration);
  assert.equal(audio.paused, true);
  assert.equal(audio.currentTime, b.duration);
  controller.dispose();
});

test("hook comparison auditions only the chosen interval on each pinned recording", () => {
  const range = { start: 7.25, end: 9.375 };
  const { audio, controller, state } = fixture({ range, initialTime: undefined });
  assert.equal(state().time, range.start);
  controller.switchTo("b");
  assert.equal(audio.hasAttribute("src"), false);
  controller.togglePlay();
  assert.equal(audio.src, "/audio/b#t=7.25,8");
  audio.ready(8);
  audio.currentTime = 7.625;
  controller.switchTo("a");
  assert.equal(audio.src, "/audio/a#t=7.625,9.375");
  audio.ready(12);
  assert.equal(audio.currentTime, 7.625);
  audio.currentTime = 8.5;
  controller.switchTo("b");
  assert.equal(audio.src, "/audio/b#t=7.25,8");
  audio.ready(8);
  assert.equal(audio.currentTime, 7.25);
  controller.seek(3);
  assert.equal(audio.currentTime, 7.25);
  controller.seek(11);
  assert.equal(audio.currentTime, 8);
  assert.equal(state().playing, false);
  controller.togglePlay();
  assert.equal(audio.currentTime, 7.25);
  controller.dispose();
});

test("a fractional hook ends on its exact cue even between native time updates", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { audio, controller, state } = fixture({ range: { start: 0.125, end: 0.375 }, initialTime: 0.125 });
  controller.togglePlay();
  audio.ready(12);
  audio.currentTime = 0.3754;
  t.mock.timers.tick(250);
  assert.equal(audio.paused, true);
  assert.equal(audio.currentTime, 0.375);
  assert.equal(state().time, 0.375);
  controller.togglePlay();
  assert.equal(audio.currentTime, 0.125);
  controller.pause();
  // A late native play notification must respect explicit pause.
  audio.paused = false;
  audio.dispatchEvent(new Event("playing"));
  assert.equal(audio.paused, true);
  assert.equal(state().playing, false);
  controller.dispose();
  t.mock.timers.tick(1000);
});

test("a stopped clock rounded down to microseconds replays the fractional hook", () => {
  const end = 187424 / 44100;
  const { audio, controller, state } = fixture({ range: { start: 1.5, end }, initialTime: 4.05 });
  controller.togglePlay();
  audio.ready(12);
  // The native fragment has stopped. The actual clock loses a fraction of a microsecond.
  audio.currentTime = Math.floor(end * 1e6) / 1e6;
  audio.pause();
  assert.equal(state().time, end);
  controller.togglePlay();
  assert.equal(audio.currentTime, 1.5);
  assert.equal(state().playing, true);
  // A pause even one audio sample earlier still resumes where the listener left it.
  controller.seek(end - 1 / 44100);
  controller.pause();
  controller.togglePlay();
  assert.equal(audio.currentTime, end - 1 / 44100);
  controller.dispose();
});

test("pause snapshots the native cue and intent before the clock settles", () => {
  const { audio, controller } = fixture({ range: { start: 1.5, end: 4 }, initialTime: 2 });
  controller.togglePlay();
  audio.ready(12);
  audio.currentTime = 3.652;
  const pause = audio.pause.bind(audio);
  audio.pause = () => { audio.currentTime += 0.006; pause(); };
  assert.deepEqual(controller.pause(), { time: 3.652, playing: true });
  assert.deepEqual(controller.pause(), { time: 3.658, playing: false });
  controller.dispose();
});

test("a comparison side ending before the hook stays silent", () => {
  const { audio, controller, state } = fixture({ range: { start: 9.25, end: 10 } });
  controller.togglePlay();
  audio.ready(12);
  controller.switchTo("b");
  controller.togglePlay();
  assert.equal(audio.hasAttribute("src"), false);
  assert.equal(state().playing, false);
  controller.switchTo("a");
  assert.equal(state().time, 9.25);
  assert.equal(state().playing, false);
  controller.dispose();
});

test("changing sides and pausing before metadata ignores a superseded play failure", async () => {
  const { audio, controller, state } = fixture({ range: { start: 1, end: 2 }, initialTime: 1.625 });
  const failures = [];
  audio.play = function () {
    this.paused = false;
    return new Promise((_, reject) => failures.push(reject));
  };
  controller.togglePlay();
  controller.switchTo("b");
  controller.switchTo("a");
  controller.pause();
  for (const reject of failures) reject(new Error("Old request failed"));
  audio.ready(12);
  await Promise.resolve();
  assert.equal(audio.src, "/audio/a#t=1.625,2");
  assert.equal(audio.currentTime, 1.625);
  assert.equal(state().playing, false);
  assert.equal(state().message, "");
  controller.dispose();
});

test("level matching attenuates the louder mix and rejects silent or invalid signals", () => {
  assert.deepEqual(comparisonGains(.1, .4), { gainA: 1, gainB: .25 });
  assert.deepEqual(comparisonGains(.4, .1), { gainA: .25, gainB: 1 });
  assert.deepEqual(comparisonGains(.3, .3), { gainA: 1, gainB: 1 });
  for (const level of [0, NaN, Infinity, -1, 1e-9])
    assert.equal(comparisonGains(.1, level), null);
});

function mockAnalysis(t, decode) {
  const log = { reads: [], output: [], disconnected: 0, closed: 0 };
  const old = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  class FakeContext {
    currentTime = 1;
    state = "running";
    resume() { return Promise.resolve(); }
    close() { log.closed++; return Promise.resolve(); }
    decodeAudioData(bytes) { return decode(new Uint8Array(bytes)[0]); }
    createGain() {
      return {
        connect() {}, disconnect() { log.disconnected++; },
        gain: { cancelScheduledValues() {}, setTargetAtTime: v => log.output.push(v), setValueAtTime: v => log.output.push(v) },
      };
    }
    createMediaElementSource() { return { connect() {}, disconnect() { log.disconnected++; } }; }
  }
  Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: FakeContext });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "AudioContext", old);
    else delete globalThis.AudioContext;
  });
  t.mock.method(globalThis, "fetch", async url => {
    log.reads.push(url);
    return new Response(new Uint8Array([url === a.url ? 1 : 2]));
  });
  return log;
}

function stereo(amplitude) {
  return { numberOfChannels: 2, length: 4,
    getChannelData(channel) { return new Float32Array(4).fill(channel ? -amplitude : amplitude); } };
}

const settled = () => new Promise(resolve => setImmediate(resolve));

test("opposite-phase stereo is measured from both channels; switching applies the new side's gain", async t => {
  const log = mockAnalysis(t, value => stereo(value === 1 ? .4 : .1));
  const { controller, state } = fixture();
  assert.deepEqual(log.reads, []);
  controller.setMatching(true);
  assert.equal(state().matchState, "measuring");
  await settled();
  assert.equal(state().matchState, "ready");
  assert.deepEqual(log.reads, [a.url, b.url]);
  assert.equal(log.output.at(-1), .25);
  controller.switchTo("b");
  assert.equal(log.output.at(-1), 1);
  controller.switchTo("a");
  assert.equal(log.output.at(-1), .25);
  controller.setMatching(false);
  assert.equal(log.output.at(-1), 1);
  controller.setMatching(true);
  await settled();
  assert.equal(log.reads.length, 2);
  controller.dispose();
  assert.equal(log.disconnected, 2);
  assert.equal(log.closed, 1);
});

test("abandoned analysis cannot change a new pair or leave a half-matched output", async t => {
  let finish;
  const log = mockAnalysis(t, () => new Promise(resolve => { finish = resolve; }));
  const { controller, state } = fixture();
  controller.setMatching(true);
  await settled();
  controller.setB({ id: "replacement", url: "/audio/replacement", duration: 12 });
  finish(stereo(.25));
  await settled();
  assert.equal(state().matchState, "off");
  assert.deepEqual(log.reads, [a.url]);
  assert.deepEqual(log.output, []);
  controller.dispose();
});

test("unreadable recordings leave original playback available", async t => {
  mockAnalysis(t, () => Promise.reject(new Error("Unsupported codec")));
  const { audio, controller, state } = fixture();
  controller.setMatching(true);
  await settled();
  assert.equal(state().matchState, "unavailable");
  assert.equal(state().matched, false);
  assert.equal(state().gainA, 1);
  controller.togglePlay();
  audio.ready(a.duration);
  assert.equal(state().playing, true);
  controller.dispose();
});
