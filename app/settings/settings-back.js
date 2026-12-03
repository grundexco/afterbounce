"use client";

import { useEffect, useState } from "react";
import { readSettingsReturn } from "../../lib/settings-return.mjs";

export default function SettingsBack({ owner, token }) {
  const [place, setPlace] = useState(null);
  useEffect(() => {
    setPlace(readSettingsReturn(owner, token));
  }, [owner, token]);

  const root = owner === "guest" ? "/try" : "/";
  const target = place?.track ? "mix" : place?.project ? "project" :
    place?.view === "review" ? "Needs review" : place?.view === "shared" ? "shared tracks" : "library";
  return (
    <a className="preferences-back" href={root + (token ? "?resume=" + token : "")}>
      ← Back to {target}
    </a>
  );
}
