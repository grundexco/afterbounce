"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { audioFrames } from "../../lib/audio-response.mjs";
import { presetResponse } from "./preset-response.mjs";
import { recordingFormat } from "../../lib/export-hook";
import { clamp, downloadFile, isSource, sampleURL, stereoWidth, savePNG } from "./lab-core.mjs";

export default function useLabPlayer(canvasRef, source, patch, initialTime = 0) {
  const audioRef = useRef(null),
    graph = useRef(null),
    prepared = useRef(new Map()),
    capture = useRef(null),
    loaded = useRef(""),
    pending = useRef(null),
    intent = useRef(0),
    alive = useRef(true),
    volumeRef = useRef(0.7),
    mono = useRef(false),
    trim = useRef(1);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [duration, setDuration] = useState(20),
    [volume, setVolumeState] = useState(0.7),
    [message, setMessage] = useState(""),
    [recording, setRecording] = useState(false);
  const readGraph = useCallback((seconds) => {
    const g = graph.current;
    if (!g) return null;
    const frame = g.frame(seconds, true);
    g.l.getFloatTimeDomainData(g.left);
    g.r.getFloatTimeDomainData(g.right);
    const { bass, mid, treble } = frame.response;
    return {
      ...frame.response,
      ...g.details(frame.frequencyData, seconds, Math.max(bass, mid, treble)),
      wave: frame.timeData,
      widthEnergy: stereoWidth(g.left, g.right),
    };
  }, []);
  const ensureGraph = useCallback(async () => {
    const el = audioRef.current;
    if (!el) return null;
    if (!graph.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      let attached = false;
      try {
        const a = ctx.createAnalyser(),
          l = ctx.createAnalyser(),
          r = ctx.createAnalyser(),
          split = ctx.createChannelSplitter(2),
          gain = ctx.createGain(),
          recordBus = ctx.createMediaStreamDestination();
        l.fftSize = r.fftSize = 512;
        gain.gain.value = volumeRef.current;
        const input = ctx.createMediaElementSource(el);
        attached = true;
        const fold = ctx.createGain(),
          stereo = ctx.createGain();
        fold.channelCountMode = stereo.channelCountMode = "explicit";
        fold.channelCount = mono.current ? 1 : 2;
        stereo.channelCount = 2;
        input.connect(fold);
        fold.connect(stereo);
        const level = ctx.createGain();
        level.gain.value = trim.current;
        stereo.connect(level);
        level.connect(a);
        a.connect(gain);
        gain.connect(ctx.destination);
        a.connect(recordBus);
        stereo.connect(split);
        split.connect(l, 0);
        split.connect(r, 1);
        graph.current = {
          ctx,
          gain,
          fold,
          level,
          recordBus,
          frame: audioFrames(a),
          details: presetResponse(),
          l,
          r,
          left: new Float32Array(512),
          right: new Float32Array(512),
        };
        el.volume = 1;
      } catch (e) {
        await ctx.close().catch(() => {});
        if (attached) throw e;
        return null;
      }
    }
    if (graph.current.ctx.state !== "running") await graph.current.ctx.resume();
    return graph.current;
  }, []);
  const play = useCallback(async () => {
    const el = audioRef.current;
    if (!el) return false;
    const req = ++intent.current;
    try {
      await ensureGraph();
      if (req !== intent.current || !alive.current) return false;
      if (el.error) el.load();
      if (el.ended) el.currentTime = 0;
      await el.play();
      if (alive.current && req === intent.current && !capture.current) setMessage("");
      return true;
    } catch (e) {
      if (alive.current && req === intent.current && e.name !== "AbortError")
        setMessage("Audio could not start. Press play to try again.");
      return false;
    }
  }, [ensureGraph]);
  const pause = useCallback(() => {
    intent.current++;
    if (pending.current) pending.current.resume = false;
    audioRef.current?.pause();
  }, []);
  const seek = useCallback((seconds) => {
    const el = audioRef.current;
    if (!el) return;
    const t = clamp(Number(seconds), 0, Number.isFinite(el.duration) ? el.duration : 20);
    if (el.readyState >= 1) {
      el.currentTime = t;
    } else {
      pending.current = { ...pending.current, t };
    }
    setTime(t);
  }, []);
  // The four public excerpts total less than 6 MB. Cache only the mixes
  // requested for an edit so a network stall cannot become part of the recording.
  const prepareSources = useCallback(
    async (sources, signal) => {
      await ensureGraph();
      await Promise.all(
        [...new Set(sources)].map(async (name) => {
          if (!isSource(name) || prepared.current.has(name)) return;
          const response = await fetch(sampleURL(name), { signal });
          if (!response.ok) throw new Error("Could not prepare the mix.");
          const audio = await response.blob();
          if (!audio.size) throw new Error("Empty audio excerpt.");
          if (signal.aborted || !alive.current || prepared.current.has(name)) return;
          prepared.current.set(name, URL.createObjectURL(audio));
        }),
      );
    },
    [ensureGraph],
  );

  const applySource = useCallback(
    (s, t, resume) => {
      const el = audioRef.current;
      if (!el) return;
      const cached = prepared.current.get(s);
      if (loaded.current === s && (!cached || el.src === cached) && el.readyState >= 1 && !el.error) {
        seek(t);
        if (resume) void play();
        else pause();
        return;
      }
      ++intent.current;
      el.pause();
      loaded.current = s;
      pending.current = { t: clamp(t, 0, 20), resume };
      setTime(t);
      el.src = cached || sampleURL(s);
      el.load();
    },
    [pause, play, seek],
  );
  const switchSource = useCallback(
    (s, t = 0, resume = false) => {
      if (!isSource(s)) return;
      applySource(s, t, resume);
      patch({ source: s });
    },
    [applySource, patch],
  );
  useEffect(() => {
    if (!graph.current && audioRef.current) audioRef.current.volume = volumeRef.current;
    if (loaded.current !== source) applySource(source, loaded.current ? 0 : initialTime, false);
  }, [source, applySource, initialTime]);
  const setTrim = useCallback((v) => {
    trim.current = clamp(Number(v), 0.01, 8);
    const g = graph.current;
    if (g) g.level.gain.setTargetAtTime(trim.current, g.ctx.currentTime, 0.015);
  }, []);
  const setMono = useCallback((on) => {
    mono.current = Boolean(on);
    if (graph.current) graph.current.fold.channelCount = on ? 1 : 2;
  }, []);
  const setVolume = useCallback((v) => {
    const n = clamp(Number(v), 0, 1);
    volumeRef.current = n;
    setVolumeState(n);
    if (graph.current) graph.current.gain.gain.value = n;
    else if (audioRef.current) audioRef.current.volume = n;
  }, []);
  const exportStill = useCallback(
    async (filename = "Afterbounce study.png") => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setMessage("Preparing still…");
      try {
        await savePNG(canvas, filename);
        if (alive.current) setMessage("Still ready as PNG.");
      } catch {
        if (alive.current) setMessage("Couldn’t save the image. Try again.");
      }
    },
    [canvasRef],
  );
  const finishRecording = useCallback((cancel = false) => {
    const c = capture.current;
    if (!c) return;
    c.cancel = cancel;
    clearTimeout(c.timer);
    if (c.rec && c.rec.state !== "inactive") c.rec.stop();
  }, []);
  const recordClip = useCallback(
    async (seconds = 6, filename = "Afterbounce study", followEdit = false) => {
      const el = audioRef.current,
        can = canvasRef.current,
        format = recordingFormat();
      if (!el || !can || capture.current) return false;
      if (!format || !can.captureStream) {
        setMessage("This browser cannot record this canvas. You can still save a PNG.");
        return false;
      }
      const c = { timer: 0, rec: null, cancel: false, followEdit };
      capture.current = c;
      setRecording(true);
      setMessage("Preparing recording…");
      try {
        const g = await ensureGraph();
        if (!g || !alive.current || c.cancel) throw new Error("Audio recording is unavailable.");
        if (el.ended || el.currentTime >= el.duration - 0.12) seek(0);
        const stream = can.captureStream(24);
        c.stream = stream;
        for (const t of g.recordBus.stream.getAudioTracks()) stream.addTrack(t.clone());
        const rec = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 2400000 });
        c.rec = rec;
        const chunks = [];
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        rec.onstop = () => {
          clearTimeout(c.timer);
          stream.getTracks().forEach((t) => t.stop());
          capture.current = null;
          if (!alive.current) return;
          setRecording(false);
          if (c.cancel || !chunks.length) {
            setMessage(c.cancel ? "Recording cancelled." : "No frames were recorded.");
          } else {
            const ext = format.includes("mp4") ? "mp4" : "webm";
            downloadFile(
              new Blob(chunks, { type: format }),
              String(filename).replace(/\.(mp4|webm)$/i, "") + "." + ext,
            );
            setMessage("Clip saved. Audio and artwork are included.");
          }
        };
        rec.onerror = () => {
          c.cancel = true;
          finishRecording(true);
        };
        if (c.cancel) throw new Error("Recording cancelled.");
        rec.start(150);
        const started = await play();
        if (!started || c.cancel) {
          finishRecording(true);
          return false;
        }
        const span = clamp(Number(seconds), 0.5, 20);
        // Sequences end on the final shot's media clock. The watchdog only
        // cancels a stalled edit. Ordinary single-source clips use a fixed span.
        c.timer = followEdit
          ? setTimeout(() => finishRecording(true), (span + 10) * 1000)
          : setTimeout(() => finishRecording(), span * 1000);
        setMessage("Recording the artwork and audio…");
        return true;
      } catch (err) {
        c.stream?.getTracks().forEach((t) => t.stop());
        capture.current = null;
        if (alive.current) {
          setRecording(false);
          setMessage(err.message || "Recording is unavailable in this browser.");
        }
        return false;
      }
    },
    [canvasRef, ensureGraph, finishRecording, play, seek],
  );
  useEffect(() => {
    alive.current = true;
    const hidden = () => {
      if (document.hidden) {
        finishRecording(true);
        pause();
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      alive.current = false;
      intent.current++;
      document.removeEventListener("visibilitychange", hidden);
      finishRecording(true);
    };
  }, [finishRecording, pause]);
  useEffect(() => {
    const el = audioRef.current;
    return () => {
      el?.pause();
      graph.current?.ctx.close().catch(() => {});
      graph.current = null;
      for (const url of prepared.current.values()) URL.revokeObjectURL(url);
      prepared.current.clear();
    };
  }, []);
  const audioProps = {
    ref: audioRef,
    preload: "metadata",
    crossOrigin: "anonymous",
    onLoadedMetadata: (e) => {
      const el = e.currentTarget;
      setDuration(Number.isFinite(el.duration) ? el.duration : 20);
      const r = pending.current;
      pending.current = null;
      if (r) {
        seek(r.t);
        if (r.resume) void play();
      }
    },
    onTimeUpdate: (e) => setTime(e.currentTarget.currentTime),
    onSeeked: (e) => setTime(e.currentTarget.currentTime),
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => {
      setPlaying(false);
      if (!capture.current?.followEdit) finishRecording();
    },
    onError: () => {
      setPlaying(false);
      finishRecording(true);
      setMessage("This demo excerpt could not load. Check the connection and try again.");
    },
  };
  return {
    audioProps,
    playing,
    time,
    duration,
    play,
    pause,
    seek,
    switchSource,
    canvasRef,
    audioRef,
    volume,
    setVolume,
    setMono,
    setTrim,
    exportStill,
    recordClip,
    prepareSources,
    finishRecording,
    recording,
    cancelRecording: () => finishRecording(true),
    readGraph,
    message,
    setMessage,
  };
}
