"use client";

import { useEffect } from "react";
import { appearanceKey, applyAppearance, lightMediaQuery } from "../../lib/appearance.mjs";

export default function ThemeSync() {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia(lightMediaQuery);
    function sync() {
      let stored = null;
      try {
        stored = JSON.parse(localStorage.getItem(appearanceKey));
      } catch {
        // A browser can restrict storage or have an older unreadable value.
      }
      applyAppearance(stored, root, media.matches);
    }
    function storageChanged(event) {
      if (!event.key || event.key === appearanceKey) sync();
    }
    function systemChanged() {
      if (root.dataset.modePreference === "system")
        root.dataset.mode = media.matches ? "light" : "dark";
    }
    sync();
    window.addEventListener("storage", storageChanged);
    media.addEventListener("change", systemChanged);
    return () => {
      window.removeEventListener("storage", storageChanged);
      media.removeEventListener("change", systemChanged);
    };
  }, []);
  return null;
}
