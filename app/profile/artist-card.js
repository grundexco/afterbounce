import { safeWebsite, sleeves } from "../../lib/producer-profile.mjs";

import { artistBio } from "../../lib/artist-details.mjs";

export default function ArtistCard({ profile, featured, preview = false }) {
  const color = Object.hasOwn(sleeves, profile.sleeve)
    ? profile.sleeve
    : "fern";
  const bio = artistBio(profile.bio);
  const website = safeWebsite(profile.website);
  const artistName = profile.artist_name.trim() || "Artist name";
  const initials = artistName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  return (
    <article
      className={"artist-card sleeve-" + color}
      aria-label={preview ? "Profile preview" : "Artist profile"}
    >
      <div className="artist-cover" aria-hidden="true">
        <div className="artist-grooves" />
        {profile.banner_image && (
          <img
            className="artist-banner-image"
            src={profile.banner_image}
            alt=""
          />
        )}
        <span className="artist-avatar">
          {initials}
          {profile.avatar_image && <img src={profile.avatar_image} alt="" />}
        </span>
      </div>
      <div className="artist-copy">
        {profile.handle && (
          <span className="artist-handle">@{profile.handle}</span>
        )}
        {preview ? <h2>{artistName}</h2> : <h1>{artistName}</h1>}
        {(profile.role || profile.location) && (
          <p className="artist-credit">
            {[profile.role, profile.location].filter(Boolean).join(" · ")}
          </p>
        )}
        {bio.text && <p className="artist-bio">{bio.text}</p>}
        {bio.tags.length > 0 && (
          <div className="artist-genres">
            {bio.tags.map((g) => (
              <span key={g}>#{g}</span>
            ))}
          </div>
        )}
        {website && (
          <a
            className="artist-link"
            href={website}
            rel="noopener noreferrer me"
            target="_blank"
          >
            {new URL(website).hostname.replace(/^www\./, "")}{" "}
            <span aria-hidden="true">↗</span>
          </a>
        )}
        {featured && (
          <a className="artist-feature" href={"/share/" + featured.share_token}>
            <span className="artist-play" aria-hidden="true">
              ▶
            </span>
            <span>
              <small>Featured track</small>
              <strong>{featured.title}</strong>
            </span>
            <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </article>
  );
}
