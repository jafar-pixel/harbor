import { useEffect, useState } from "react";

/**
 * `value` once it has stopped changing for `ms`. The hero follows the remote with this, so
 * moving quickly along a row does not load and draw a new picture for every card passed.
 */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(value, settled)) return;
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
