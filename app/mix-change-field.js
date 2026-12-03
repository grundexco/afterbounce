import { useId } from "react";

export default function MixChangeField({ guest, ...props }) {
  const id = useId();
  return (
    <div className="field mix-change-field">
      <div className="mix-change-label">
        <label htmlFor={id}>What changed?</label>
        <span id={id + "-limit"}>Optional · 500 characters max</span>
      </div>
      <textarea
        {...props}
        id={id}
        name="change_note"
        rows={2}
        maxLength={500}
        aria-describedby={id + "-limit " + id + "-hint"}
        placeholder="Raised the vocal in the second chorus"
      />
      <small id={id + "-hint"}>
        {guest
          ? "Saved with this mix in this browser."
          : "Shown with this mix to anyone with the listening link."}
      </small>
    </div>
  );
}
