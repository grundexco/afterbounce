"use client";

import { useEffect, useRef, useState } from "react";
import {
  blankProfile,
  guestProfileKey,
  localProfileKey,
  photoChangeChannel,
  guestResetKey,
  profileValues,
  sleeves,
} from "../../lib/producer-profile.mjs";
import { saveProfile } from "./save";
import ArtistCard from "./artist-card";
import ArtworkFields from "./artwork-fields";
import { prepareProfileImage } from "../../lib/profile-image-client.mjs";
import "./artist.css";

export default function ProfileEditor({
  mode,
  canSignIn,
  accountId,
  initial,
  sharedTracks,
}) {
  const local = mode !== "account";
  const storageKey = mode === "guest" ? guestProfileKey : localProfileKey;
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [preparing, setPreparing] = useState("");
  const [imageError, setImageError] = useState("");
  const imageJob = useRef(null);
  const saving = useRef(false);
  const guestEpoch = useRef(null);
  const dirty = Object.keys(draft).some(
    (field) => draft[field] !== saved[field],
  );

  useEffect(
    () => () => {
      imageJob.current = null;
    },
    [],
  );

  useEffect(() => {
    if (local) {
      try {
        if (mode === "guest")
          guestEpoch.current = localStorage.getItem(guestResetKey);
        const value = localStorage.getItem(storageKey);
        if (value) {
          const source = JSON.parse(value);
          const valid = profileValues({ ...source, published: false });
          const profile = {
            ...valid,
            handle: valid.handle || "",
            featured_token: "",
            revision: source.revision || 0,
          };
          setSaved(profile);
          setDraft(profile);
        } else if (mode === "local") {
          const name = localStorage.getItem("afterbounce.localProducerName");
          if (name) {
            const named = blankProfile(name);
            setSaved(named);
            setDraft(named);
          }
        }
      } catch {
        setResult({
          error:
            "Browser storage is unavailable or this profile could not be read.",
        });
      }
    }
    setReady(true);
  }, [local, mode, storageKey]);

  function resetGuestDraft() {
    imageJob.current = null;
    setPreparing("");
    setImageError("");
    const empty = blankProfile();
    setDraft(empty);
    setSaved(empty);
    setResult({ message: "Guest workspace cleared." });
  }

  useEffect(() => {
    if (mode !== "guest") return;
    function checkReset() {
      try {
        const epoch = localStorage.getItem(guestResetKey);
        if (epoch === guestEpoch.current) return;
        guestEpoch.current = epoch;
        resetGuestDraft();
      } catch {
        /* Storage access can be disabled while an editor is open. */
      }
    }
    function changed(event) {
      if (event.key === guestResetKey || event.key === null) checkReset();
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", checkReset);
    document.addEventListener("visibilitychange", checkReset);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", checkReset);
      document.removeEventListener("visibilitychange", checkReset);
    };
  }, [mode]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function set(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setResult(null);
  }
  async function chooseImage(field, file) {
    const job = {};
    imageJob.current = job;
    setImageError("");
    setPreparing(field);
    try {
      const image = await prepareProfileImage(file, field);
      if (imageJob.current === job) set(field, image);
    } catch (error) {
      if (imageJob.current === job)
        setImageError(error.message || "This image couldn’t be prepared.");
    } finally {
      if (imageJob.current === job) {
        imageJob.current = null;
        setPreparing("");
      }
    }
  }
  async function save(event) {
    event.preventDefault();
    if (saving.current || imageJob.current || !ready) return;
    saving.current = true;
    setBusy(true);
    setResult(null);
    try {
      let profile;
      if (local) {
        if (mode === "guest") {
          const epoch = localStorage.getItem(guestResetKey);
          if (epoch !== guestEpoch.current) {
            guestEpoch.current = epoch;
            resetGuestDraft();
            return;
          }
        }
        const values = profileValues({ ...draft, published: false });
        const stored = JSON.parse(localStorage.getItem(storageKey) || "null");
        if ((stored?.revision || 0) !== saved.revision)
          throw new Error(
            "This profile changed in another tab. Reload before saving.",
          );
        profile = {
          ...values,
          handle: values.handle || "",
          featured_token: "",
          revision: saved.revision + 1,
        };
        localStorage.setItem(storageKey, JSON.stringify(profile));
      } else {
        const response = await saveProfile(accountId, saved.revision, draft);
        if (response.error) throw new Error(response.error);
        profile = response.profile;
        if (
          profile.avatar_image !== saved.avatar_image &&
          typeof BroadcastChannel !== "undefined"
        ) {
          try {
            const channel = new BroadcastChannel(photoChangeChannel);
            channel.postMessage(accountId);
            channel.close();
          } catch {
            // Other workspaces read the saved photo when they reopen.
          }
        }
      }
      setDraft(profile);
      setSaved(profile);
      setResult({
        message: local
          ? "Preview saved in this browser."
          : profile.published
            ? "Your public profile is live."
            : "Private profile saved.",
      });
    } catch (error) {
      setResult({
        error: error.message || "Your profile couldn’t be saved. Try again.",
      });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const featured = sharedTracks.find(
    (track) => track.share_token === draft.featured_token,
  );
  return (
    <>
      <h1>Profile</h1>
      <p className="pref-lede">
        {local
          ? "Shape your artist page and save a preview in this browser."
          : "Choose how listeners see you and which mix they hear first."}{" "}
        <a className="pref-preview-jump" href="#artist-preview">
          See preview
        </a>
      </p>
      <div className="pref-layout">
        <form className="pref-form" onSubmit={save}>
          <fieldset disabled={!ready || busy}>
            <label className="pref-field">
              Artist name
              <input
                autoComplete="nickname"
                required
                maxLength={80}
                value={draft.artist_name}
                onChange={(e) => set("artist_name", e.target.value)}
              />
            </label>
            <label className="pref-field">
              Profile handle
              <input
                aria-label="Profile handle"
                aria-describedby="profile-handle-address"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={30}
                placeholder="your-name"
                value={draft.handle}
                onChange={(e) => set("handle", e.target.value.toLowerCase())}
              />
              <small id="profile-handle-address">
                Your page address is /u/{draft.handle || "your-name"}.
              </small>
            </label>
            <div className="pref-row">
              <label className="pref-field">
                Role
                <input
                  maxLength={60}
                  placeholder="Producer, artist, engineer…"
                  value={draft.role}
                  onChange={(e) => set("role", e.target.value)}
                />
              </label>
              <label className="pref-field">
                Based in
                <input
                  maxLength={80}
                  placeholder="City or region"
                  value={draft.location}
                  onChange={(e) => set("location", e.target.value)}
                />
              </label>
            </div>
            <label className="pref-field">
              Bio
              <textarea
                rows={3}
                maxLength={360}
                placeholder="A little about your sound."
                value={draft.bio}
                onChange={(e) => set("bio", e.target.value)}
              />
            </label>
            <label className="pref-field">
              Website
              <input
                inputMode="url"
                maxLength={500}
                placeholder="https://"
                value={draft.website}
                onChange={(e) => set("website", e.target.value)}
              />
            </label>
            <ArtworkFields
              draft={draft}
              preparing={preparing}
              error={imageError}
              onChoose={chooseImage}
              onRemove={(field) => {
                setImageError("");
                set(field, null);
              }}
            />
            <fieldset className="pref-group">
              <legend>Sleeve color</legend>
              <div className="pref-sleeves">
                {Object.entries(sleeves).map(([key, label]) => (
                  <label className={"sleeve-" + key} key={key}>
                    <input
                      name="sleeve"
                      type="radio"
                      value={key}
                      checked={draft.sleeve === key}
                      onChange={() => set("sleeve", key)}
                    />
                    <i aria-hidden="true" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {!local && (
              <>
                <label className="pref-field">
                  Featured track
                  <select
                    value={featured ? draft.featured_token : ""}
                    onChange={(e) => set("featured_token", e.target.value)}
                  >
                    <option value="">No featured track</option>
                    {sharedTracks.map((track) => (
                      <option key={track.share_token} value={track.share_token}>
                        {track.title}
                      </option>
                    ))}
                  </select>
                  <small>
                    {sharedTracks.length
                      ? "Turning off its listening link removes the track from your page."
                      : "Share a track from your library to feature it here."}
                  </small>
                </label>
                <label className="pref-toggle">
                  <input
                    type="checkbox"
                    checked={draft.published}
                    onChange={(e) => set("published", e.target.checked)}
                  />
                  <span>
                    <strong>Public profile</strong>
                    <small>
                      Anyone with the address can see this profile after you
                      save.
                    </small>
                  </span>
                </label>
              </>
            )}
            {result && (
              <p
                className="pref-result"
                role={result.error ? "alert" : "status"}
              >
                {result.error || result.message}
              </p>
            )}
            <button
              type="submit"
              className="button primary"
              disabled={busy || !!preparing || (!dirty && !!saved.revision)}
            >
              {busy ? "Saving…" : local ? "Save preview" : "Save profile"}
            </button>
          </fieldset>
        </form>
        <section className="pref-preview" id="artist-preview">
          <div className="pref-preview-label">
            <span>Live preview</span>
            {!local && saved.published && (
              <a
                href={"/u/" + saved.handle}
                target="_blank"
                rel="noopener noreferrer"
              >
                View public page ↗
              </a>
            )}
          </div>
          <ArtistCard profile={draft} featured={featured} preview />
          {mode === "guest" && canSignIn && (
            <p className="pref-note guest-profile-link">
              Your guest preview stays in this browser.{" "}
              <a href="/login?next=%2Fprofile">
                Sign in to create a public profile ↗
              </a>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
