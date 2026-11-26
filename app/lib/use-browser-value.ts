"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/**
 * Reads a browser-only value (URL, storage) without a setState-in-effect pass.
 * The server render and hydration use `fallback`; React then re-renders with
 * the browser value, so there is no hydration mismatch.
 */
export function useBrowserValue<T extends string | number | boolean | null>(read: () => T, fallback: T): T {
  return useSyncExternalStore(noSubscription, read, () => fallback);
}
