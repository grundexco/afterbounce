"use client";
import { useRef, useState } from "react";
import { CreateRoom } from "./rooms";
import { takeOf } from "../../lib/studio-index.mjs";
import ShareLink from "../share/copy-link";
import { Dialog, Glyph } from "./controls";
import UploadForm from "../upload/upload-form";
import { uploadHostedAudio } from "../../lib/hosted-upload";
import { ProjectForm } from "../library/project-browser";
import ProjectOrderEditor from "../library/project-order-editor";
import { nextProjectName } from "../../lib/project-titles.mjs";
import { EditDetails } from "./track-information";
import { versionHint } from "../../lib/studio-index.mjs";
import { stamp } from "./store";
import { linkPlayhead } from "../../lib/track-link.mjs";

function Sharing({
  project,
  track,
  api,
  reload,
  close,
  deck,
  version,
  tracks,
  artist,
}) {
  const [limited, scope] = useState(false);
  const picks = track
    ? [{ title: track.title, version }]
    : project.track_ids
        .map((id) => tracks.find((t) => t.id === id))
        .filter(Boolean)
        .map((t) => ({ title: t.title, version: takeOf(t) }))
        .filter((p) => p.version);
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const [cue, setCue] = useState(null),
    [destination, setDestination] = useState("latest"),
    [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(null);
  const [failure, setFailure] = useState("");
  if (limited)
    return (
      <Dialog
        title={track ? "Only this version" : "Share selected mixes"}
        onClose={close}
      >
        <CreateRoom back={() => scope(false)} picks={picks} artist={artist} />
      </Dialog>
    );
  const permissions = { ...track, ...pending };
  const item = track || project,
    token = item.share_token;
  const href = token
    ? location.origin +
      (track ? "/share/" : "/listen/") +
      encodeURIComponent(token) +
      (track && version && destination !== "latest"
        ? "?" +
          new URLSearchParams({
            mix: version.id,
            ...(cue !== null ? { at: String(cue) } : {}),
          })
        : "")
    : "";
  async function save(fields) {
    if (busy) return;
    const access = Object.hasOwn(fields, "enabled");
    setBusy(true);
    setFailure("");
    setPending(access ? null : fields);
    setStatus(
      access
        ? fields.enabled
          ? "Creating link…"
          : "Turning off link…"
        : "Saving permissions…",
    );
    let changed = false;
    try {
      if (track)
        await api(
          "tracks/" + track.id + (access ? "/share" : ""),
          access ? "POST" : "PATCH",
          fields,
        );
      else
        await api("projects/" + item.id + "/share", "PUT", {
          ...fields,
          expected_revision: project.share_revision,
        });
      changed = true;
      await reload();
      setConfirm(false);
      if (access) {
        setCue(null);
        setDestination("latest");
      }
      setStatus(
        access
          ? fields.enabled
            ? "Link ready."
            : "Link turned off."
          : "Permissions updated.",
      );
    } catch (e) {
      setStatus("");
      setFailure(
        changed
          ? "Saved, but the new settings couldn’t load. Reopen this track to verify access."
          : e.message,
      );
    } finally {
      setPending(null);
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={track ? "Share track" : "Share project"}
      onClose={() => !busy && close()}
    >
      <div className="sharing-sheet">
        <strong>{item.name || item.title}</strong>
        {!!picks.length && (
          <button
            className="soft-btn"
            disabled={busy}
            onClick={() => scope(true)}
          >
            {track ? "Only this version" : "Share active versions"} · access
            options →
          </button>
        )}
        <p>
          {!token && "General link is off. "}
          {track
            ? "Anyone with the link can listen to every version."
            : "Anyone with the link can listen to the project in order. Project links are listen-only."}
        </p>
        {track && (
          <fieldset
            className="link-permissions"
            disabled={busy}
            aria-busy={busy}
          >
            <legend>Listener permissions</legend>
            <label>
              <input
                type="checkbox"
                checked={permissions.allow_comments !== false}
                onChange={(e) => save({ allow_comments: e.target.checked })}
              />{" "}
              Allow comments
            </label>
            <label>
              <input
                type="checkbox"
                checked={!!permissions.downloads}
                onChange={(e) => save({ downloads: e.target.checked })}
              />{" "}
              Allow downloads
            </label>
          </fieldset>
        )}
        <p className="permission-status" role="status" aria-live="polite">
          {status}
        </p>
        {failure && <p role="alert">{failure}</p>}
        {token && (
          <div className="link-destination">
            {track && version && (
              <>
                <label htmlFor="link-start">Where playback starts</label>
                <select
                  id="link-start"
                  disabled={busy}
                  value={destination}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    setCue(
                      e.target.value === "moment"
                        ? linkPlayhead(deck.position(), version.duration)
                        : null,
                    );
                    setStatus("");
                  }}
                >
                  <option value="latest">Latest upload · from the start</option>
                  <option value="version">This version · from the start</option>
                  <option value="moment">
                    This version ·{" "}
                    {stamp(cue ?? linkPlayhead(deck.time, version.duration))}
                  </option>
                </select>
                <p>
                  {destination === "latest"
                    ? "New uploads open here automatically. Your active version in Projects is a separate choice."
                    : destination === "version"
                      ? "Opens “" +
                        version.label +
                        "” from the start, even after you upload a new version."
                      : "Opens “" +
                        version.label +
                        "” at " +
                        stamp(cue) +
                        ". Copy this link to share that moment."}
                </p>
              </>
            )}
            <ShareLink key={href} href={href} busy={busy} />
          </div>
        )}
        {!token ? (
          <button
            className="ink-btn"
            disabled={busy}
            onClick={() => save({ enabled: true })}
          >
            Create link for anyone with it
          </button>
        ) : confirm ? (
          <>
            <p>
              Anyone using the old link will lose access. Turning it back on
              creates a new link.
            </p>
            <button
              className="soft-btn"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>{" "}
            <button
              disabled={busy}
              className="ink-btn"
              onClick={() => save({ enabled: false })}
            >
              Confirm turn off
            </button>
          </>
        ) : (
          <button
            disabled={busy}
            className="revoke-link"
            onClick={() => setConfirm(true)}
          >
            Turn off link
          </button>
        )}
        {!busy && !confirm && (
          <a href="/settings/links" className="manage-link">
            Manage all links →
          </a>
        )}
      </div>
    </Dialog>
  );
}

