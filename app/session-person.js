"use client";

import { useRef } from "react";
import { collaborators, collaboratorTracks } from "../lib/demo-catalog.mjs";
import { Glyph } from "./projects/controls";
import "./session-person.css";

export default function SessionPerson({ name }) {
  const card = useRef(null);
  const producer = name === "Michelangelo";
  const songs = producer ? [] : collaboratorTracks(name);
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
            <Glyph name="close" />
          </button>
          <small>{producer ? "Demo producer" : "Demo collaborator"}</small>
          <strong>{name}</strong>
          <span>
            {producer
              ? "Producer · Hip-hop, country and house"
              : collaborators[name]}
          </span>
          <span>
            {producer
              ? "Made After Hours, Daylight Tapes and Night Service."
              : "Left feedback on " + songs.join(", ") + "."}
          </span>
        </div>
      </dialog>
    </>
  );
}
