"use client";
import { useEffect, useState } from "react";
import {
  stages,
  takeOf,
  matches,
  libraryUsage,
  restoreIndex,
  backupIndex,
} from "../../lib/studio-index.mjs";

export function useDevice(key, initial) {
  const [value, set] = useState(initial),
    [warning, warn] = useState("");
  useEffect(() => {
    if (key)
      try {
        const raw = localStorage.getItem(key);
        if (raw) set(JSON.parse(raw));
      } catch {
        warn("Device storage unavailable. Changes last for this visit.");
      }
  }, [key]);
  function save(next) {
    set(next);
    if (key)
      try {
        localStorage.setItem(key, JSON.stringify(next));
        warn("");
      } catch {
        warn("Storage full. Changes last for this visit.");
      }
  }
  return [value, save, warning];
}
function audioSize(bytes) {
  return bytes < 1048576
    ? Math.ceil(bytes / 1024) + " KB"
    : (bytes / 1048576).toFixed(1) + " MB";
}
function saveFile(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function pack(list, all, items, groups) {
  const { zipSync, strToU8 } = await import("fflate");
  const files = {};
  let bytes = 0;
  const manifest = backupIndex(list, items, groups);
  for (const t of list) {
    const record = { id: t.id, title: t.title, tags: t.tags, versions: [] };
    manifest.tracks.push(record);
    for (const v of all ? t.versions : [takeOf(t)]) {
      const response = await fetch(v.url || "/api/audio/" + v.id + "?");
      if (!response.ok) throw new Error("Could not read " + t.title);
      const content = new Uint8Array(await response.arrayBuffer());
      bytes += content.length;
      if (bytes > 210000000)
        throw new Error("Select a smaller batch, up to 200 MB.");
      const file =
        Object.keys(files).length +
        1 +
        "-" +
        (v.filename || t.title + ".wav").replace(/[^a-z0-9 ._-]/gi, "_");
      files[file] = content;
      record.versions.push({
        id: v.id,
        file,
        label: v.label,
        bpm: v.bpm,
        key: v.musical_key,
        change: v.change_note,
        comments: v.comments,
      });
    }
  }
  if (all) files["library.json"] = strToU8(JSON.stringify(manifest, null, 2));
  saveFile(
    new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }),
    all ? "afterbounce-backup.zip" : "afterbounce-tracks.zip",
  );
}
export default function Organizer({
  tracks,
  groups,
  api,
  reload,
  query,
  setQuery,
  items,
  update,
  visit,
  guest,
  share,
}) {
  const [selected, select] = useState([]),
    [filter, setFilter] = useState(""),
    [bin, show] = useState(""),
    [action, act] = useState("stage"),
    [busy, setBusy] = useState(false),
    [status, say] = useState(""),
    [undo, setUndo] = useState(null);
  const usage = libraryUsage(tracks);
  const group = (t) => groups.find((g) => g.track_ids.includes(t.id));
  const list = tracks.filter(
    (t) =>
      (items[t.id]?.bin || "") === bin &&
      (!filter || items[t.id]?.collection === filter) &&
      matches(t, group(t), items[t.id], query),
  );
  const chosen = list.filter((t) => selected.includes(t.id));
  const collections = [
    ...new Set(
      Object.values(items)
        .map((r) => r.collection)
        .filter(Boolean),
    ),
  ];
  const size = (t) => t.versions.reduce((s, v) => s + (v.size || 0), 0);
  const options = {
    stage: "Set status",
    collection: "Add to collection",
    people: "Collaborator",
    genre: "Genre",
    tag: "Add tag",
    move: "Move to project",
    download: "Download active mixes",
    backup: "Back up all versions",
    archive: "Archive",
    trash: "Move to trash",
    restore: "Restore",
  };
  const local = [
    "collection",
    "stage",
    "people",
    "genre",
    "archive",
    "trash",
    "restore",
  ].includes(action);
  async function apply(e) {
    e.preventDefault();
    if (!chosen.length || busy) return;
    const value = String(
      new FormData(e.currentTarget).get("value") || "",
    ).trim();
    if (
      action === "move" &&
      !confirm(
        "Move these tracks? This changes what existing project links can play.",
      )
    )
      return;
    setBusy(true);
    say("");
    setUndo(null);
    let done = 0;
    try {
      if (local) {
        const next = { ...items };
        for (const { id } of chosen)
          next[id] = {
            ...items[id],
            ...(["archive", "trash", "restore"].includes(action)
              ? { bin: action === "restore" ? "" : action }
              : { [action]: value }),
          };
        update(next);
        setUndo(items);
      } else if (action === "download" || action === "backup")
        await pack(chosen, action === "backup", items, groups);
      else {
        for (const t of chosen) {
          if (action === "tag")
            await api("tracks/" + t.id, "PATCH", {
              tags: [
                ...new Set([
                  ...(t.tags || "")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                  value,
                ]),
              ].join(", "),
            });
          else await api("projects/" + value + "/tracks/" + t.id, "PUT");
          done++;
        }
      }
      say(options[action] + " · " + chosen.length + " completed.");
      select([]);
    } catch (err) {
      say((done ? done + " completed. " : "") + err.message);
    } finally {
      if (["move", "tag"].includes(action))
        await reload().catch((e) => say(e.message));
      setBusy(false);
    }
  }
  return (
    <section className="studio-pane">
      <div className="studio-head">
        <h1>Library</h1>
        <small>
          {usage.versions} {usage.versions === 1 ? "version" : "versions"}
          {guest && !usage.bytes
            ? " · Demo library"
            : " · " + audioSize(usage.bytes) + (guest ? " added this visit" : " of audio")}
        </small>
      </div>
      <div className="studio-tools">
        <input
          type="search"
          aria-label="Search library"
          placeholder="Track, project, tag, BPM, key or collaborator"
          value={query}
          onChange={(e) => {
            select([]);
            setQuery(e.target.value);
          }}
        />
        <select
          aria-label="Collection"
          value={filter}
          onChange={(e) => {
            select([]);
            setFilter(e.target.value);
          }}
        >
          <option value="">All collections</option>
          {collections.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Library view"
          value={bin}
          onChange={(e) => {
            show(e.target.value);
            select([]);
          }}
        >
          <option value="">Tracks</option>
          <option value="archive">Archive</option>
          <option value="trash">Trash</option>
        </select>
      </div>
      <details>
        <summary>
          Storage &amp; recovery · {usage.duplicates.length} possible duplicate
          groups
        </summary>
        <p>
          Archive and trash hide tracks from this library view only. Audio stays
          in its project and existing links remain active. Restore anytime here.{" "}
          {guest
            ? "Guest edits reset on reload."
            : "Organization, status and collections stay on this device."}
        </p>
        {usage.duplicates.map((g) => (
          <p key={g[0].id}>
            Similar files · {g.map((v) => v.filename).join(", ")}
          </p>
        ))}
        <p>
          Back up selected tracks for a ZIP of every mix, notes and
          library.json. Import the JSON to restore organization for matching
          tracks. Keep this file private.
        </p>
        <label>
          Restore organization{" "}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files[0];
              if (!f) return;
              try {
                if (f.size > 5000000) throw Error("Choose a smaller file.");
                const restored = restoreIndex(
                  JSON.parse(await f.text()),
                  tracks,
                );
                update({ ...items, ...restored });
                setUndo(items);
                say("Restored " + Object.keys(restored).length + " tracks.");
              } catch (err) {
                say("Could not restore. Check your library.json file.");
              }
            }}
          />
        </label>
      </details>
      <form onSubmit={apply}>
        <fieldset className="studio-tools" disabled={busy}>
          <label>
            <input
              type="checkbox"
              checked={!!list.length && chosen.length === list.length}
              onChange={(e) =>
                select(e.target.checked ? list.map((t) => t.id) : [])
              }
            />{" "}
            {chosen.length
              ? chosen.length + " of " + list.length + " selected"
              : "Select all (" + list.length + ")"}
          </label>
          <select
            aria-label="Bulk action"
            value={action}
            onChange={(e) => act(e.target.value)}
          >
            {Object.entries(options).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {action === "stage" ? (
            <select aria-label="Status" name="value">
              {stages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          ) : action === "move" ? (
            <select name="value" aria-label="Destination" required>
              {groups
                .filter((g) => g.id !== "unfiled")
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          ) : ["tag", "collection", "people", "genre"].includes(action) ? (
            <input
              name="value"
              key={action}
              required={action === "tag"}
              maxLength={80}
              aria-label={options[action]}
              placeholder={
                action === "collection"
                  ? "New or existing collection"
                  : options[action]
              }
              list={action === "collection" ? "collections" : undefined}
            />
          ) : null}
          <datalist id="collections">
            {collections.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </datalist>
          <button className="soft-btn" disabled={!chosen.length}>
            {busy ? "Working…" : "Apply"}
          </button>
          {share && (
            <button
              type="button"
              className="text-link"
              disabled={!chosen.length}
              onClick={() => share(chosen)}
            >
              Share selection
            </button>
          )}
        </fieldset>
      </form>
      <div role="status">
        {status}{" "}
        {undo && (
          <button
            className="text-link"
            onClick={() => {
              update(undo);
              setUndo(null);
              say("Undone.");
            }}
          >
            Undo
          </button>
        )}
      </div>
      {!list.length && <p>No tracks in this view.</p>}
      {list.map((t) => {
        const v = takeOf(t),
          info = items[t.id] || {};
        return (
          <div key={t.id} className="studio-line">
            <input
              type="checkbox"
              aria-label={"Select " + t.title}
              checked={selected.includes(t.id)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...selected, t.id]
                    : selected.filter((id) => id !== t.id),
                )
              }
            />
            <button onClick={() => visit(t, group(t))}>
              <b>{t.title}</b>
              <small>
                {[
                  group(t)?.name,
                  info.collection,
                  info.people,
                  info.genre,
                  t.tags,
                  v?.bpm && v.bpm + " BPM",
                  v?.musical_key,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </button>
            <small>
              {info.stage || stages[0]} · {guest && !size(t) ? "Demo" : audioSize(size(t))}
            </small>
          </div>
        );
      })}
    </section>
  );
}
