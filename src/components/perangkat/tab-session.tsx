"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { PERANGKAT_TAB_SESSION } from "@/lib/supabase/perangkat-session";

function subscribe(callback: () => void) {
  window.addEventListener("pageshow", callback);
  return () => window.removeEventListener("pageshow", callback);
}

function readTabSession() {
  try {
    return sessionStorage.getItem(PERANGKAT_TAB_SESSION);
  } catch {
    return null;
  }
}

export function PerangkatTabSession({ userId, children }: { userId: string; children: ReactNode }) {
  const loggedInUser = useSyncExternalStore(subscribe, readTabSession, () => undefined);

  useEffect(() => {
    if (loggedInUser !== undefined && loggedInUser !== userId) {
      window.location.replace("/perangkat/login");
    }
  }, [loggedInUser, userId]);

  return loggedInUser === userId ? children : null;
}
