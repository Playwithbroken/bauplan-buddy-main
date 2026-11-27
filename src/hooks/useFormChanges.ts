import { useState } from 'react';

/** Owner state, including custom controls, remains authoritative while fields are disabled. */
export function useFormChanges<T extends object>(value: T) {
  const serialized = JSON.stringify(value);
  const [baseline, setBaseline] = useState(serialized);
  return {
    dirty: serialized !== baseline,
    markSaved: (nextValue?: T) => setBaseline(nextValue === undefined ? serialized : JSON.stringify(nextValue)),
  };
}
