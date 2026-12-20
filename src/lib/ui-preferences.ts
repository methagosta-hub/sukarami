import { useSyncExternalStore } from "react";

export type InternalUiMode = "classic" | "workflow-os";

export const INTERNAL_UI_MODE_KEY = "bj-ui:mode";
export const INTERNAL_UI_MODE_EVENT = "bj-ui:mode-change";
export const UI_LAYOUT_RESET_EVENT = "bj-ui:reset-layout";

export function runtimeUiMode(): InternalUiMode {
  return process.env.NEXT_PUBLIC_INTERNAL_UI_MODE === "classic" ? "classic" : "workflow-os";
}

function getStoredUiMode(): InternalUiMode {
  if (typeof window === "undefined") return runtimeUiMode();
  const queryMode = new URL(window.location.href).searchParams.get("ui_mode");
  if (queryMode === "classic" || queryMode === "workflow-os") return queryMode;
  let stored: string | null = null;
  try { stored = window.localStorage.getItem(INTERNAL_UI_MODE_KEY); } catch { /* browser storage may be disabled */ }
  return stored === "classic" || stored === "workflow-os" ? stored : runtimeUiMode();
}

function subscribeUiMode(callback: () => void) {
  window.addEventListener(INTERNAL_UI_MODE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(INTERNAL_UI_MODE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useInternalUiMode() {
  return useSyncExternalStore(subscribeUiMode, getStoredUiMode, runtimeUiMode);
}

export function setInternalUiMode(mode: InternalUiMode) {
  window.localStorage.setItem(INTERNAL_UI_MODE_KEY, mode);
  const url = new URL(window.location.href);
  if (url.searchParams.has("ui_mode")) {
    url.searchParams.delete("ui_mode");
    window.history.replaceState(null, "", url);
  }
  window.dispatchEvent(new CustomEvent(INTERNAL_UI_MODE_EVENT, { detail: mode }));
}

export function resetUiLayoutPreferences() {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && /^(bj-ui:|bj-layout:|bj-workspace:|bj-table:|bj-filter:)/.test(key)) keys.push(key);
      if (key?.startsWith("bj-popmap-locked-layers:")) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
    window.localStorage.setItem("bandar-jaya-theme", "forest");
  } catch {
    // Keep the app usable when browser storage is disabled; the events still refresh mounted UI.
  }
  const url = new URL(window.location.href);
  if (url.searchParams.has("ui_mode")) {
    url.searchParams.delete("ui_mode");
    window.history.replaceState(null, "", url);
  }
  window.dispatchEvent(new Event("bj-theme:reset"));
  window.dispatchEvent(new Event(UI_LAYOUT_RESET_EVENT));
  window.dispatchEvent(new CustomEvent(INTERNAL_UI_MODE_EVENT, { detail: runtimeUiMode() }));
}
