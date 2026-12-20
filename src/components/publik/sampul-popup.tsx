"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The shared popup mounts after its own frequency and session checks.
export function SampulPopup({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current!;
    let previous: HTMLElement | null = null;
    function sync() {
      const dialog = root.querySelector('[role="dialog"]');
      if (dialog && !dialog.contains(document.activeElement)) {
        previous = document.activeElement as HTMLElement;
        dialog.querySelector("button")?.focus();
      } else if (!dialog) {
        previous?.focus({ preventScroll:true });
        previous = null;
      }
    }
    const observer = new MutationObserver(sync);
    observer.observe(root, {childList:true, subtree:true});
    sync();
    return () => observer.disconnect();
  }, []);
  return <div ref={host} onKeyDown={event => {
    if (event.key !== "Tab") return;
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const first = buttons[0];
    const last = buttons.at(-1);
    if (event.target === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }}>{children}</div>;
}
