import { useId } from "react";
import { feedbackMixLabel, formatNoteTime } from "../../lib/review-queue.mjs";
import "./feedback-picker.css";

function excerpt(body) {
  const line = body.replace(/\s+/g, " ").trim();
  return line.length > 80 ? line.slice(0, 79) + "…" : line;
}

export default function FeedbackPicker({ versions, value, onChange, disabled, locked }) {
  const id = useId();
  const mixes = versions.filter((mix) => mix.comments?.length);
  if (!mixes.length) return null;
  const source = value && mixes.find((mix) => mix.comments.some((note) => note.id === value));
  const selected = source && source.comments.find((note) => note.id === value);

  return (
    <div className="field feedback-picker">
      <div className="mix-change-label">
        <label htmlFor={id}>Feedback addressed</label>
        <span id={id + "-optional"}>Optional</span>
      </div>
      <select
        id={id}
        name="addressed_comment_id"
        value={value}
        disabled={disabled || locked}
        aria-describedby={id + "-optional" + (selected ? " " + id + "-source" : "")}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">No linked note</option>
        {mixes.map((mix) => (
          <optgroup key={mix.id} label={feedbackMixLabel(versions, mix)}>
            {mix.comments.map((note) => (
              <option key={note.id} value={note.id}>
                {formatNoteTime(note.time)} · {note.author} · {excerpt(note.body)}
                {note.resolved ? " (resolved)" : ""}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {selected && (
        <div className="feedback-preview" id={id + "-source"}>
          <strong>{feedbackMixLabel(versions, source)} · {formatNoteTime(selected.time)} · {selected.author}</strong>
          <p>{selected.body}</p>
        </div>
      )}
      {locked && <small>Retry this upload to confirm its feedback link.</small>}
    </div>
  );
}
