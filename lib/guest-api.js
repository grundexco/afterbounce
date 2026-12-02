"use client";

import { useEffect, useState } from "react";
import { guestAudio, guestRequest, storeGuestMix } from "./guest-library.mjs";

export async function guestApi(path, method = "GET", data) {
  if (path !== "upload" || method !== "POST") return guestRequest(path, method, data);
  const file = data.get("file");
  if (!file || typeof file.arrayBuffer !== "function") throw new Error("Choose an audio file.");
  const { scanAudioFile } = await import("./audio-scan.js");
  const waveform = await scanAudioFile(file);
  return storeGuestMix(file, Object.fromEntries(data.entries()), waveform);
}

// Only the selected mix gets a Blob URL. Release it when switching mixes or leaving the studio.
export function useGuestAudio(versionId) {
  const [entry, setEntry] = useState(null);
  useEffect(() => {
    if (!versionId) return;
    let active = true;
    let url;
    guestAudio(versionId).then((blob) => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setEntry({ versionId, url });
    }).catch((error) => {
      if (active) setEntry({ versionId, error: error.message });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [versionId]);
  return entry?.versionId === versionId ? entry : null;
}
