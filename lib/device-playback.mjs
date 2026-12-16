// A session follows one mounted audio element. Keep it available during a
// pause for headphone resume, and relinquish it when the source goes away.
export function bindDevicePlayback(audio, { title, mix, play, pause: pauseDeck, skip }) {
  const session = navigator.mediaSession;
  if (!session || typeof session.setActionHandler !== "function") return;

  let active = false;
  const registered = [];
  function seek(position) {
    if (Number.isFinite(position) && Number.isFinite(audio.duration)) {
      audio.currentTime = Math.min(audio.duration, Math.max(0, position));
    }
  }
  const actions = {
    play: () => play(audio),
    pause: () => pauseDeck ? pauseDeck() : audio.pause(),
    ...(skip ? {previoustrack:()=>skip(-1),nexttrack:()=>skip(1)} : {}),
    seekbackward: ({ seekOffset }) => seek(audio.currentTime - (seekOffset ?? 10)),
    seekforward: ({ seekOffset }) => seek(audio.currentTime + (seekOffset ?? 10)),
    seekto: ({ seekTime }) => seek(seekTime),
  };

  function updatePosition() {
    const { duration, currentTime, playbackRate } = audio;
    if (!active || !Number.isFinite(duration) || duration <= 0 || !playbackRate) return;
    session.setPositionState?.({
      duration, playbackRate, position: Math.min(duration, Math.max(0, currentTime)),
    });
  }
  function activate() {
    if (!active) {
      active = true;
      if (typeof MediaMetadata === "function") {
        session.metadata = new MediaMetadata({ title, album: mix });
      }
      for (const [action, handle] of Object.entries(actions)) {
        try {
          session.setActionHandler(action, (details) => {
            if (active && audio.isConnected) handle(details);
          });
          registered.push(action);
        } catch {
          // Some browsers implement only a subset of the transport actions.
        }
      }
    }
    session.playbackState = audio.paused ? "paused" : "playing";
    updatePosition();
  }
  function pause() {
    if (active) {
      session.playbackState = "paused";
      updatePosition();
    }
  }
  function release() {
    if (!active) return;
    active = false;
    for (const action of registered) session.setActionHandler(action, null);
    registered.length = 0;
    session.metadata = null;
    session.playbackState = "none";
    session.setPositionState?.();
  }

  const events = {
    playing: activate, pause, seeked: updatePosition, ratechange: updatePosition,
    durationchange: updatePosition, ended: release, emptied: release, error: release,
  };
  const page = audio.ownerDocument?.defaultView;
  page?.addEventListener("pagehide", release);
  for (const [event, handle] of Object.entries(events)) audio.addEventListener(event, handle);
  // Metadata edits can rebind a mix that has already been played and paused.
  if (audio.played.length && !audio.ended && !audio.error) activate();
  return () => {
    page?.removeEventListener("pagehide", release);
    for (const [event, handle] of Object.entries(events)) audio.removeEventListener(event, handle);
    release();
  };
}
