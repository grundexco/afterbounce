import { readFileSync, appendFileSync } from "node:fs";
import path from "node:path";
import { addAudio, library, DATA_DIR } from "../lib/store.mjs";
const [source, title, bpm = "", tags = "", musical_key = ""] =
  process.argv.slice(2);
if (!source || !title)
  throw new Error(
    'Usage: node scripts/import-audio.mjs /absolute/audio/path "Track title" [bpm] [tags] [key]',
  );
if (library().some((t) => t.title === title)) {
  console.log("Already imported: " + title);
  process.exit(0);
}
const track = addAudio({
  bytes: readFileSync(source),
  filename: path.basename(source),
  title,
  bpm,
  tags,
  musical_key,
  label: "Original mix",
});
// Import provenance is private local state, never part of the application repository.
appendFileSync(
  path.join(DATA_DIR, "imports.jsonl"),
  JSON.stringify({
    trackId: track.id,
    source,
    importedAt: new Date().toISOString(),
    metadataSource: "User file name; no automatic BPM/key estimate",
  }) + "\n",
  { mode: 0o600 },
);
console.log(
  "Imported: " +
    track.title +
    " (" +
    Math.round(track.versions[0].duration) +
    " seconds)",
);
