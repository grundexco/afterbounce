"use client";

import { useEffect, useState } from "react";
import {
  appearance,
  appearanceKey,
  applyAppearance,
  lightMediaQuery,
  palettes,
} from "../../lib/appearance.mjs";

export default function Appearance() {
  const [value, setValue] = useState(appearance());
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    function read() {
      try {
        setValue(
          appearance(JSON.parse(localStorage.getItem(appearanceKey) || "null")),
        );
      } catch {
        setNotice(
          "Allow browser storage to keep these settings between visits.",
        );
      }
    }
    read();
    setReady(true);
    const changed = (event) => {
      if (!event.key || event.key === appearanceKey) read();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  function save(next) {
    const valid = appearance(next);
    setValue(valid);
    applyAppearance(valid, document.documentElement, window.matchMedia(lightMediaQuery).matches);
    try {
      localStorage.setItem(appearanceKey, JSON.stringify(valid));
      setNotice("Appearance saved on this browser.");
    } catch {
      setNotice(
        "Appearance changed for this page. Allow browser storage to keep it.",
      );
    }
  }
  return (
    <>
      <h1>Appearance</h1>
      <p className="pref-lede">
        Set the color and motion of your workspace on this device.
      </p>
      <fieldset className="mode-picker" disabled={!ready}>
        <legend>Color mode</legend>
        <div className="mode-options">
          {["Light", "Dark", "System"].map((name) => (
            <label key={name}>
              <input
                type="radio"
                name="mode"
                value={name.toLowerCase()}
                checked={value.mode === name.toLowerCase()}
                onChange={(event) => save({ ...value, mode: event.target.value })}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
        <p>System follows your device’s light or dark setting.</p>
      </fieldset>
      <fieldset className="palette-picker" disabled={!ready}>
        <legend>Studio palette</legend>
        <div className="palette-options">
          {Object.entries(palettes).map(([key, name]) => (
            <label className={"palette-choice palette-" + key} key={key}>
              <span className="palette-sample" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              <span>
                <input
                  type="radio"
                  name="palette"
                  checked={value.palette === key}
                  onChange={() => save({ ...value, palette: key })}
                />
                {name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="pref-toggle appearance-motion">
        <input
          disabled={!ready}
          type="checkbox"
          checked={value.motion === "reduce"}
          onChange={(e) =>
            save({ ...value, motion: e.target.checked ? "reduce" : "system" })
          }
        />
        <span>
          <strong>Reduce interface motion</strong>
          <small>
            Your system’s reduced motion preference is respected automatically.
          </small>
        </span>
      </label>
      <fieldset className="starting-intensity" disabled={!ready}>
        <legend>New visualizers</legend>
        <label htmlFor="new-hook-intensity">Starting intensity <strong>{Math.round(value.intensity * 100)}%</strong></label>
        <input id="new-hook-intensity" aria-label="Starting intensity" type="range" min="0" max="1" step=".05"
          value={value.intensity} onChange={e => save({ ...value, intensity: Number(e.target.value) })} />
        <p>Applies to new hooks on this browser. Saved visualizers keep their own settings.</p>
      </fieldset>
      <p className="pref-result" role="status">
        {notice}
      </p>
    </>
  );
}
