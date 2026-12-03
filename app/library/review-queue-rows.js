import { formatNoteTime } from "../../lib/review-queue.mjs";
import "./review-queue.css";

export default function ReviewQueueRows({ entries, onOpen }) {
  if (!entries.length) return null;

  return (
    <ul className="review-queue" role="list" aria-label="Open notes">
      {entries.map((entry) => {
        const { track, mix, note } = entry;
        return (
          <li key={note.id}>
            <button
              type="button"
              className="review-row"
              id={"review-row-" + note.id}
              onClick={() => onOpen(entry)}
            >
              <span className="review-cue">
                <span className="review-sr-only">Open note at </span>
                {formatNoteTime(note.time)}
              </span>
              <span className="review-copy">
                <strong className="review-body">{note.body}</strong>
                <span className="review-source">
                  {track.title} <span aria-hidden="true">/</span> {mix.label}
                </span>
              </span>
              <span className="review-author">By&nbsp;{note.author}</span>
              <span className="open-cue" aria-hidden="true">›</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
