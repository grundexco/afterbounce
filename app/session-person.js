"use client";

import { useRef } from "react";
import { story, featureTitle } from "../lib/session-story.mjs";
import "./session-person.css";

export default function SessionPerson({ name }) {
  const card = useRef(null);
  const producer = name === "Michelangelo";
  const mixes = producer ? story : story.filter((m) => m.guest === name);
  return (
    <>
      <button
        type="button"
        className="session-name"
        aria-haspopup="dialog"
        onClick={() => card.current.showModal()}
      >
        {name}
      </button>
      <dialog
        className="session-card"
        ref={card}
        aria-label={name}
        onClick={(e) => {
          if (e.target === card.current) card.current.close();
        }}
      >
        <div>
          <button
            type="button"
            aria-label="Close profile"
            onClick={() => card.current.close()}
          >
            ×
          </button>
          <small>
            {producer ? "Producer" : "Demo collaborator"} · {featureTitle}
          </small>
          <strong>{name}</strong>
          <span>
            {producer
              ? "Four versions from first melody to finished master."
              : "Left feedback on " +
                mixes.map((m) => m.label).join(" and ") +
                "."}
          </span>
        </div>
      </dialog>
    </>
  );
}
