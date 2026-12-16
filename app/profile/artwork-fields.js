export default function ArtworkFields({
  draft,
  preparing,
  error,
  onChoose,
  onRemove,
}) {
  function picker(field, name) {
    const source = draft[field];
    return (
      <label className={"picture-picker " + field}>
        {source ? (
          <img src={source} alt="" />
        ) : field === "avatar_image" ? (
          <b>{draft.artist_name.trim().slice(0, 1) || "+"}</b>
        ) : null}
        <span>
          {source ? "Change" : "Add"} {name}
        </span>
        <input
          type="file"
          aria-label={name === "photo" ? "Profile photo" : "Banner image"}
          accept="image/jpeg,image/png,image/webp"
          disabled={!!preparing}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onChoose(field, file);
          }}
        />
      </label>
    );
  }
  return (
    <div className="picture-fields">
      <div className="picture-stack">
        {picker("banner_image", "banner")}
        {picker("avatar_image", "photo")}
      </div>
      <div className="remove-images">
        {draft.avatar_image && (
          <button
            type="button"
            onClick={() => onRemove("avatar_image")}
            disabled={!!preparing}
          >
            Remove photo
          </button>
        )}
        {draft.banner_image && (
          <button
            type="button"
            onClick={() => onRemove("banner_image")}
            disabled={!!preparing}
          >
            Remove banner
          </button>
        )}
      </div>
      <small className="pref-note">
        JPG, PNG or WebP up to 12 MB. Photos crop square and banners crop to 3 ×
        1.
      </small>
      {preparing && <p role="status">Preparing image…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
