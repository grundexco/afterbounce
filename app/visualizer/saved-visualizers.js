"use client";

import { useId, useMemo, useRef, useState } from "react";
import { preciseTime } from "../../lib/hook-range";
import { feedbackMixLabel } from "../../lib/review-queue.mjs";
import { visualizerStyles } from "../../lib/visualizer-styles.mjs";
import RecipeArtwork from "./recipe-artwork";

const previewCount = 4;

export default function SavedVisualizers({ track, createHref, studioLink, guardLeave }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const toggle = useRef(null);
  const looks = useMemo(() => track.versions.flatMap(mix =>
    (mix.visualizers || []).map(recipe => ({ mix, recipe }))
  ), [track.versions]);
  const hasMore = looks.length > previewCount;
  const visibleLooks = expanded ? looks : looks.slice(0, previewCount);

  function collapse() {
    const button = toggle.current;
    button?.focus({ preventScroll: true });
    setExpanded(false);
    // The footer disappears and the page gets shorter before the control can be scrolled into view.
    requestAnimationFrame(() => {
      if (button?.isConnected && document.activeElement === button)
        button.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  return (
    <section className="saved-visualizers" aria-label="Saved visualizers">
      <header>
        <h2>Visualizers <span className="recipe-total">{looks.length}</span></h2>
        {hasMore && (
          <button type="button" className="recipe-disclosure" ref={toggle}
            aria-controls={listId} aria-expanded={expanded}
            aria-label={expanded ? "Show fewer visualizers" : `Show all ${looks.length} visualizers`}
            onClick={expanded ? collapse : () => setExpanded(true)}>
            {expanded ? "Show fewer" : "Show all"}
          </button>
        )}
        <a onClick={guardLeave} href={createHref} aria-label="Create from this mix">
          <span>Create<span className="recipe-create-context"> from this mix</span></span>
        </a>
      </header>
      {looks.length ? (
        <div className="recipe-list" id={listId}>
          {visibleLooks.map(({ mix, recipe }) => (
            <a key={recipe.id} className="saved-visualizer" onClick={guardLeave}
              href={studioLink(mix.id, { recipe: recipe.id })}>
              <RecipeArtwork recipe={recipe} mix={mix} />
              <div>
                <strong>{recipe.name}</strong>
                <small>
                  {visualizerStyles[recipe.settings.style]?.name || recipe.settings.style}
                  {" · "}{recipe.settings.aspect}
                </small>
                <small>
                  {feedbackMixLabel(track.versions, mix)}
                  {" · "}{mix.id === track.current_version_id ? "Current mix" : "Earlier mix"}
                  {" · "}<span className="recipe-range">{preciseTime(recipe.start)}–{preciseTime(recipe.end)}</span>
                </small>
              </div>
              <span className="recipe-open" aria-hidden="true">→</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="visualizer-empty">
          Choose a hook and give it a visual. Saved settings stay with the mix you used.
        </p>
      )}
      {hasMore && expanded && (
        <button type="button" className="recipe-disclosure recipe-collapse" aria-expanded="true"
          aria-controls={listId} onClick={collapse}>
          Show fewer visualizers
        </button>
      )}
    </section>
  );
}
