import { useCallback, useRef, useState } from "react";

/** Annuler / rétablir autour d’une valeur contrôlée. */
export function useHistory<T>(value: T, onChange: (next: T) => void) {
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const [, setTick] = useState(0);

  /** mémorise l’état courant : à appeler une fois avant un geste continu */
  const checkpoint = useCallback(() => {
    past.current = [...past.current.slice(-59), value];
    future.current = [];
    setTick((t) => t + 1);
  }, [value]);

  const commit = useCallback((next: T) => { checkpoint(); onChange(next); }, [checkpoint, onChange]);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (prev === undefined) return;
    future.current.push(value);
    onChange(prev);
    setTick((t) => t + 1);
  }, [value, onChange]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (next === undefined) return;
    past.current.push(value);
    onChange(next);
    setTick((t) => t + 1);
  }, [value, onChange]);

  return { commit, checkpoint, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
