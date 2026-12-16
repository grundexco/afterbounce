"use client";
import { useEffect, useRef, useState } from "react";

// One media element owns playback. Seek only once the incoming source is ready.
// A generation prevents late play promises from changing a newer selection.
export function useDeck(source, gain = 1, initial = 0, onEnd) {
  const ref = useRef(null),
    cue = useRef(initial),
    resume = useRef(false),
    generation = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [time, setTime] = useState(initial);
  const [error, setError] = useState("");
  const [volume, setVolume] = useState(0.85);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    if (ref.current)
      ref.current.volume = Math.max(0, Math.min(1, volume * gain));
  }, [volume, gain, source]);
  function failed() {
    resume.current = false;
    setPlaying(false);
    setLoading(false);
    setError("Couldn’t load this mix. Press play to retry.");
  }
  function play() {
    const el = ref.current;
    if (!el || !el.getAttribute("src")) return;
    setError("");
    resume.current = true;
    const ticket = ++generation.current;
    if (el.error) {
      cue.current = time;
      el.load();
    }
    setLoading(true);
    el.play().catch((e) => {
      if (ticket === generation.current && e.name !== "AbortError") failed();
    });
  }
  function pause() {
    resume.current = false;
    generation.current++;
    const el = ref.current;
    if (el && !el.paused && !el.seeking && cue.current === null)
      setTime(el.currentTime);
    el?.pause();
    setPlaying(false);
    setLoading(false);
  }
  function seek(t) {
    const el = ref.current;
    const at = Math.max(0, Number(t) || 0);
    if (el?.readyState && Number.isFinite(el.duration)) {
      const target = Math.min(at, el.duration);
      // Dragging all the way to the end is a seek, not a request to skip.
      if (target === el.duration && resume.current) pause();
      // WebKit can acknowledge a seek at HAVE_METADATA, then reset it to
      // zero when decoding the first frame. Verify the cue again at canplay.
      cue.current = el.readyState < 3 ? target : null;
      if (Math.abs(el.currentTime - target) > 0.001) el.currentTime = target;
    } else {
      cue.current = at;
      if (el?.getAttribute("src")) el.currentTime = at;
    }
    setTime(at);
  }
  function prepare(at = ref.current?.currentTime ?? 0, auto = resume.current) {
    generation.current++;
    cue.current = at;
    resume.current = auto;
    setTime(at);
    setPlaying(false);
    setError("");
    setLoading(auto);
  }
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!source) {
      el.removeAttribute("src");
      el.load();
      return;
    }
    if (el.getAttribute("src")?.split("#")[0] !== source) {
      el.src = source + (cue.current ? "#t=" + cue.current : "");
      if (cue.current) el.currentTime = cue.current;
      if (resume.current) play();
    }
  }, [source]);
  const props = {
    ref,
    preload: "metadata",
    // WebKit can stop at HAVE_METADATA while a paused source is loading.
    // Apply a scrub made during that gap even when canplay never fires.
    onLoadedMetadata: (e) => {
      if (cue.current != null && Number.isFinite(e.currentTarget.duration))
        seek(Math.min(cue.current, e.currentTarget.duration));
    },
    onCanPlay: (e) => {
      if (cue.current != null)
        seek(Math.min(cue.current, e.currentTarget.duration));
    },
    onTimeUpdate: (e) => {
      // WebKit can report a transient zero during a paused source change.
      // Keep the explicit cue until the new source is actually playing.
      if (
        cue.current === null &&
        !e.currentTarget.paused &&
        !e.currentTarget.seeking
      )
        setTime(e.currentTarget.currentTime);
    },
    onPlaying: () => {
      setPlaying(true);
      setLoading(false);
    },
    onPause: (e) => {
      if (e.currentTarget.paused) setPlaying(false);
    },
    onError: () => {
      if (ref.current?.getAttribute("src")) failed();
    },
    onEnded: () => {
      // Dragging to the right edge of a paused waveform also fires ended.
      // Advance only after playback, never after a paused seek.
      const wasPlaying = resume.current;
      resume.current = false;
      setPlaying(false);
      if (ref.current) setTime(ref.current.currentTime);
      if (wasPlaying) onEnd?.();
    },
  };
  return {
    props,
    ready,
    playing,
    loading,
    error,
    time,
    volume,
    setVolume,
    play,
    pause,
    seek,
    prepare,
    position: () =>
      cue.current ??
      (ref.current && !ref.current.paused && !ref.current.seeking
        ? ref.current.currentTime
        : time),
    toggle: () => (resume.current ? pause() : play()),
  };
}
