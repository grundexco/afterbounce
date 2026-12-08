"use client";
import { useEffect, useRef, useState } from "react";
import { looks } from "./looks";
import {
  cropRegion,
  formats,
  hookWindow,
  inkFields,
  kitList,
  secondsLabel,
  snapshot,
  variation,
} from "./workflow-model.mjs";
import {
  Adjust,
  FaceChoice,
  InsetChoice,
  Swatches,
  Thumb,
  lookName,
  useLocalRows,
  useLoop,
} from "./workflow-shared";

export function Picker({ config, patch }) {
  return (
    <>
      <InsetChoice
        label="Visual style"
        caption
        items={looks.map((l) => ({ value: l.id, name: l.name }))}
        value={config.look}
        render={(o) => <Thumb config={config} look={o.value} />}
        onChange={(look) => patch({ look })}
      />
      <FaceChoice config={config} patch={patch} />
      <InsetChoice
        label="Motion"
        caption
        items={[
          { value: 0.33, name: "Restrained" },
          { value: 0.65, name: "Balanced" },
          { value: 0.95, name: "Intense" },
        ]}
        value={config.intensity < 0.5 ? 0.33 : config.intensity < 0.8 ? 0.65 : 0.95}
        render={(o) => (
          <i aria-hidden="true" className="wf-meter" style={{ "--level": 100 * o.value + "%" }} />
        )}
        onChange={(intensity) => patch({ intensity })}
      />
    </>
  );
}

