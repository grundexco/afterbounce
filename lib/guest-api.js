"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { guestAudio, guestRequest, sampleWorkspaceAudio, storeGuestMix } from "./guest-library.mjs";

import { clearGuestProfile } from "./producer-profile.mjs";

const changeKey = "afterbounce.guest.lastChange";
export const SampleWorkspace = createContext(false);

export function useGuestAudioReader() {
  return useContext(SampleWorkspace) ? sampleWorkspaceAudio : guestAudio;
}

export function watchGuestLibrary(refresh) {
  const changed = (event) => {
    if (event.key === changeKey || event.key === null) refresh();
  };
  const visible = () => {
    if (!document.hidden) refresh();
  };
  window.addEventListener("storage", changed);
  document.addEventListener("visibilitychange", visible);
  return () => {
    window.removeEventListener("storage", changed);
    document.removeEventListener("visibilitychange", visible);
  };
}

export async function guestApi(path, method = "GET", data) {
  let value;
  if (path === "upload" && method === "POST") {
    const file = data.get("file");
    if (!file || typeof file.arrayBuffer !== "function")
      throw new Error("Choose an audio file.");
    const { scanAudioFile } = await import("./audio-scan.js");
    const waveform = await scanAudioFile(file);
    value = await storeGuestMix(
      file,
      Object.fromEntries(data.entries()),
      waveform,
    );
  } else {
    value = await guestRequest(path, method, data);
  }
  if (path === "library" && method === "DELETE") {
    try {
      clearGuestProfile(window.localStorage);
    } catch {
      throw new Error(
        "Guest audio was cleared. Allow browser storage and clear the workspace again to finish clearing the profile draft.",
      );
    }
  }
  if (method !== "GET") {
    try {
      // Other tabs only receive a change signal. Audio and track names stay in IndexedDB.
      window.localStorage.setItem(changeKey, crypto.randomUUID());
    } catch {
      // Other windows will still refresh when they regain visibility.
    }
  }
  return value;
}

// Only the selected mix gets a Blob URL. Release it when switching mixes or leaving the studio.
export function useGuestAudio(versionId) {
  const readAudio = useGuestAudioReader();
  const [entry, setEntry] = useState(null);
  useEffect(() => {
    if (!versionId) return;
    let active = true;
    let url;
    readAudio(versionId)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setEntry({ versionId, url });
      })
      .catch((error) => {
        if (active) setEntry({ versionId, error: error.message });
      });
    return () => {
      active = false;
      // Returning to this mix must wait for its new object URL.
      setEntry(null);
      if (url) URL.revokeObjectURL(url);
    };
  }, [versionId, readAudio]);
  return entry?.versionId === versionId ? entry : null;
}
