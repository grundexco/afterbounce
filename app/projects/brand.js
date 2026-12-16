"use client";
import { useEffect, useRef, useState } from "react";
import { drawVisualizer } from "../../lib/visualizer-renderer";
import { readyTitleFont, titleFaces } from "../../lib/visualizer-titles.mjs";
export const formats = [
  ["TikTok", "9:16", 30],
  ["Instagram Reel", "9:16", 30],
  ["Instagram Story", "9:16", 15],
  ["YouTube Short", "9:16", 60],
  ["Square post", "1:1", 30],
  ["YouTube · full track", "16:9", Infinity],
];
export const directions = [
  ["Cinema", "halation", "ember", "bodoni"],
  ["Analog", "phosphor", "sage", "barlow"],
  ["Minimal", "phase", "mono", "manrope"],
  ["Experimental", "slitscan", "ice", "barlow"],
  ["Pulse", "bars", "lime", "bricolage"],
];
export function useLogo(src) {
  const [logo, set] = useState(null);
  useEffect(() => {
    set(null);
    if (!src?.startsWith("data:image/png;base64,")) return;
    const image = new Image();
    image.onload = () => set(image);
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src]);
  return logo;
}
async function readLogo(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 4000000
  )
    throw Error("Choose a PNG, JPEG or WebP under 4 MB.");
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas"),
    scale = Math.min(1, 320 / Math.max(img.width, img.height));
  c.width = Math.max(1, img.width * scale);
  c.height = Math.max(1, img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL("image/png");
}
export function Brand({
  font,
  setFont,
  logo,
  setLogo,
  credit,
  setCredit,
  save,
  warning,
  guest,
}) {
  const [notice, say] = useState("");
  return (
    <details className="brand-tools">
      <summary>Artist kit</summary>
      <label>
        Artist name
        <input
          value={credit}
          onChange={(e) => setCredit(e.target.value)}
          maxLength={80}
        />
      </label>
      <label>
        Typeface
        <select onChange={(e) => setFont(e.target.value)} value={font}>
          <option value="">Match the look</option>
          {Object.entries(titleFaces).map(([id, v]) => (
            <option key={id} value={id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Logo
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              setLogo(await readLogo(f));
              say("");
            } catch (e) {
              say(e.message);
            }
          }}
        />
      </label>
      {logo && (
        <button className="text-link" onClick={() => setLogo("")}>
          Remove logo
        </button>
      )}
      <button
        className="soft-btn"
        onClick={() => {
          save();
          say(guest ? "Saved for this guest visit." : "Saved on this device.");
        }}
      >
        Save kit with current look &amp; color
      </button>
      <small role="status">{warning || notice}</small>
    </details>
  );
}
export function QuickPreview({ title, artist, kit, open }) {
  const canvas = useRef(null),
    logo = useLogo(kit.logo);
  useEffect(() => {
    let off = false;
    const font = kit.font || "bricolage";
    readyTitleFont(font).then(() => {
      if (off) return;
      drawVisualizer(canvas.current.getContext("2d"), {
        width: 180,
        height: 320,
        time: 1,
        settings: {
          style: kit.style || "disc",
          palette: kit.palette || "ember",
          title,
          subtitle: kit.credit ?? artist,
          edgeToEdge: true,
          font,
          brandLogo: logo,
          showTitle: true,
          film: true,
        },
      });
    });
    return () => {
      off = true;
    };
  }, [kit, title, artist, logo]);
  return (
    <button className="preview-ready" onClick={open}>
      <canvas ref={canvas} width={180} height={320} aria-hidden="true" />
      <span>
        <b>Visualizer ready · {title}</b>
        <small>Edit &amp; export video →</small>
      </span>
    </button>
  );
}
