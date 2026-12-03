"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

// A phone keyboard can shrink the visual viewport without resizing the page.
// Measure the actual sticky header and controls, including wrapped track names.
export default function useHookAuditionLayout(enabled, startField, transport) {
  const shortcut = useRef(null);
  const holdingShortcut = useRef(false);
  const [compact, setCompact] = useState(false);
  const [unpinHeader, setUnpinHeader] = useState(false);

  const measure = useCallback(() => {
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
    const player = transport.current.getBoundingClientRect();
    // When the keyboard leaves less than one edit row and one tap target, the
    // full title and Save stay in the page, and can scroll out of the way.
    const unpin = height - header.height < field.height + 44 + 24;
    const keepShortcut = holdingShortcut.current || (shortcut.current !== null && active === shortcut.current);
    // Keep the header clear through pointerup when tapping dismisses the keyboard.
    setUnpinHeader(previous => unpin || (previous && keepShortcut));
    const top = unpin ? viewportTop + 8 : Math.max(viewportTop, header.bottom) + 8;
    const space = bottom - top;
    const needsShortcut = field.bottom - player.top > space;
    // Dismissing the keyboard while pressing Audition must not remove its target.
    setCompact(needsShortcut || keepShortcut);
    if (!editing || space <= 0) return;

    const control = needsShortcut ? shortcut.current?.getBoundingClientRect() : player;
    let first = Math.min(field.top, control?.top ?? field.top);
    let last = Math.max(field.bottom, control?.bottom ?? field.bottom);
    if (last - first > space) {
      first = field.top;
      last = field.bottom;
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
      if (shortcut.current?.contains(event.target)) holdingShortcut.current = true;
      else if (holdingShortcut.current && event.target !== document.body) {
        holdingShortcut.current = false;
        requestAnimationFrame(measure);
      }
    };
    document.addEventListener("pointerdown", rememberTarget, true);
    document.addEventListener("focusin", rememberTarget, true);
    const observer = new ResizeObserver(measure);
    observer.observe(input.closest(".visualizer-studio").querySelector(".studio-header"));
    observer.observe(controls);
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
  return { compact, shortcut, focusStart, unpinHeader: enabled && unpinHeader };
}
