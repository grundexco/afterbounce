import assert from "node:assert/strict";
import { test } from "node:test";
import { bindDevicePlayback } from "../lib/device-playback.mjs";

function fixture(t) {
  const handlers = new Map();
  const session = {
    metadata: null,
    playbackState: "none",
    setActionHandler(action, handler) {
      if (action === "seekbackward") throw new DOMException("Unsupported", "NotSupportedError");
      if (handler) handlers.set(action, handler);
      else handlers.delete(action);
    },
    setPositionState(state) { this.position = state; },
  };
  t.mock.getter(globalThis, "navigator", () => ({ mediaSession: session }));
  const audio = Object.assign(new EventTarget(), {
    duration: 20, currentTime: 1, playbackRate: 1, paused: true,
    isConnected: true, played: { length: 0 },
    play() {
      this.paused = false;
      this.played.length = 1;
      this.dispatchEvent(new Event("playing"));
    },
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event("pause"));
    },
  });
  const bind = () => bindDevicePlayback(audio, { title: "Relay", mix: "Rough", play: el => el.play() });
  return { session, audio, handlers, bind };
}

test("device controls follow the playing source through pause, seek and disposal", (t) => {
  const { session, audio, handlers, bind } = fixture(t);
  const dispose = bind();
  assert.equal(handlers.size, 0);
  audio.play();
  assert.equal(session.playbackState, "playing");
  const resume = handlers.get("play");
  handlers.get("pause")();
  assert.equal(session.playbackState, "paused");
  handlers.get("seekto")({ seekTime: 100 });
  assert.equal(audio.currentTime, audio.duration);
  handlers.get("seekto")({ seekTime: -5 });
  handlers.get("seekforward")({ seekOffset: 2.5 });
  audio.dispatchEvent(new Event("seeked"));
  assert.deepEqual(session.position, { duration: 20, playbackRate: 1, position: 2.5 });
  resume();
  assert.equal(audio.paused, false);
  dispose();
  assert.equal(session.playbackState, "none");
  assert.equal(session.position, undefined);
  assert.equal(handlers.size, 0);
  audio.pause();
  resume();
  assert.equal(audio.paused, true);
});

test("ending or emptying the mix relinquishes the session, and a replay reacquires it", (t) => {
  const { session, audio, handlers, bind } = fixture(t);
  const dispose = bind();
  for (const event of ["ended", "emptied", "error"]) {
    audio.play();
    assert.equal(handlers.size, 4);
    audio.dispatchEvent(new Event(event));
    assert.equal(handlers.size, 0);
    assert.equal(session.playbackState, "none");
  }
  dispose();
});
