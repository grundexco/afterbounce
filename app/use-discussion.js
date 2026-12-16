"use client";
import { useEffect, useRef } from "react";
import { createBrowserSupabase } from "../lib/supabase/browser";
import { hasPublicConfig } from "../lib/supabase/config";
// The signal never contains a note, listener, URL or credential. Every reader
// rechecks access through its original endpoint. Polling recovers missed signals.
export default function useDiscussion(id, refresh) {
  const state = useRef(null),
    read = useRef(refresh);
  useEffect(() => {
    read.current = refresh;
  });
  useEffect(() => {
    if (!id) return;
    let live = true,
      local,
      remote,
      client,
      timer,
      connected = false;
    const invalidate = () => {
      if (!live || document.hidden || timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (live) Promise.resolve(read.current()).catch(() => {});
      }, 250);
    };
    async function start() {
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode("ab:comments:" + id),
      );
      if (!live) return;
      const topic =
        "notes-" +
        Array.from(new Uint8Array(bytes), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("");
      if (typeof BroadcastChannel === "function") {
        local = new BroadcastChannel(topic);
        local.onmessage = invalidate;
      }
      if (hasPublicConfig()) {
        client = createBrowserSupabase();
        remote = client.channel(topic, {
          config: { broadcast: { self: false } },
        });
        remote
          .on("broadcast", { event: "changed" }, invalidate)
          .subscribe((status) => {
            connected = status === "SUBSCRIBED";
          });
      }
    }
    state.current = () => {
      local?.postMessage(1);
      if (connected)
        remote
          .send({ type: "broadcast", event: "changed", payload: {} })
          .catch(() => {});
    };
    start().catch(() => {});
    return () => {
      state.current = null;
      live = false;
      clearTimeout(timer);
      local?.close();
      if (remote) client.removeChannel(remote).catch(() => {});
    };
  }, [id]);
  return () => state.current?.();
}
