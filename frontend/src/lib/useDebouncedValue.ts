// frontend/src/lib/useDebouncedValue.ts
// Generic debounce-a-value hook. Used to replace manual
// useEffect+setTimeout+ref autosave dances with a plain
// `useDebouncedValue(value, delay)` -> feed the result into a mutation's
// useEffect trigger.
import { useEffect, useState } from 'react';

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, delayMs]);

  return debounced;
}

export default useDebouncedValue;
