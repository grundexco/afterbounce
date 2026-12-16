"use client";
import { useRef, useState } from "react";
import { Dialog, Glyph } from "./controls";
import UploadForm from "../upload/upload-form";
import { uploadHostedAudio } from "../../lib/hosted-upload";
import { ProjectForm } from "../library/project-browser";
import ProjectOrderEditor from "../library/project-order-editor";
import { nextProjectName } from "../../lib/project-titles.mjs";
import { EditDetails } from "./track-information";
import { stamp } from "./store";

function Sharing({ project, track, api, reload, close, deck, version }) {
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const [cue, setCue] = useState(null),
    [confirm, setConfirm] = useState(false);
  const input = useRef(null);
  const item = track || project,
    token = item.share_token;
  const href = token
    ? location.origin +
      (track ? "/share/" : "/listen/") +
      encodeURIComponent(token) +
      (track && cue !== null
        ? "?" + new URLSearchParams({ mix: version.id, at: String(cue) })
        : "")
    : "";
  async function save(fields) {
    setBusy(true);
    setStatus("");
    try {
      const access = Object.hasOwn(fields, "enabled");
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
      await reload();
      setConfirm(false);
      setStatus(
        access
          ? fields.enabled
            ? "Link ready."
            : "Link turned off."
          : "Permissions updated.",
      );
    } catch (e) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setStatus("Link copied.");
    } catch {
      input.current?.select();
      setStatus("Select and copy the link above.");
    }
  }
  return (
    <Dialog
      title={track ? "Share track" : "Share project"}
      onClose={() => !busy && close()}
    >
      <div className="sharing-sheet">
        <b>{item.name || item.title}</b>
        <p>
          {token
            ? "Anyone with this link can listen."
            : "Only you can open this " +
              (track ? "track" : "project") +
              " right now."}{" "}
          {track
            ? "The link follows new versions unless you pin a moment."
            : "Project links play each track’s latest version in order. They’re listen-only."}
        </p>
        {token ? (
          <>
            <input
              ref={input}
              value={href}
              readOnly
              aria-label="Share link"
              onFocus={(e) => e.target.select()}
            />
            <div className="share-options">
              <button className="ink-btn" onClick={copy} disabled={busy}>
                Copy link
              </button>
              <a href={href} target="_blank" rel="noreferrer">
                Open link ↗
              </a>
            </div>
          </>
        ) : null}
        {track && (
          <details>
            <summary>Link settings</summary>
            <fieldset disabled={busy}>
              <label>
                <input
                  type="checkbox"
                  checked={track.allow_comments !== false}
                  onChange={(e) => save({ allow_comments: e.target.checked })}
                />{" "}
                Allow comments
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!track.downloads}
                  onChange={(e) => save({ downloads: e.target.checked })}
                />{" "}
                Allow downloads
              </label>
              {token && (
                <label>
                  <input
                    type="checkbox"
                    checked={cue !== null}
                    onChange={(e) =>
                      setCue(
                        e.target.checked
                          ? Math.min(
                              version.duration,
                              +deck.position().toFixed(2),
                            )
                          : null,
                      )
                    }
                  />{" "}
                  Pin {version.label} at {stamp(cue ?? deck.time)}
                </label>
              )}
            </fieldset>
          </details>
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
            <p>Anyone using the old link will lose access.</p>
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
              Turn off link
            </button>
          </>
        ) : (
          <button className="text-link" onClick={() => setConfirm(true)}>
            Manage access · Turn off link
          </button>
        )}
        <p role="status">{status}</p>
      </div>
    </Dialog>
  );
}

export default function Actions({
  mode,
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
  queue,
  enqueue,
  setQueue,
  source,
  canLeave,
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const last = useRef(null);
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
          autoImport={!revision}
          guest={guest}
          track={revision ? track : null}
          feedbackVersions={revision ? track.versions : undefined}
          initialFiles={files}
          projectId={!revision && real ? project.id : undefined}
          destination={project?.name}
          busy={busy}
          onSave={async (form) => {
            if (!canLeave()) return false;
            setBusy(true);
            try {
              const saved = guest
                ? await api("upload", "POST", form)
                : (await uploadHostedAudio(form)).track;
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
  if (mode === "more")
    return (
      <Dialog title={track.title} onClose={close}>
        <div className="studio-list">
          <button onClick={() => enqueue(version)}>
            Add {version.label} to queue
          </button>
          <button onClick={() => open("rename-track")}>Rename track</button>
          <button onClick={() => open("details")}>Edit track details</button>
          <button onClick={() => open("revision")}>Add a version</button>
          <button onClick={() => open("move")}>Move to project</button>
          {real && (
            <button onClick={() => open("remove")}>Remove from project</button>
          )}
          {source && (
            <a
              href={guest ? source : source + "download=1"}
              download={version.filename}
            >
              Download audio
            </a>
          )}
          {!guest && (
            <a
              href={
                (guest ? "/try" : "/") +
                "?" +
                new URLSearchParams({
                  track: track.id,
                  mix: version.id,
                  view: "all",
                })
              }
            >
              Track details & saved edits ↗
            </a>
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