export function BlindComparison({ config, patch, player }) {
  const [pair, setPair] = useState([2, 6]);
  const [choice, setChoice] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [loop, setLoop] = useLoop(player);
  function start() {
    const next = hookWindow(player.time, player.duration || 20);
    setLoop(next);
    player.seek(next.start);
    if (!player.playing) player.play();
    if (choice === null) choose(0);
  }
  function choose(i) {
    setChoice(i);
    patch({ look: pair[i] });
  }
  useEffect(() => {
    const onKey = (e) => {
      if (
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.defaultPrevented ||
        e.target.closest?.("input, textarea, [contenteditable]")
      )
        return;
      const key = e.key.toLowerCase();
      if (key === "a" || key === "b") {
        e.preventDefault();
        const index = key === "b" ? 1 : 0;
        setChoice(index);
        patch({ look: pair[index] });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pair, patch]);
  function shuffle() {
    const first = 1 + Math.floor(Math.random() * 14);
    const next = [first, 1 + ((first + Math.floor(Math.random() * 13)) % 14)];
    setPair(next);
    setRevealed(false);
    setChoice(0);
    patch({ look: next[0] });
  }
  return (
    <>
      <button type="button" className="wf-primary" onClick={() => (loop ? setLoop(null) : start())}>
        {loop
          ? "End loop · " + secondsLabel(loop.start) + " – " + secondsLabel(loop.end)
          : "Loop four seconds here"}
      </button>
      <div className="wf-pair" role="group" aria-label="Blind comparison">
        {pair.map((look, i) => (
          <button
            key={i}
            type="button"
            aria-keyshortcuts={i ? "B" : "A"}
            aria-pressed={choice === i && config.look === look}
            onClick={() => choose(i)}
          >
            <strong>{i ? "B" : "A"}</strong>
            {revealed && lookName(look)}
          </button>
        ))}
      </div>
      <div className="wf-row">
        <button type="button" onClick={() => setRevealed(!revealed)}>
          {revealed ? "Hide names" : "Reveal names"}
        </button>
        <button type="button" onClick={shuffle}>
          New pair
        </button>
      </div>
      <details>
        <summary>Match ink and type</summary>
        <Swatches config={config} patch={patch} />
        <FaceChoice config={config} patch={patch} />
      </details>
    </>
  );
}

const validArtist = (row) =>
  typeof row.artist === "string" && Number.isInteger(row.look) && row.look >= 1 && row.look <= 14;
export function ApplyKit({ patch }) {
  const [kits] = useLocalRows("artist-kits", validArtist);
  if (!kits.length) return null;
  return (
    <div className="wf-row" role="group" aria-label="Saved artist kits">
      {kits.map((kit) => (
        <button
          key={kit.artist}
          type="button"
          onClick={() =>
            patch({ artist: kit.artist, ...snapshot(kit, ["accent", "paper", "font", "intensity"]) })
          }
        >
          Apply {kit.artist}
        </button>
      ))}
    </div>
  );
}
export function Kit({ config, patch }) {
  const [kits, save, warning] = useLocalRows("artist-kits", validArtist);
  const [notice, setNotice] = useState("");
  const name = (config.artist || "").trim();
  const exists = kits.find((k) => k.artist.toLowerCase() === name.toLowerCase());
  return (
    <>
      <label>
        Artist
        <input
          type="text"
          value={config.artist || ""}
          maxLength={90}
          onChange={(e) => patch({ artist: e.target.value })}
        />
      </label>
      <Swatches config={config} patch={patch} />
      <FaceChoice config={config} patch={patch} />
      <Adjust
        label="Motion intensity"
        value={config.intensity}
        onChange={(intensity) => patch({ intensity })}
      />
      <button
        type="button"
        className="wf-primary"
        disabled={!name}
        onClick={() => {
          save(kitList(kits, name, config));
          setNotice("Saved " + name + ".");
        }}
      >
        {exists ? "Update artist kit" : "Save artist kit"}
      </button>
      {kits.map((kit) => (
        <div className="wf-row" key={kit.artist}>
          <button
            type="button"
            onClick={() => {
              patch({ artist: kit.artist, ...snapshot(kit, inkFields) });
              setNotice("Applied " + kit.artist + ".");
            }}
          >
            <i className="wf-dot" style={{ backgroundColor: kit.accent || "currentColor" }} />
            Apply {kit.artist}
          </button>
          <button
            type="button"
            onClick={() => {
              save(kits.filter((k) => k !== kit));
              setNotice("Removed " + kit.artist + ".");
            }}
            aria-label={"Remove kit for " + kit.artist}
          >
            Remove
          </button>
        </div>
      ))}
      <small role="status">{warning || notice}</small>
    </>
  );
}

export function Variations({ config, patch }) {
  const [locks, setLocks] = useState(["look"]);
  const [step, setStep] = useState(0);
  const [undo, setUndo] = useState([]);
  const available = [
    ["look", "Composition"],
    ["accent", "Ink"],
    ["font", "Type"],
    ["intensity", "Motion"],
  ];
  function choose(change) {
    setUndo((list) => [...list.slice(-11), snapshot(config, inkFields)]);
    patch(change);
  }
  return (
    <>
      <span>Keep fixed</span>
      <div className="wf-grid">
        {available.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={locks.includes(key)}
            onClick={() =>
              setLocks(locks.includes(key) ? locks.filter((k) => k !== key) : [...locks, key])
            }
          >
            {label}
          </button>
        ))}
      </div>
      {locks.length === available.length ? (
        <small>Unlock a setting to try another treatment.</small>
      ) : (
        <>
          <div className="wf-grid">
            {[0, 1, 2].map((n) => {
              const change = variation(config, locks, step + n);
              return (
                <button type="button" key={n} onClick={() => choose(change)}>
                  <Thumb config={{ ...config, ...change }} />
                  Take {n + 1}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setStep(step + 1)}>
            Next variations
          </button>
        </>
      )}
      <button
        type="button"
        disabled={!undo.length}
        onClick={() => {
          patch(undo.at(-1));
          setUndo(undo.slice(0, -1));
        }}
      >
        Undo variation
      </button>
    </>
  );
}

const destinations = [
  ["Vertical teaser", 1, "9:16", 0.75],
  ["Moving sleeve", 8, "1:1", 0.46],
  ["Before and after", 6, "9:16", 0.54],
  ["Projector loop", 5, "16:9", 0.71],
];
export function Destinations({ config, patch, selectIdea }) {
  return (
    <>
      {destinations.map(([name, look, aspect, intensity]) => (
        <button
          className="wf-wide"
          key={name}
          type="button"
          aria-pressed={config.look === look && config.aspect === aspect}
          onClick={() => patch({ look, aspect, intensity })}
        >
          <Thumb config={{ ...config, intensity }} look={look} aspect={aspect} />
          <span>
            {name}
            <small>
              {aspect} · {lookName(look)}
            </small>
          </span>
        </button>
      ))}
      {config.look === 6 && config.aspect === "9:16" && (
        <button type="button" onClick={() => selectIdea(31)}>
          Set the two edit points
        </button>
      )}
    </>
  );
}

export function PhoneCheck({ config, patch, player }) {
  return (
    <>
      <button
        type="button"
        aria-pressed={Boolean(config.safeGuides)}
        onClick={() => patch({ safeGuides: !config.safeGuides })}
      >
        {config.safeGuides ? "Hide guides" : "Show safe areas"}
      </button>
      <div className="wf-grid" role="group" aria-label="Artwork frame">
        {formats.map((f) => (
          <button
            key={f.aspect}
            type="button"
            aria-pressed={config.aspect === f.aspect}
            onClick={() => patch({ aspect: f.aspect })}
          >
            {f.aspect}
          </button>
        ))}
      </div>
      <label>
        Test the longest credit
        <input
          value={config.artist || ""}
          maxLength={90}
          onChange={(e) => patch({ artist: e.target.value })}
        />
      </label>
      <label>
        Track title
        <input
          value={config.title || ""}
          maxLength={100}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <Adjust label="Focal position" value={config.gesture} onChange={(gesture) => patch({ gesture })} />
      <button
        type="button"
        onClick={() => {
          player.pause();
          player.seek(7);
        }}
      >
        Inspect a peak at 0:07
      </button>
    </>
  );
}

export function Material({ config, patch }) {
  const [image, setImage] = useState(null);
  const [crop, setCrop] = useState({ x: 0.5, y: 0.5, zoom: 1 });
  const [error, setError] = useState("");
  const view = useRef(null);
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  async function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const turn = ++request.current;
    if (!/^image\/(?:png|jpeg|webp)$/.test(file.type) || file.size > 16 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WebP up to 16 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const next = new Image();
      next.src = url;
      await next.decode();
      if (request.current !== turn) return;
      if (next.width * next.height > 48e6) throw Error();
      setImage(next);
      setCrop({ x: 0.5, y: 0.5, zoom: 1 });
      setError("");
    } catch {
      if (turn === request.current)
        setError("Could not read this photo. Try a smaller JPG, PNG or WebP.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  useEffect(() => {
    if (!image) return;
    const { x, y, size } = cropRegion(image.width, image.height, crop.x, crop.y, crop.zoom);
    const c = view.current;
    c.getContext("2d").drawImage(image, x, y, size, size, 0, 0, c.width, c.height);
  }, [crop, image]);
  function apply(look) {
    const bitmap = document.createElement("canvas");
    bitmap.width = bitmap.height = 640;
    bitmap.getContext("2d").drawImage(view.current, 0, 0);
    patch({ look, materialImage: bitmap });
  }
  return (
    <>
      <label className="wf-file">
        Choose a texture photo
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} />
      </label>
      {error && <small role="alert">{error}</small>}
      {image && (
        <>
          <div className="wf-crop">
            <canvas ref={view} width="640" height="640" aria-label="Material crop" />
            <div>
              <Adjust
                label="Zoom"
                min={1}
                max={4}
                value={crop.zoom}
                format={(n) => n.toFixed(1) + "×"}
                onChange={(zoom) => setCrop({ ...crop, zoom })}
              />
              <Adjust label="Left to right" value={crop.x} onChange={(x) => setCrop({ ...crop, x })} />
              <Adjust label="Top to bottom" value={crop.y} onChange={(y) => setCrop({ ...crop, y })} />
            </div>
          </div>
          <div className="wf-grid">
            {[
              [12, "Moving cover"],
              [8, "Record label"],
              [10, "Two-ink print"],
            ].map(([id, name]) => (
              <button type="button" key={id} onClick={() => apply(id)}>
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {(image || config.materialImage) && (
        <button
          type="button"
          onClick={() => {
            request.current++;
            setImage(null);
            patch({ materialImage: null });
          }}
        >
          Clear material
        </button>
      )}
    </>
  );
}
