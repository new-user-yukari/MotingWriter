import { useSyncExternalStore } from "react";
import {
  parseLayouts,
  type LayoutState,
  type WorkspaceLayout,
} from "./workspaceLayout";

// The shelf, settings and the toolbox share a renderer in the account session.
export const layoutKey = "loreweaver.layout.v1";
const listeners = new Set<() => void>();
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
let state: LayoutState;
function snapshot() {
  if (!state) {
    try {
      state = parseLayouts(localStorage.getItem(layoutKey));
    } catch {
      state = parseLayouts(null);
    }
  }
  return state;
}
export function useLayouts() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
export function saveLayouts(next: LayoutState) {
  try {
    localStorage.setItem(layoutKey, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  for (const notify of listeners) notify();
  return true;
}
export function updateLayout(current: WorkspaceLayout) {
  return saveLayouts({ ...snapshot(), current, selected: "" });
}
