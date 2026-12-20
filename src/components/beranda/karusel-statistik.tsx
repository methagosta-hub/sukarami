"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { StatistikKategori } from "@/lib/statistik-desa";
import styles from "./karusel-statistik.module.css";

type Slide = { title: string; data: StatistikKategori[] };

const presets = {
  organicSpring: { duration: 660, stagger: 48, peak: 1.035 },
  cinematicFlow: { duration: 820, stagger: 44, peak: 1 },
  elasticCascade: { duration: 730, stagger: 58, peak: 1.075 },
  gentleRise: { duration: 500, stagger: 32, peak: 1.014 },
  minimalMotion: { duration: 220, stagger: 0, peak: 1 },
};

const number = new Intl.NumberFormat("id-ID");
const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });
const interval = 8000;

export function KaruselStatistik({ slides, backgroundUrl, preset = "organicSpring" }: {
  slides: Slide[];
  backgroundUrl?: string;
  preset?: keyof typeof presets;
}) {
  const [active, setActive] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [foreground, setForeground] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touch, setTouch] = useState(false);
  const [progress, setProgress] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const target = useRef(0);
  const transition = useRef<number | undefined>(undefined);
  const maskId = useId();
  const animation = presets[preset];
  const elapsed = useRef(-animation.duration);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReduced(motion.matches);
    const syncVisibility = () => setForeground(!document.hidden);
    syncMotion();
    syncVisibility();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncVisibility);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    if (panel.current) observer.observe(panel.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncVisibility);
      window.clearTimeout(transition.current);
    };
  }, []);

  const navigate = useCallback((step: number) => {
    target.current = (target.current + step + slides.length) % slides.length;
    window.clearTimeout(transition.current);
    elapsed.current = -animation.duration;
    setProgress(0);
    setSelected(null);
    const commit = () => {
      setActive(target.current);
      setExiting(false);
    };
    if (reduced) {
      commit();
    } else {
      setExiting(true);
      transition.current = window.setTimeout(commit, 210);
    }
  }, [animation.duration, slides.length, reduced]);

  const running = visible && foreground && !paused && !hover && !focus && !touch && !reduced && !exiting;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      elapsed.current += 100;
      if (elapsed.current >= interval) {
        window.clearInterval(timer);
        navigate(1);
      } else {
        setProgress(Math.max(0, elapsed.current / interval));
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [active, navigate, running]);

  const slide = slides[active];
  const total = slide.data.reduce((sum, item) => sum + item.jumlah, 0);
  const max = Math.max(1, ...slide.data.map((item) => item.jumlah));
  const column = 100 / Math.max(1, slide.data.length);
  const detail = selected === null ? undefined : slide.data[selected];

  function describe(item: StatistikKategori) {
    return `${item.label} · ${number.format(item.jumlah)}${total ? ` (${percent.format(item.jumlah / total)})` : ""}`;
  }

  return (
    <div
      ref={panel}
      className={styles.panel}
      role="region"
      aria-label="Karusel statistik kependudukan"
      data-exiting={exiting}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onFocusCapture={() => setFocus(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false); }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        if (event.target instanceof HTMLElement && event.target.hasAttribute("data-stat-scroll")) return;
        event.preventDefault();
        navigate(event.key === "ArrowLeft" ? -1 : 1);
      }}
      onTouchStart={(event) => {
        setTouch(true);
        const scroller = (event.target as Element).closest<HTMLElement>("[data-stat-scroll]");
        const first = event.touches[0];
        swipe.current = scroller && scroller.scrollWidth > scroller.clientWidth ? null : { x: first.clientX, y: first.clientY };
      }}
      onTouchEnd={(event) => {
        setTouch(false);
        const start = swipe.current;
        swipe.current = null;
        if (!start) return;
        const point = event.changedTouches[0];
        const dx = point.clientX - start.x;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(point.clientY - start.y)) navigate(dx < 0 ? 1 : -1);
      }}
      onTouchCancel={() => { setTouch(false); swipe.current = null; }}
    >
      <div className={styles.header}>
        <div aria-live={running ? "off" : "polite"}>
          <h3>{slide.title}</h3>
          <p>{slide.data.length ? `${number.format(total)} penduduk` : "Data belum tersedia"}</p>
        </div>
        <div className={styles.controls}>
          <button type="button" aria-label="Statistik sebelumnya" onClick={() => navigate(-1)}><ChevronLeft size={19} /></button>
          <span aria-label={`Slide ${active + 1} dari ${slides.length}`}>{active + 1} / {slides.length}</span>
          <button type="button" aria-label="Statistik berikutnya" onClick={() => navigate(1)}><ChevronRight size={19} /></button>
          {!reduced && <button type="button" aria-label={paused ? "Putar otomatis" : "Jeda putar otomatis"} onClick={() => setPaused(!paused)}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
        </div>
      </div>
      <div className={styles.progress} aria-hidden="true"><span style={{ transform: `scaleX(${progress})` }} /></div>
      <div className={styles.scroll} key={active} data-stat-scroll tabIndex={slide.data.length > 5 ? 0 : undefined} role="group" aria-label={slide.title}>
        <div className={styles.scene} style={{
          minWidth: Math.max(0, slide.data.length * 76),
          "--bar-duration": `${animation.duration}ms`,
          "--bar-peak": animation.peak,
        } as CSSProperties}>
          {backgroundUrl && <Image className={styles.image} src={backgroundUrl} alt="" fill unoptimized />}
          <svg className={styles.mask} aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <mask id={maskId}>
                <rect width="100" height="100" fill="white" />
                {slide.data.map((item, index) => {
                  const height = item.jumlah / max * 66;
                  return <rect key={index} className={styles.cutout} x={(index + 0.18) * column} y={85 - height} width={column * 0.64} height={height} rx={Math.min(column * 0.07, 0.75)} fill="black"
                    style={{ "--bar-delay": `${Math.min(index, 8) * animation.stagger}ms`, opacity: selected === null || selected === index ? 1 : 0.66 } as CSSProperties} />;
                })}
              </mask>
            </defs>
            <rect width="100" height="100" fill="var(--v-night-deep, #101127)" opacity=".73" mask={`url(#${maskId})`} />
          </svg>
          {slide.data.length ? (
            <ul className={styles.bars}>
              {slide.data.map((item, index) => (
                <li key={`${item.label}-${index}`}>
                  <button type="button" title={describe(item)} aria-label={describe(item)}
                    style={{ "--bar-height": `${item.jumlah / max * 66}%` } as CSSProperties}
                    onPointerEnter={() => setSelected(index)}
                    onPointerLeave={() => setSelected(null)}
                    onFocus={() => setSelected(index)}
                    onBlur={() => setSelected(null)}
                    onClick={() => setSelected(index)}>
                    <strong>{number.format(item.jumlah)}</strong>
                    <span>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className={styles.empty}>Data belum tersedia.</p>}
        </div>
      </div>
      <div className={styles.detail} aria-live="polite">{detail ? describe(detail) : "Pilih batang untuk melihat rinciannya."}</div>
    </div>
  );
}
