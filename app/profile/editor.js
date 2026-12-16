"use client";

import { useEffect, useRef, useState } from "react";
import {
  blankProfile,
  sleeves,
  guestProfileKey,
  localProfileKey,
  photoChangeChannel,
  guestResetKey,
  profileValues,
} from "../../lib/producer-profile.mjs";
import { saveProfile } from "./save";
import ArtistCard from "./artist-card";
import ArtworkFields from "./artwork-fields";
import { prepareProfileImage } from "../../lib/profile-image-client.mjs";
import "./artist.css";
import "./artist-editor.css";
import {
  artistBio,
  composeBio,
  roles,
  genres,
  places,
} from "../../lib/artist-details.mjs";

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
  const bio = artistBio(draft.bio);
  const bioLimit = 360 - composeBio(" ", bio.tags).length + 1;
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
          : "Edit your artist page. You decide when to make it public."}{" "}
        <a className="pref-preview-jump" href="#artist-preview">
          See preview
        </a>
      </p>
      <div className="pref-layout">
        <form className="pref-form" onSubmit={save}>
          <fieldset disabled={!ready || busy}>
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
              Username
              <input
                aria-label="Username"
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
                  list="artist-roles"
                  placeholder="Choose or type a role"
                  value={draft.role}
                  onChange={(e) => set("role", e.target.value)}
                />
                <datalist id="artist-roles">
                  {roles.map((role) => (
                    <option value={role} key={role} />
                  ))}
                </datalist>
              </label>
              <label className="pref-field">
                Based in
                <input
                  maxLength={80}
                  list="artist-places"
                  placeholder="Find a city"
                  value={draft.location}
                  onChange={(e) => {
                    const value = e.target.value;
                    e.target.setCustomValidity(
                      value &&
                        value !== saved.location &&
                        !places.includes(value)
                        ? "Choose a city from the list or leave this blank."
                        : "",
                    );
                    set("location", value);
                  }}
                />
                <datalist id="artist-places">
                  {places.map((place) => (
                    <option value={place} key={place} />
                  ))}
                </datalist>
              </label>
            </div>
            <fieldset className="pref-group">
              <legend>Genres · {bio.tags.length} of 5</legend>
              <div className="genre-list">
                {genres.map((tag) => {
                  const active = bio.tags.includes(tag);
                  const next = composeBio(
                    bio.text,
                    active
                      ? bio.tags.filter((t) => t !== tag)
                      : [...bio.tags, tag],
                  );
                  return (
                    <button
                      type="button"
                      key={tag}
                      aria-pressed={active}
                      disabled={
                        !active && (bio.tags.length >= 5 || next.length > 360)
                      }
                      onClick={() => set("bio", next)}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <small className="pref-note">
                Selected tags appear below your bio and count toward its 360
                characters.
              </small>
            </fieldset>
            <label className="pref-field">
              Bio
              <textarea
                rows={3}
                maxLength={bioLimit}
                placeholder="A little about your sound."
                value={bio.text}
                onChange={(e) =>
                  set("bio", composeBio(e.target.value, bio.tags))
                }
              />
              <small>
                {bio.text.length} / {bioLimit}
              </small>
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
            <label className="pref-field">
              Profile color
              <select
                aria-label="Profile color"
                value={draft.sleeve}
                onChange={(e) => set("sleeve", e.target.value)}
              >
                {Object.entries(sleeves).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {!local && (
              <>
                <label className="pref-field">
                  Featured track
                  <select
                    aria-label="Featured track"
                    value={draft.featured_token || ""}
                    onChange={(e) => set("featured_token", e.target.value)}
                  >
                    <option value="">No featured track</option>
                    {sharedTracks.map((t, i) => (
                      <option key={t.share_token} value={t.share_token}>
                        {t.title}
                        {sharedTracks.filter((other) => other.title === t.title)
                          .length > 1
                          ? " · " + (i + 1)
                          : ""}
                      </option>
                    ))}
                  </select>
                  <small>
                    Only general track links are eligible. Publishing a featured
                    track shares that link with everyone who opens your profile.
                  </small>
                </label>
                {featured && (
                  <div>
                    <span>Currently linked · {featured.title}</span>{" "}
                    <button
                      type="button"
                      className="remove-feature"
                      onClick={() => set("featured_token", "")}
                    >
                      Remove from profile
                    </button>
                  </div>
                )}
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
