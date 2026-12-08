"use client";

import { useEffect, useRef, useState } from "react";
import "./look-controls.css";
import { revisions, worldFor } from "./worlds.mjs";

const directions = [
  [
    "Stacked waveform",
    "A complete mix above a close-up of the live signal.",
    "Follow the lights along the strands or isolate a single trace.",
    "The overview follows the selected audio peaks.",
  ],
  [
    "Ink crossing a playhead",
    "A fixed needle gathers colored echoes on paper.",
    "Move the needle and watch the ink gather behind it.",
    "The live trail uses recent signal history.",
  ],
  [
    "Scan exposure",
    "The hook gradually exposes a print, band by band.",
    "Play from the beginning or reveal the whole print.",
    "The print uses the mix overview at the current playback position.",
  ],
  [
    "Ink threads",
    "Bass draws loose black threads into a knot.",
    "Adjust how tightly the lines gather.",
    "Procedural strokes on paper.",
  ],
  [
    "Orbital light",
    "A thin shell wraps a bright, fast-moving core.",
    "Turn the shell to change the angle of its internal rings.",
    "Illustrated orbit with audio-driven contours.",
  ],
  [
    "Light along a seam",
    "A bright slit opens across a dark sleeve.",
    "Choose a single beam or a spreading fan.",
    "Light is confined to the central band.",
  ],
  [
    "Fader-height camera",
    "A low view down a row of faders and illuminated meters.",
    "Slide the viewpoint across the desk.",
    "An illustrated desk with frequency bands from one mix.",
  ],
  [
    "Reflective record sleeve",
    "A record spins beneath a fixed light.",
    "Move the light or choose an image for the spinning center label.",
    "An original illustrated record with a replaceable label.",
  ],
  [
    "Type inside a CRT",
    "Lettering bends across phosphor glass.",
    "Try amber phosphor or change the screen curvature.",
    "Simulated glass and scan lines.",
  ],
  [
    "Two-ink print",
    "Two inks fill the frame, and the title is set in the dots.",
    "Move the ink boundary or try a high-contrast photo.",
    "A local image becomes a two-ink halftone.",
  ],
  [
    "Pulse into cells",
    "A grid of colored tiles breaks apart on a hit.",
    "Switch between ordered tiles and free particles.",
    "A fixed grid keeps the number of moving marks bounded.",
  ],
  [
    "Handmade moving cover",
    "Torn paper layers reveal a printed image.",
    "Add a photo and move the cutout across it.",
    "Two pre-cut masks stand in for a hand-traced shape.",
  ],
  [
    "Concert motion photo",
    "A stage light reveals a portrait in silhouette.",
    "Move the spotlight across the artist or use a photo.",
    "The default is an illustration. The light blends with an uploaded image.",
  ],
  [
    "Pocket-size 3D scene",
    "A chrome sun reflects in a low-resolution sea.",
    "Move the horizon and change the reflection.",
    "A pixel illustration with simulated depth.",
  ],
];

export const looks = directions.map(([name, description, tryIt, scope], index) => ({
  id: index + 1,
  name,
  description,
  tryIt,
  scope,
}));

const variations = {
  1: ["Woven ribbon", "Single trace", "single"],
  3: ["Expose as it plays", "Whole print", "proof"],
  6: ["Single beam", "Light fan", "fan"],
  9: ["Green phosphor", "Amber phosphor", "amber"],
  11: ["Grid", "Disperse", "disperse"],
  12: ["Torn paper", "Oval window", "oval"],
  14: ["Silk water", "Broken mirror", "broken"],
};
const sliders = [
  "",
  "Trace depth",
  "Needle position",
  "Print width",
  "Thread tension",
  "Orbit angle",
  "Beam width",
  "Camera position",
  "Light angle",
  "Glass curvature",
  "Ink boundary",
  "Cell size",
  "Cutout position",
  "Backlight",
  "Horizon height",
];

function PhotoControl({ config, patch, id }) {
  const request = useRef(0);
  const input = useRef(null);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  async function choose(e) {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    e.currentTarget.value = "";
    const token = ++request.current;
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (token !== request.current) return;
      const copy = document.createElement("canvas");
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      copy.width = Math.max(1, Math.round(image.naturalWidth * scale));
      copy.height = Math.max(1, Math.round(image.naturalHeight * scale));
      copy.getContext("2d").drawImage(image, 0, 0, copy.width, copy.height);
      setError("");
      patch({ materialImage: copy });
    } catch {
      if (token === request.current) setError("Couldn’t open that image. Try a PNG or JPEG.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <>
      <div className="look-photo">
        <input
          ref={input}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={choose}
        />
        <button type="button" onClick={() => input.current?.click()}>
          {config.materialImage
            ? "Replace image"
            : id === 8
              ? "Add label artwork"
              : id === 83
                ? "Add screen image"
                : "Add photo or artwork"}
        </button>
        {config.materialImage && (
          <button
            type="button"
            onClick={() => {
              request.current++;
              setError("");
              patch({ materialImage: null });
            }}
          >
            Remove image
          </button>
        )}
      </div>
      {error && <span role="alert">{error}</span>}
    </>
  );
}

export default function LookControls({ id, config, patch }) {
  const world = worldFor(id);
  const slider = world?.slider ?? sliders[id];
  const choices = variations[id];
  const amount = Math.round((config.gesture ?? 0.5) * 100);
  return (
    <div className="look-controls">
      {choices && (
        <div className="look-variations" role="group" aria-label="Treatment">
          {choices.slice(0, 2).map((choice, index) => (
            <button
              type="button"
              key={choice}
              aria-pressed={(config.lookMode === choices[2]) === Boolean(index)}
              onClick={() => patch({ lookMode: index ? choices[2] : "" })}
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      <label className="look-gesture">
        <span>{slider}</span>
        <output>{amount}%</output>
        <input
          type="range"
          min="0"
          max="100"
          value={amount}
          aria-label={slider}
          onChange={(e) => patch({ gesture: Number(e.target.value) / 100 })}
        />
      </label>
      {(world || revisions.includes(id)) && (
        <label className="look-gesture">
          <span>Audio response</span>
          <output>{Math.round(config.intensity * 100)}%</output>
          <input
            type="range"
            min="0"
            max="100"
            aria-label="Audio response"
            value={Math.round(config.intensity * 100)}
            onChange={(e) => patch({ intensity: Number(e.target.value) / 100 })}
          />
        </label>
      )}
      {[8, 10, 12, 13, 83].includes(id) && (
        <PhotoControl key={id} config={config} patch={patch} id={id} />
      )}
      {id === 83 && (
        <small>
          <a href="https://commons.wikimedia.org/wiki/File:Black_Ipod_5g.jpg">iPod photo by Bbatsell</a>,{" "}
          <a href="https://creativecommons.org/licenses/by/2.5/">CC BY 2.5</a>. Cut out and screen
          composited.
        </small>
      )}
    </div>
  );
}
