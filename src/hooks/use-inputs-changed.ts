import { useState } from "react";

// A form or table can reset its own local state before rendering a new record.
// Compare by identity, just as React does for hook dependencies.
export function useInputsChanged(...inputs: readonly unknown[]): boolean {
  const [previous, setPrevious] = useState<readonly unknown[] | null>(null);
  const changed = previous === null || inputs.length !== previous.length ||
    inputs.some((value, index) => !Object.is(value, previous[index]));
  if (changed) setPrevious(inputs);
  return changed;
}
