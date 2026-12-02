"use client";

import { useEffect, useState } from "react";
import {
  guestProfileKey,
  localProfileKey,
  photoChangeChannel,
} from "../../lib/producer-profile.mjs";
import { profileImage } from "../../lib/profile-image.mjs";
import { readAccountPhoto } from "./photo";

export function useWorkspacePhoto(owner) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    if (!owner) return;
    const browserKey =
      owner === "guest"
        ? guestProfileKey
        : owner === "local"
          ? localProfileKey
          : null;
    let sequence = 0;
    let updates;
    async function refresh() {
      const request = ++sequence;
      let source = null;
      try {
        if (browserKey) {
          const profile = JSON.parse(localStorage.getItem(browserKey));
          source = profileImage(profile?.avatar_image ?? null, "avatar");
        } else {
          source = await readAccountPhoto(owner);
        }
      } catch {
        // Keep initials when the photo or storage is unavailable.
      }
      if (request === sequence) setPhoto({ owner, source });
    }
    function storageChanged(event) {
      if (event.key === browserKey || event.key === null) refresh();
    }
    function restored(event) {
      if (event.persisted) refresh();
    }
    if (browserKey) window.addEventListener("storage", storageChanged);
    else if (typeof BroadcastChannel !== "undefined") {
      try {
        updates = new BroadcastChannel(photoChangeChannel);
        updates.onmessage = (event) => {
          if (event.data === owner) refresh();
        };
      } catch {
        // The workspace also loads the current photo on each visit.
      }
    }
    refresh();
    window.addEventListener("pageshow", restored);
    return () => {
      sequence++;
      updates?.close();
      window.removeEventListener("storage", storageChanged);
      window.removeEventListener("pageshow", restored);
    };
  }, [owner]);
  return photo?.owner === owner ? photo.source : null;
}
