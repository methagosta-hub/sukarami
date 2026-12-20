"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import styles from "./service-studio.module.css";

export function StudioDialog({ title, wide, dirty, saving, onClose, children, footer }: {
  title: string; wide?: boolean; dirty: boolean; saving: boolean;
  onClose: () => void; children: ReactNode; footer: (close: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    const previous = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);
  function close() {
    if (!saving && (!dirty || window.confirm("Buang perubahan yang belum disimpan?"))) onClose();
  }
  return <dialog ref={ref} aria-labelledby="service-studio-dialog-title"
    className={wide ? styles.wideDialog : styles.dialog}
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className={styles.frame}>
      <header className={styles.dialogHeader}>
        <h2 id="service-studio-dialog-title">{title}</h2>
        <button type="button" className="bj-button" aria-label="Tutup dialog" disabled={saving} onClick={close}><X size={18} /></button>
      </header>
      {children}
      <footer className={styles.footer}>{footer(close)}</footer>
    </div>
  </dialog>;
}
