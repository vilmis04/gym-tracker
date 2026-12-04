"use client";

import { useEffect, useRef, type PointerEvent } from "react";

import type { LongPressHandlers } from "./use-long-press.types";

/**
 * Calls `onLongPress` when a finger rests on the element for half a second
 * without moving (a scroll cancels it), and on `contextmenu` (Android's own
 * long press, a right click on desktop), whose browser menu it suppresses.
 * iOS Safari fires no `contextmenu` on long press, hence the timer. Only a
 * shortcut (E05-T04: the buddy row's ⋯ menu): the same action must also be
 * reachable by a button, for keyboards and screen readers.
 */
export function useLongPress(onLongPress: () => void): LongPressHandlers {
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const startRef = useRef({ x: 0, y: 0 });
  const onLongPressRef = useRef(onLongPress);

  useEffect(() => {
    onLongPressRef.current = onLongPress;
  }, [onLongPress]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const cancel = () => clearTimeout(timerRef.current);

  return {
    onPointerDown: (event) => {
      if (event.pointerType !== "touch") return;
      cancel();
      startRef.current = { x: event.clientX, y: event.clientY };
      timerRef.current = setTimeout(
        () => onLongPressRef.current(),
        LONG_PRESS_MILLISECONDS,
      );
    },
    onPointerMove: (event: PointerEvent) => {
      const distance = Math.hypot(
        event.clientX - startRef.current.x,
        event.clientY - startRef.current.y,
      );
      if (distance > MOVE_TOLERANCE_PIXELS) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (event) => {
      event.preventDefault();
      cancel();
      onLongPressRef.current();
    },
  };
}

// About the platforms' own long-press delay.
const LONG_PRESS_MILLISECONDS = 500;

// A finger wobbles a little; more than this is a scroll or a swipe.
const MOVE_TOLERANCE_PIXELS = 10;
