"use client";
import { useEffect, useState } from "react";
import { artIndexFor } from "./worlds.mjs";

// Four neighboring presets share a download and one decoded image, including index previews.
const sheets = ["paint", "sleeves", "night", "places"];
const downloads = new Map();
function fetchArtwork(name) {
  if (!downloads.has(name)) {
    const image = new Image();
    image.src = "/lab-art/" + name;
    downloads.set(
      name,
      image
        .decode()
        .then(() => image)
        .catch((error) => {
          downloads.delete(name);
          throw error;
        }),
    );
  }
  return downloads.get(name);
}

export function useWorldArt(id) {
  const index = artIndexFor(id);
  const sheet = sheets[Math.floor(index / 4)];
  const name = id === 83 ? "ipod-black.jpg" : sheet && sheet + ".webp";
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!name) return;
    let active = true;
    fetchArtwork(name).then(
      (image) => {
        if (active) setResult({ name, image });
      },
      () => {
        if (active) setResult({ name, error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [name, attempt]);
  const current = name && result?.name === name ? result : null;
  return {
    image: current?.image,
    loading: Boolean(name && !current?.image),
    error: current?.error,
    retry() {
      setResult(null);
      setAttempt((n) => n + 1);
    },
  };
}