export default function Actions({
  mode,
  artist,
  close,
  open,
  api,
  reload,
  guest,
  project,
  folders,
  tracks,
  track,
  version,
  deck,
  files,
  go,
  choose,
  onTracksAdded,
  queue,
  enqueue,
  setQueue,
  savedQueue,
  saveQueue,
  queueError,
  taskId,
  canLeave,
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const last = useRef(null);
  // An import iterates before React can give its onSave closure fresh props.
  // Retain only confirmed titles for this dialog. Never change a retry's target.
  const imported = useRef(new Map());
  const choices = useRef(new WeakMap());
  const [activate, setActivate] = useState(true);
  const [text, setText] = useState(track?.title || "");
  const real = project && project.id !== "unfiled";
  const target = "tracks/" + track?.id;
  const stop = () => {
    if (!busy) close();
  };
  const run = async (task) => {
    setBusy(true);
    setErr("");
    try {
      await task();
      await reload();
      close();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const warning = err && <p role="alert">{err}</p>;
  if (mode === "share" || mode === "project-share") {
    if (guest)
      return (
        <Dialog title="Share your music" onClose={close}>
          <p>
            Guest projects are temporary and private. To create a listening
            link, sign in and add your track to an account. Guest changes won’t
            carry over.
          </p>
          <a className="ink-btn" href="/login">
            Enter app ↗
          </a>
        </Dialog>
      );
    return (
      <Sharing
        artist={artist}
        tracks={tracks}
        project={project}
        track={mode === "share" ? track : null}
        api={api}
        reload={reload}
        close={close}
        deck={deck}
        version={version}
      />
    );
  }
  if (mode === "details")
    return <EditDetails {...{ track, version, api, reload, close }} />;
  if (mode === "new" || mode === "rename")
    return (
      <Dialog
        title={mode === "new" ? "New project" : "Rename project"}
        onClose={close}
      >
        <ProjectForm
          initial={mode === "rename" ? project.name : ""}
          suggested={mode === "new" ? nextProjectName(folders) : ""}
          onSave={async (name) => {
            const saved = await api(
              mode === "new" ? "projects" : "projects/" + project.id,
              mode === "new" ? "POST" : "PATCH",
              { name },
            );
            await reload();
            if (mode === "new") {
              go(saved.id);
              if (files.length) {
                open("upload");
                return;
              }
            }
            close();
          }}
        />
      </Dialog>
    );
  if (mode === "upload" || mode === "revision") {
    const revision = mode === "revision";
    return (
      <Dialog title={revision ? "Add a version" : "Add tracks"} onClose={stop}>
        {revision && (
          <label className="activate-take">
            <input
              type="checkbox"
              checked={activate}
              disabled={busy}
              onChange={(e) => setActivate(e.target.checked)}
            />{" "}
            Make this the active version
          </label>
        )}
        <UploadForm
          initialFeedback={revision ? taskId : null}
          autoImport={!revision}
          guest={guest}
          track={revision ? track : null}
          feedbackVersions={revision ? track.versions : undefined}
          initialFiles={files}
          projectId={!revision && real ? project.id : undefined}
          destination={project?.name}
          busy={busy}
          onSave={async (form, count, { progress }) => {
            if (!canLeave()) return false;
            setBusy(true);
            try {
              if (!revision) {
                const file = form.get("file");
                if (!choices.current.has(file)) {
                  const candidates = new Map(imported.current);
                  for (const t of tracks)
                    if (project?.track_ids.includes(t.id)) candidates.set(t.id, t);
                  const hint = versionHint(file.name, [...candidates.values()]);
                  const approved =
                    hint &&
                    confirm(
                      "Add " + hint.label + " to " + hint.title +
                        " as a new version? Existing full-track links include new versions. Cancel to create a separate track.",
                    );
                  choices.current.set(file, approved ? hint : null);
                }
                const choice = choices.current.get(file);
                if (choice) {
                  form.set("trackId", choice.id);
                  form.set("label", choice.label);
                  form.delete("projectId");
                }
              }
              const saved = guest
                ? await api("upload", "POST", form)
                : (await uploadHostedAudio(form, progress)).track;
              if (!revision)
                imported.current.set(saved.id, { id: saved.id, title: saved.title });
              last.current = saved;
              // An upload and a preference update are separate writes. Never
              // invite a duplicate upload if only the second write fails.
              if (revision) {
                const previous =
                  track.approved_version_id || track.current_version_id;
                const desired = activate ? null : previous;
                if (desired !== (track.approved_version_id || null)) {
                  try {
                    await api("tracks/" + track.id + "/approval", "PUT", {
                      version_id: desired,
                      expected_version_id: track.approved_version_id || null,
                    });
                  } catch {
                    last.current.preferenceWarning = true;
                  }
                }
              }
              await reload().catch((e) => setErr(e.message));
            } finally {
              setBusy(false);
            }
          }}
          onFinished={() => {
            if (last.current?.preferenceWarning) {
              setErr(
                "Version uploaded. Check the active version in the track before sharing.",
              );
              last.current = null;
              return;
            }
            if (last.current && !revision) onTracksAdded(last.current);
            if (last.current)
              choose(
                last.current.versions.find(
                  (v) => v.id === last.current.current_version_id,
                ) || last.current.versions[0],
                last.current,
                0,
                false,
              );
            close();
          }}
        />
        {warning}
      </Dialog>
    );
  }
  if (mode === "order")
    return (
      <ProjectOrderEditor
        project={project}
        tracks={tracks}
        Dialog={Dialog}
        onClose={close}
        saveOrder={async (fields) => {
          const saved = await api(
            "projects/" + project.id + "/order",
            "PUT",
            fields,
          );
          await reload();
          return saved;
        }}
      />
    );
  if (mode === "queue")
    return (
      <Dialog title="Up next" onClose={close}>
        <div className="studio-list">
          <small>
            Space to play or pause · arrows seek 5s · Shift + arrows skip · Q
            opens queue
          </small>
          <div className="studio-tools">
            <button
              className="text-link"
              disabled={!queue.length}
              onClick={() => {
                saveQueue(queue.map((v) => v.id));
                setText("Queue saved");
              }}
            >
              Save queue
            </button>
            <button
              className="text-link"
              disabled={!savedQueue.length}
              onClick={() =>
                setQueue(
                  savedQueue
                    .map((id) =>
                      tracks
                        .flatMap((t) => t.versions)
                        .find((v) => v.id === id),
                    )
                    .filter(Boolean),
                )
              }
            >
              Restore queue
            </button>
          </div>
          <small role="status">
            {queueError ||
              (text === "Queue saved" &&
                text + " · " + (guest ? "until you reload" : "on this device"))}
          </small>
          {queue.length > 0 ? (
            queue.map((item, i) => (
              <div className="q-entry" key={item.id + "-" + i}>
                <button
                  onClick={() => {
                    choose(item, undefined, 0, true);
                    setQueue(queue.slice(i + 1));
                    close();
                  }}
                >
                  <Glyph name="play" />
                  {tracks.find((t) => t.id === item.track_id)?.title} ·{" "}
                  {item.label}
                </button>
                <button
                  disabled={!i}
                  aria-label={"Move up " + item.label}
                  onClick={() => {
                    const next = queue.slice();
                    next.splice(i, 1);
                    next.splice(i - 1, 0, item);
                    setQueue(next);
                  }}
                >
                  ↑
                </button>
                <button
                  aria-label="Remove from queue"
                  onClick={() => setQueue(queue.filter((_, j) => j !== i))}
                >
                  <Glyph name="close" />
                </button>
              </div>
            ))
          ) : (
            <p>Play continues in order. Add a version to play it next.</p>
          )}
          {version && (
            <button onClick={() => enqueue(version)}>
              + Add {version.label}
            </button>
          )}
        </div>
      </Dialog>
    );
  if (mode === "rename-track")
    return (
      <Dialog title="Rename track" onClose={stop}>
        <form
          className="project-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api(target, "PATCH", { title: text.trim() }));
          }}
        >
          <label>
            Track name
            <input
              autoFocus
              required
              value={text}
              maxLength={200}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <button disabled={busy || !text.trim()} className="ink-btn">
            Save name
          </button>
          {warning}
        </form>
      </Dialog>
    );
  if (mode === "move" || mode === "existing")
    return (
      <Dialog
        title={mode === "move" ? "Move track" : "Add existing track"}
        onClose={stop}
      >
        <div className="studio-list">
          {mode === "move"
            ? folders
                .filter((f) => f.id !== project.id)
                .map((f) => (
                  <button
                    key={f.id}
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        if (!canLeave()) return;
                        await api(
                          "projects/" + f.id + "/tracks/" + track.id,
                          "PUT",
                        );
                        go(f.id);
                      })
                    }
                  >
                    {f.name}
                  </button>
                ))
            : tracks
                .filter((t) => !project.track_ids.includes(t.id))
                .map((t) => (
                  <button
                    disabled={busy}
                    key={t.id}
                    onClick={() =>
                      run(() =>
                        api(
                          "projects/" + project.id + "/tracks/" + t.id,
                          "PUT",
                        ),
                      )
                    }
                  >
                    {t.title}
                  </button>
                ))}
          {mode === "move" && !folders.some((f) => f.id !== project.id) && (
            <p>Create another project first.</p>
          )}
          {warning}
        </div>
      </Dialog>
    );
  if (mode === "remove")
    return (
      <Dialog title="Remove track?" onClose={stop}>
        <p>
          This takes {track.title} out of {project.name}. Its audio and comments
          stay under Unfiled tracks.
        </p>
        <button
          className="ink-btn"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (!canLeave()) return;
              await api(
                "projects/" + project.id + "/tracks/" + track.id,
                "DELETE",
              );
              go("unfiled");
            })
          }
        >
          Remove from project
        </button>{" "}
        <button className="soft-btn" onClick={stop}>
          Cancel
        </button>
        {warning}
      </Dialog>
    );
  return null;
}
