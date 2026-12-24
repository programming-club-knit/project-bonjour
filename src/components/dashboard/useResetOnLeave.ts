"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * Next keeps the last few pages alive (hidden) after you leave them, so a form that was
 * saved would still be filled in, or stuck on "Saved", the next time it is opened.
 *
 * Put `resetKey` on the screen as its React key and call `finish` once it has been saved:
 * the screen is rebuilt from scratch when it is left. Leaving without saving keeps what
 * was typed.
 */
export function useResetOnLeave() {
  const [resetKey, setResetKey] = useState(0);
  const finished = useRef(false);

  // The cleanup runs when the page is hidden.
  useLayoutEffect(
    () => () => {
      if (!finished.current) return;
      finished.current = false;
      setResetKey((k) => k + 1);
    },
    []
  );

  const finish = useCallback(() => {
    finished.current = true;
  }, []);

  return { resetKey, finish };
}
