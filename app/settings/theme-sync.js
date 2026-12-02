"use client";

import { useEffect } from "react";
import { appearanceKey, applyAppearance } from "../../lib/appearance.mjs";

export default function ThemeSync() {
  useEffect(() => {
    function sync(event) {
      if (event.key && event.key !== appearanceKey) return;
      try {
        applyAppearance(
          JSON.parse(localStorage.getItem(appearanceKey) || "null"),
          document.documentElement,
        );
      } catch {
        applyAppearance(null, document.documentElement);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return null;
}
