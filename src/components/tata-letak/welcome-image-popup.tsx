"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";

type WelcomeImagePopupProps = {
  imageUrl: string;
  mobileImageUrl?: string;
  desktopImageUrl?: string;
  imageAlt?: string;
  version: string;
};

// Navigating between the public route groups can remount this component.
let enteringFromPopup = false;

function skipHomepagePopup() {
  const skip = enteringFromPopup;
  enteringFromPopup = false;
  return skip;
}

export function WelcomeImagePopup(props: WelcomeImagePopupProps) {
  const isHomepage = usePathname() === "/";
  const router = useRouter();

  function goHome() {
    if (isHomepage) {
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    enteringFromPopup = true;
    router.push("/");
  }

  return <WelcomeImageDialog key={isHomepage ? "homepage" : "public"} {...props} showEveryVisit={isHomepage} goHome={goHome} />;
}

function WelcomeImageDialog({
  imageUrl,
  mobileImageUrl,
  desktopImageUrl,
  imageAlt,
  version,
  showEveryVisit,
  goHome,
}: WelcomeImagePopupProps & { showEveryVisit: boolean; goHome: () => void }) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ pointer: number; start: number; distance: number } | null>(null);
  const thumb = useRef<HTMLSpanElement>(null);

  function resetDrag() {
    drag.current = null;
    setOffset(0);
  }

  const closePopup = useCallback(() => {
    try {
      window.localStorage.setItem(`bandar-jaya-welcome-popup:${version}`, "dismissed");
    } catch {
      // Penutupan tetap berjalan bila penyimpanan browser tidak tersedia.
    }
    setOpen(false);
  }, [version]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (showEveryVisit && skipHomepagePopup()) return;
      if (!showEveryVisit) {
        try {
          if (window.localStorage.getItem(`bandar-jaya-welcome-popup:${version}`) === "dismissed") return;
        } catch {
          // Pop-up tetap dapat ditampilkan jika storage browser tidak tersedia.
        }
      }
      setOpen(true);
    });

    const handlePageShow = (event: PageTransitionEvent) => {
      if (showEveryVisit && event.persisted) setOpen(true);
    };
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [showEveryVisit, version]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePopup();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, closePopup]);

  if (!open || !imageUrl) return null;

  return (
    <div className="welcome-image-popup" role="presentation">
      <div className="welcome-image-popup__dialog" role="dialog" aria-modal="true" aria-label="Pengumuman Pemerintah Desa Sukarami">
        <button
          type="button"
          className="welcome-image-popup__close"
          aria-label="Tutup pengumuman"
          onClick={closePopup}
        >
          <X size={20} strokeWidth={2.2} />
        </button>
        <picture>
          {mobileImageUrl && <source media="(max-width: 767px)" srcSet={mobileImageUrl} />}
          {desktopImageUrl && <source media="(min-width: 768px)" srcSet={desktopImageUrl} />}
          <Image src={imageUrl} alt={imageAlt || "Pengumuman Pemerintah Desa Sukarami"} width={1100} height={1100} unoptimized />
        </picture>
        <button
          type="button"
          className="welcome-image-popup__slide"
          aria-label="Buka beranda dan tutup pengumuman"
          onClick={(event) => {
            if (event.detail !== 0) return;
            closePopup();
            goHome();
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0 || !thumb.current) return;
            const distance = event.currentTarget.clientWidth - thumb.current.offsetWidth - 8;
            drag.current = { pointer: event.pointerId, start: event.clientX, distance };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const active = drag.current;
            if (active?.pointer !== event.pointerId) return;
            setOffset(Math.min(active.distance, Math.max(0, event.clientX - active.start)));
          }}
          onPointerUp={(event) => {
            const active = drag.current;
            if (active?.pointer !== event.pointerId) return;
            const completed = event.clientX - active.start >= active.distance * 0.75;
            resetDrag();
            if (completed) {
              closePopup();
              goHome();
            }
          }}
          onLostPointerCapture={resetDrag}
        >
          <span aria-hidden="true">Geser ke beranda</span>
          <span ref={thumb} className="welcome-image-popup__thumb" style={{ transform: `translateX(${offset}px)` }}>
            <ArrowRight size={21} aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>
  );
}
