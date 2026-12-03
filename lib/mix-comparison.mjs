// Waveform previews are normalized separately per mix. Compare the original PCM
// channel energies so opposite-phase stereo channels cannot cancel each other.
async function measureLevel(context, source, signal) {
  const response = await fetch(source.url, { signal, credentials: "same-origin", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("Audio unavailable");
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  const buffer = await context.decodeAudioData(bytes);
  let energy = 0;
  let lastYield = performance.now();
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let start = 0; start < samples.length; start += 131072) {
      signal.throwIfAborted();
      const end = Math.min(samples.length, start + 131072);
      for (let i = start; i < end; i++) energy += samples[i] * samples[i];
      if (performance.now() - lastYield > 12) {
        await new Promise(resolve => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
  }
  return Math.sqrt(energy / (buffer.length * buffer.numberOfChannels));
}

export function comparisonGains(levelA, levelB) {
  if (![levelA, levelB].every(level => Number.isFinite(level) && level > 0.0000001)) return null;
  const target = Math.min(levelA, levelB);
  return { gainA: target / levelA, gainB: target / levelB };
}

const clampTime = (time, end) => Math.max(0, Math.min(end, Number.isFinite(time) ? time : 0));

// A comparison lives only as long as its dialog. The original workspace player
// and note selection never change as the producer auditions either side.
export function createMixComparison(audio, { a, b, initialTime = 0, volume = 1, onChange }) {
  const pair = { a, b };
  const levels = new Map();
  let state = {
    side: "a", time: clampTime(initialTime, a.duration), playing: false, loading: false,
    matched: false, matchState: "off", gainA: 1, gainB: 1, matchMessage: "", message: "",
  };
  let pendingTime = state.time;
  let playRequest = 0;
  let disposed = false;
  let measureRequest;
  let measuring = Promise.resolve();
  let context;
  let input;
  let gain;

  audio.crossOrigin = "anonymous";
  audio.preload = "none";
  audio.volume = Math.max(0, Math.min(1, volume));

  const active = () => pair[state.side];
  const duration = () => audio.readyState && Number.isFinite(audio.duration)
    ? Math.min(active().duration, audio.duration) : active().duration;
  const position = () => clampTime(pendingTime ?? audio.currentTime, duration());

  function update(changes) {
    if (disposed) return;
    state = { ...state, ...changes };
    onChange(state);
  }

  function applyGain(smooth = false) {
    if (!gain) return;
    const value = state.side === "a" ? state.gainA : state.gainB;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    if (smooth && state.playing) gain.gain.setTargetAtTime(value, now, 0.008);
    else gain.gain.setValueAtTime(value, now);
  }

  function resetMatch() {
    measureRequest?.abort();
    update({ matched: false, matchState: "off", matchMessage: "", gainA: 1, gainB: 1 });
    applyGain(true);
  }

  function play() {
    const request = ++playRequest;
    if (position() >= duration()) pendingTime = 0;
    const start = position();
    update({ playing: true, loading: true, time: start, message: "" });
    // Call play during the gesture and supply a media fragment before metadata
    // arrives. This also cues the first audible sample on iOS WebKit.
    if (!audio.readyState || !audio.hasAttribute("src")) {
      const url = active().url + (start > 0 ? "#t=" + start : "");
      if (audio.getAttribute("src") !== url) audio.src = url;
      audio.currentTime = start;
    } else if (pendingTime !== null) {
      audio.currentTime = start;
      pendingTime = null;
    }
    if (gain && context.state === "suspended") context.resume().catch(() => {});
    audio.play().catch(error => {
      if (disposed || request !== playRequest || error.name === "AbortError") return;
      update({ playing: false, loading: false, message: error.name === "NotAllowedError"
        ? "Audio ready. Press play to listen." : "Couldn’t play this mix. Try again." });
    });
  }

  function seek(seconds) {
    const time = clampTime(seconds, duration());
    pendingTime = time;
    if (audio.readyState) {
      audio.currentTime = time;
      pendingTime = null;
    } else if (state.playing && time < duration()) {
      play();
    }
    update({ time });
    if (time >= duration()) {
      ++playRequest;
      audio.pause();
      update({ playing: false, loading: false });
    }
  }

  function select(side, source) {
    const time = position();
    const continuePlaying = state.playing;
    ++playRequest;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    if (source) pair[side] = source;
    pendingTime = clampTime(time, pair[side].duration);
    update({ side, time: pendingTime, playing: false, loading: false, message: "" });
    applyGain();
    if (continuePlaying && time < pair[side].duration) play();
  }

  const events = {
    loadedmetadata() {
      if (pendingTime === null || !audio.readyState) return;
      const time = position();
      if (Math.abs(audio.currentTime - time) > 0.001) audio.currentTime = time;
      pendingTime = null;
      update({ time });
    },
    timeupdate() { if (pendingTime === null) update({ time: position() }); },
    playing() { if (!audio.paused) update({ playing: true, loading: false, message: "" }); },
    waiting() { if (state.playing) update({ loading: true }); },
    pause() { if (audio.paused && audio.readyState) update({ playing: false, loading: false, time: position() }); },
    ended() { if (audio.ended) update({ playing: false, loading: false, time: duration() }); },
    error() {
      if (!audio.error) return;
      pendingTime = position();
      audio.removeAttribute("src");
      audio.load();
      update({ playing: false, loading: false, message: "Couldn’t load this mix. Press play to retry." });
    },
  };
  for (const [event, handler] of Object.entries(events)) audio.addEventListener(event, handler);

  async function level(source, signal) {
    if (!levels.has(source.id)) {
      const rms = await measureLevel(context, source, signal);
      signal.throwIfAborted();
      levels.set(source.id, rms);
    }
    return levels.get(source.id);
  }

  function setMatching(enabled) {
    resetMatch();
    if (!enabled || disposed) return;
    const request = new AbortController();
    measureRequest = request;
    update({ matched: true, matchState: "measuring" });
    // Resume during the gesture while the originals still play at normal volume.
    // Queue decodes: even repeated toggles can hold at most one decoded mix.
    let resumed;
    try {
      context ??= new AudioContext();
      resumed = context.resume();
    } catch {
      resumed = Promise.reject(new Error("Web Audio unavailable"));
    }
    const match = async () => {
      await resumed;
      const { signal } = request;
      signal.throwIfAborted();
      const levelA = await level(pair.a, signal);
      const levelB = await level(pair.b, signal);
      signal.throwIfAborted();
      const gains = comparisonGains(levelA, levelB);
      if (!gains) {
        update({ matched: false, matchState: "unavailable", matchMessage: "One mix is silent or too quiet to measure." });
        return;
      }
      if (!gain) {
        input = context.createMediaElementSource(audio);
        const output = context.createGain();
        output.connect(context.destination);
        input.connect(output);
        gain = output;
      }
      update({ ...gains, matched: true, matchState: "ready" });
      applyGain(true);
    };
    // Attach a rejection handler immediately even if a previous decode is pending.
    resumed.catch(() => {});
    measuring = measuring.then(match).catch(() => {
      if (request.signal.aborted) return;
      update({ matched: false, gainA: 1, gainB: 1, matchState: "unavailable",
        matchMessage: "Couldn’t match these levels. You can still compare at original levels." });
      applyGain(true);
    });
  }

  onChange(state);
  return {
    switchTo(side) { if (side !== state.side && pair[side]) select(side); },
    setB(source) {
      if (source.id === pair.b.id && source.url === pair.b.url) return;
      resetMatch();
      if (state.side === "b") select("b", source);
      else pair.b = source;
    },
    seek,
    togglePlay() {
      if (!state.playing) return play();
      ++playRequest;
      audio.pause();
      update({ playing: false, loading: false, time: position() });
    },
    setMatching,
    dispose() {
      disposed = true;
      measureRequest?.abort();
      ++playRequest;
      for (const [event, handler] of Object.entries(events)) audio.removeEventListener(event, handler);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      input?.disconnect();
      gain?.disconnect();
      if (context && context.state !== "closed") context.close().catch(() => {});
      levels.clear();
    },
  };
}
