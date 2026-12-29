import { useSyncExternalStore } from "react";

const breakpoint = "(max-width: 760px), (max-height: 500px) and (pointer: coarse)";
function subscribe(update: () => void) {
  const query = window.matchMedia?.(breakpoint);
  query?.addEventListener("change", update);
  return () => query?.removeEventListener("change", update);
}
function getSnapshot() {
  return window.matchMedia?.(breakpoint).matches ?? false;
}
export function useMobile() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
