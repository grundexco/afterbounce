"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preciseTime } from "../../lib/hook-range";
import { feedbackMixLabel } from "../../lib/review-queue.mjs";
import { visualizerStyles } from "../../lib/visualizer-styles.mjs";
import { matchVisualizerQuery, normalizeLookText } from "../../lib/visualizer-search.mjs";
import RecipeArtwork from "./recipe-artwork";

const previewCount = 4;

const searchableCount = 9;

export default function SavedVisualizers({ owner, track, returnTo, onReturnHandled, createHref, studioLink, guardLeave }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef(null);
  const focusSearch = useRef(false);
  const list = useRef(null);
  const listId = useId();
  const keyboardHintId = useId();
  const toggle = useRef(null);
  const heading = useRef(null);
  const returnedTile = useRef(null);
  const looks = useMemo(() => track.versions.flatMap((mix, index) => {
    const label = feedbackMixLabel(track.versions, mix);
    const status = mix.id === track.current_version_id ? "Current mix" : "Earlier mix";
    return (mix.visualizers || []).map(recipe => {
      const style = visualizerStyles[recipe.settings.style]?.name || recipe.settings.style;
      const text = normalizeLookText([recipe.name, style, recipe.settings.aspect, label, status].join(" "));
      return { mix, recipe, style, label, status, text, mixNumber: track.versions.length - index };
    });
  }), [track.versions, track.current_version_id]);
  const hasMore = looks.length > previewCount;
  const searchable = looks.length >= searchableCount;
  const filtering = searchable && expanded && Boolean(query.trim());
  const visibleLooks = !expanded ? looks.slice(0, previewCount) :
    filtering ? looks.filter(matchVisualizerQuery(query)) : looks;
  const storageKey = "afterbounce.browse." + owner + ".gallery-search";

  const returnIndex = returnTo ? looks.findIndex(({ mix, recipe }) =>
    mix.id === returnTo.mix && recipe.id === returnTo.recipe
  ) : -1;

  useLayoutEffect(() => {
    if (!returnTo) return;
    // The query stays in this tab and owner workspace. Restore it only if the
    // same artwork still matches after edits in the studio.
    let previousQuery = "";
    if (searchable && returnIndex >= 0) {
      try {
        const last = JSON.parse(sessionStorage.getItem(storageKey));
        if (last?.track === track.id && last.mix === returnTo.mix && last.recipe === returnTo.recipe &&
            typeof last.query === "string" && matchVisualizerQuery(last.query)(looks[returnIndex])) {
          previousQuery = last.query;
        }
      } catch { /* Storage is optional for an exact-tile return. */ }
    }
    const needsExpansion = Boolean(previousQuery) || returnIndex >= previewCount;
    if (expanded !== needsExpansion || query !== previousQuery) {
      setQuery(previousQuery);
      setExpanded(needsExpansion);
      return;
    }
    const initialFocus = document.activeElement;
    const frame = requestAnimationFrame(() => {
      const target = returnedTile.current || heading.current;
      if (target && (document.activeElement === initialFocus || document.activeElement === document.body)) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center", inline: "nearest" });
      }
      onReturnHandled(returnIndex < 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [returnTo, returnIndex, expanded, query, searchable, storageKey, track.id, looks, onReturnHandled]);

  useLayoutEffect(() => {
    if (focusSearch.current) search.current?.focus();
    focusSearch.current = false;
  }, [expanded]);

  function openRecipe(event, mix, recipe) {
    const origin = { track: track.id, mix: mix.id, recipe: recipe.id };
    if (!guardLeave(event, origin)) return;
    try {
      if (searchable && expanded && query.trim()) sessionStorage.setItem(storageKey, JSON.stringify({ ...origin, query }));
      else sessionStorage.removeItem(storageKey);
    } catch { /* The link works without browser storage. */ }
  }


  function collapse() {
    const button = toggle.current;
    button?.focus({ preventScroll: true });
    setQuery("");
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
        <h2 ref={heading} tabIndex={-1}>Visualizers <span className="recipe-total">{looks.length}</span></h2>
        {hasMore && (
          <button type="button" className="recipe-disclosure" ref={toggle}
            aria-controls={listId} aria-expanded={expanded}
            aria-label={expanded ? "Show fewer visualizers" : `Show all ${looks.length} visualizers`}
            onClick={expanded ? collapse : event => {
              focusSearch.current = searchable && event.detail === 0;
              setExpanded(true);
            }}>
            {expanded ? "Show fewer" : "Show all"}
          </button>
        )}
        <a onClick={guardLeave} href={createHref} aria-label="Create from this mix">
          <span>Create<span className="recipe-create-context"> from this mix</span></span>
        </a>
      </header>
      {searchable && expanded && (
        <div className="recipe-filter">
          <div className="recipe-filter-field">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="8" cy="8" r="5.5" /><path d="m12 12 5 5" />
            </svg>
            <input type="search" ref={search} aria-label="Find saved visualizers" placeholder="Name, preset or mix"
              maxLength={160} autoComplete="off" value={query} aria-controls={listId}
              aria-describedby={keyboardHintId} aria-keyshortcuts="ArrowDown Enter Escape"
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Escape") {
                  event.preventDefault();
                  setQuery("");
                } else if (event.key === "ArrowDown" || event.key === "Enter") {
                  event.preventDefault();
                  list.current?.querySelector("a")?.focus();
                }
              }} />
            {query && <button type="button" aria-label="Clear search" onClick={() => {
              setQuery("");
              search.current?.focus();
            }}>×</button>}
          </div>
          <small className="recipe-search-hint" id={keyboardHintId}>Press ↓ for the first result.</small>
          <span className="recipe-results" role="status">{filtering &&
            (visibleLooks.length ? visibleLooks.length + " of " + looks.length + " visualizers" : "No matching visualizers")}</span>
        </div>
      )}
      {looks.length ? (
        <div className="recipe-list" id={listId} ref={list}>
          {visibleLooks.map(({ mix, recipe, style, label, status }) => (
            <a key={recipe.id} className="saved-visualizer"
              onClick={event => openRecipe(event, mix, recipe)}
              ref={returnTo?.mix === mix.id && returnTo?.recipe === recipe.id ? returnedTile : null}
              href={studioLink(mix.id, { recipe: recipe.id, returnRecipe: recipe.id })}>
              <RecipeArtwork recipe={recipe} mix={mix} />
              <div>
                <strong>{recipe.name}</strong>
                <small>
                  {style}
                  {" · "}{recipe.settings.aspect}
                </small>
                <small>
                  {label}{" · "}{status}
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
