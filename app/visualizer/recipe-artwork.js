"use client";

import { memo, useEffect, useRef, useState } from "react";
import { frameSizes } from "../../lib/export-hook";
import { readyTitleFont } from "../../lib/visualizer-titles.mjs";
import { drawVisualizer } from "../../lib/visualizer-renderer";

// Freeze the same composition the studio shows when paused. The stored peaks
// locate a moment in this hook without decoding audio or assuming a spectrum.
function posterTime({ start, end }, { duration, peaks }) {
  let time = (start + end) / 2;
  if (!peaks?.length || !(duration > 0)) return time;
  const bucket = duration / peaks.length;
  const first = Math.max(0, Math.floor(start / bucket));
  const last = Math.min(peaks.length, Math.ceil(end / bucket));
  let strongest = 0;
  for (let i = first; i < last; i++) {
    if (peaks[i] > strongest) {
      strongest = peaks[i];
      time = (Math.max(start, i * bucket) + Math.min(end, (i + 1) * bucket)) / 2;
    }
  }
  return time;
}

function RecipeArtwork({ recipe, mix }) {
  const slot = useRef(null);
  const canvas = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "80px 0px",
    });
    observer.observe(slot.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const element = canvas.current;
    const [width, height] = frameSizes[recipe.settings?.aspect] || frameSizes["9:16"];
    // One bounded bitmap serves both the compact row and the wider contact sheet.
    const pixels = 208 * Math.min(window.devicePixelRatio || 1, 2);
    const scale = pixels / Math.max(width, height);
    element.width = Math.round(width * scale);
    element.height = Math.round(height * scale);
    const ctx = element.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(element.width / width, 0, 0, element.height / height, 0, 0);
    const time = posterTime(recipe, mix);
    let disposed=false;
    readyTitleFont(recipe.settings?.font).then(() => { if (!disposed) drawVisualizer(ctx, {
      width, height, time, settings: recipe.settings,
      progress: (time - recipe.start) / (recipe.end - recipe.start || 1),
    }); });
    return () => { disposed=true; };
  }, [visible, recipe, mix]);

  return <span className="recipe-artwork" ref={slot} aria-hidden="true">
    {visible && <canvas ref={canvas} />}
  </span>;
}

// Polling replaces object identities. A recording's peaks are immutable and
// each persisted visualizer edit advances its revision.
export default memo(RecipeArtwork, (previous, next) => {
  if (previous.mix.id !== next.mix.id || previous.recipe.id !== next.recipe.id) return false;
  const a = previous.recipe, b = next.recipe;
  if (a === b || (a.revision != null && a.revision === b.revision)) return true;
  return a.start === b.start && a.end === b.end &&
    JSON.stringify(a.settings) === JSON.stringify(b.settings);
});
