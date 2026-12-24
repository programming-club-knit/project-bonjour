"use client";

import { useEffect, useState } from "react";

/**
 * Lets a search box update instantly while only committing (e.g. to the URL)
 * 300 ms after the last keystroke. Re-syncs if the committed value changes
 * from elsewhere, such as the back button.
 */
export function useDebouncedSearch(
  committed: string,
  commit: (value: string) => void,
  delay = 300
) {
  const [input, setInput] = useState(committed);
  const [lastCommitted, setLastCommitted] = useState(committed);
  // What this box last sent. When it comes back as `committed`, that's our own search
  // arriving, and the person may have typed more since, so the box is left alone.
  const [sent, setSent] = useState<string | null>(null);

  // The value changed without typing (back button): show it.
  if (committed !== lastCommitted) {
    setLastCommitted(committed);
    if (committed === sent) setSent(null);
    else setInput(committed);
  }

  useEffect(() => {
    const next = input.trim();
    if (next === committed) return;
    const timer = setTimeout(() => {
      setSent(next);
      commit(next);
    }, delay);
    return () => clearTimeout(timer);
  }, [input, committed, commit, delay]);

  return [input, setInput] as const;
}
