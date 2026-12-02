const images = [
  { field: "avatar_image", name: "Profile photo", shortName: "photo" },
  { field: "banner_image", name: "Banner image", shortName: "banner" },
];

export default function ArtworkFields({
  draft,
  preparing,
  error,
  onChoose,
  onRemove,
}) {
  return (
    <fieldset className="pref-artwork pref-group">
      <legend>Profile artwork</legend>
      {images.map(({ field, name, shortName }) => (
        <div key={field} className="artwork-row">
          <span className="artwork-name">{name}</span>
          <div className="artwork-actions">
            <label className="artwork-picker">
              {draft[field] ? "Replace" : "Choose"} {shortName}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!!preparing}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) onChoose(field, file);
                }}
              />
            </label>
            {draft[field] && (
              <button
                type="button"
                className="artwork-remove"
                aria-label={"Remove " + shortName}
                disabled={!!preparing}
                onClick={() => onRemove(field)}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      ))}
      <small className="pref-note">
        JPG, PNG or WebP, up to 12 MB. Photos are cropped square and banners to
        3:1, centered on the image.
      </small>
      {preparing && (
        <small role="status">
          Preparing {preparing === "avatar_image" ? "photo" : "banner"}…
        </small>
      )}
      {error && (
        <small className="pref-result" role="alert">
          {error}
        </small>
      )}
    </fieldset>
  );
}
