"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

// A phone keyboard can shrink the visual viewport without resizing the page.
// Measure the actual sticky header and controls, including wrapped track names.
export default function useHookAuditionLayout(enabled, startField, transport) {
  const actions = useRef(null);
  const compare = useRef(null);
  const holdingShortcut = useRef(false);
  const [compact, setCompact] = useState(false);
  const [unpinHeader, setUnpinHeader] = useState(false);

  const measure = useCallback(({ returning = false } = {}) => {
    const input = startField.current;
    if (!input || !transport.current) return;
    const header = input.closest(".visualizer-studio").querySelector(".studio-header").getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const height = viewport?.height ?? window.innerHeight;
    const bottom = viewportTop + height - 8;
    const active = document.activeElement;
    const editing = active?.matches(".time-field input") && input.closest(".hook-controls").contains(active);
    const field = (editing ? active : input).closest("label").getBoundingClientRect();
    const errorId = editing && active.getAttribute("aria-describedby");
    const error = errorId ? document.getElementById(errorId)?.getBoundingClientRect() : null;
    const player = transport.current.getBoundingClientRect();
    const row = actions.current?.getBoundingClientRect();
    const hasCompare = Boolean(compare.current?.getClientRects().length);
    const editBottom = hasCompare ? Math.max(field.bottom, row.bottom) : field.bottom;
    // When the keyboard leaves less than one edit row and one tap target, the
    // full title and Save stay in the page, and can scroll out of the way.
    const requiredHeight = error ? error.bottom - field.top : field.height + 44;
    const unpin = height - header.height < requiredHeight + 24;
    const keepShortcut = holdingShortcut.current || actions.current?.contains(active);
    // Clearing a validation error must not put the sticky header back over the
    // field and its shortcuts while the producer is correcting the range.
    const headerWouldCoverField = editing && hasCompare && field.top < viewportTop + header.height + 8;
    setUnpinHeader(previous => unpin || (previous && (keepShortcut || headerWouldCoverField)));
    const top = unpin ? viewportTop + 8 : Math.max(viewportTop, header.bottom) + 8;
    const space = bottom - top;
    const needsShortcut = editBottom - player.top > space;
    // Dismissing the keyboard while pressing Audition must not remove its target.
    setCompact(previous => keepShortcut ? previous : needsShortcut);
    if ((!editing && !returning) || space <= 0) return;

    const control = error || (needsShortcut || returning ? (row?.height ? row : field) : player);
    let first = Math.min(field.top, control.top);
    let last = Math.max(editBottom, control.bottom);
    if (last - first > space) {
      first = returning ? control.top : field.top;
      last = returning ? control.bottom : field.bottom;
    }
    if (first < top || last > bottom) {
      const target = top + Math.max(0, (space - (last - first)) / 2);
      window.scrollBy({ top: first - target, behavior: "instant" });
    }
  }, [startField, transport]);

  useLayoutEffect(() => {
    if (!enabled || !startField.current || !transport.current) return;
    const input = startField.current;
    const controls = input.closest(".hook-controls");
    // Touch Safari can dismiss the keyboard and return focus to the page during
    // one tap. Keep the same Play/Pause target until the next interaction.
    const rememberTarget = event => {
      if (event.type === "focusin" && event.target.matches?.(".time-field input") && controls.contains(event.target)) {
        holdingShortcut.current = false;
        measure();
      } else if (actions.current?.contains(event.target)) holdingShortcut.current = true;
      else if (event.target.closest?.(".hook-comparison")) return;
      else if ((holdingShortcut.current || controls.contains(event.relatedTarget)) && event.target !== document.body) {
        holdingShortcut.current = false;
        requestAnimationFrame(measure);
      }
    };
    document.addEventListener("pointerdown", rememberTarget, true);
    document.addEventListener("focusin", rememberTarget, true);
    const observer = new ResizeObserver(measure);
    observer.observe(input.closest(".visualizer-studio").querySelector(".studio-header"));
    // Validation after Enter changes the height below the buttons.
    observer.observe(controls.closest(".hook-editor"));
    observer.observe(transport.current.parentElement);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", measure);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      holdingShortcut.current = false;
      document.removeEventListener("pointerdown", rememberTarget, true);
      document.removeEventListener("focusin", rememberTarget, true);
      observer.disconnect();
      viewport?.removeEventListener("resize", measure);
      window.removeEventListener("resize", measure);
    };
  }, [enabled, startField, transport, measure]);

  useLayoutEffect(() => {
    if (enabled) measure();
  }, [compact, unpinHeader, enabled, measure]);

  function focusStart() {
    startField.current?.focus({ preventScroll: true });
    measure();
  }
  function focusInvalid(input) {
    input.focus({ preventScroll: enabled });
    if (enabled) measure();
  }
  function focusCompare() {
    // A rotation can remove the small-screen control while the dialog is open.
    if (!compare.current?.getClientRects().length) return focusStart();
    compare.current.focus({ preventScroll: true });
    measure({ returning: true });
  }
  return { compact, actions, compare, focusStart, focusCompare, focusInvalid, unpinHeader: enabled && unpinHeader };
}
