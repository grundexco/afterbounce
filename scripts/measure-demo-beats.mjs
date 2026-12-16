// Regenerate the 160-bar overviews without shipping audio files for every take.
import { writeFileSync } from "node:fs";
import { sketches } from "../lib/demo-catalog.mjs";
import { bounceSketch } from "../lib/demo-beats.mjs";
const overviews = sketches.map((song, i) =>
  song.takes.map((_, v) => bounceSketch(i, v).peaks.map((n) => +n.toFixed(4))),
);
writeFileSync(
  new URL("../lib/demo-peaks.json", import.meta.url),
  JSON.stringify(overviews) + "\n",
);
