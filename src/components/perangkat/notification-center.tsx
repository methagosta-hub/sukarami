"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, ChevronRight, Circle, LoaderCircle, Volume2, VolumeX, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PerangkatContext } from "@/lib/perangkat";

type NotificationRow = {
  id: string;
  judul: string;
  pesan: string;
  kategori: string;
  tautan: string | null;
  data: Record<string, unknown> | null;
  dibaca: boolean;
  dibuat_pada: string;
};

type Props = { context: PerangkatContext };

const DEVICE_SOUND_KEY = "bandar-jaya-notification-sound";
export const DASHBOARD_REQUESTS_CHANGED = "bandar-jaya:dashboard-requests-changed";

const formatTime = (value: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

function centralTaskHref(tautan: string | null) {
  if (!tautan) return "/perangkat/notifikasi";
  try {
    const target = new URL(tautan, window.location.origin);
    if (target.origin !== window.location.origin || !target.pathname.startsWith("/perangkat/")) {
      return "/perangkat/notifikasi";
    }
    const requestId = target.searchParams.get("permohonan");
    const letterId = target.searchParams.get("surat");
    if (target.pathname === "/perangkat/pelayanan-kependudukan" && requestId) {
      return "/perangkat/dashboard?permohonan=" + encodeURIComponent(requestId);
    }
    if (target.pathname === "/perangkat/penandatanganan" && letterId) {
      return "/perangkat/dashboard?surat=" + encodeURIComponent(letterId);
    }
    const draftMatch = target.pathname.match(/^\/perangkat\/surat-arsip\/draft\/([^/]+)$/);
    if (draftMatch) {
      return "/perangkat/dashboard?surat=" + encodeURIComponent(draftMatch[1]);
    }
    return target.pathname + target.search + target.hash;
  } catch {
    return "/perangkat/notifikasi";
  }
}

type SpeechFeedback = (status: "started" | "ended" | "error", detail?: string) => void;

const NOTIFICATION_FIELDS = "id,judul,pesan,kategori,tautan,data,dibaca,dibuat_pada,desa_id,auth_user_id";
const NOTIFICATION_LIMIT = 40;
const FALLBACK_INTERVAL = 5_000;
const REALTIME_SYNC_INTERVAL = 30_000;
const CONNECTION_LABELS = {
  connecting: "Menghubungkan...",
  reconnecting: "Menghubungkan kembali...",
  live: "Terhubung real-time",
  fallback: "Mode sinkronisasi cadangan",
  unavailable: "Koneksi bermasalah",
};

type IncomingNotification = NotificationRow & { desa_id: string; auth_user_id: string };
type SpeechMessage = { text: string; feedback: SpeechFeedback };

let nextChannelId = 0;

function speechErrorMessage(detail?: string) {
  if (detail === "not-allowed") {
    return "Browser memblokir suara otomatis. Izinkan suara untuk situs ini, lalu nonaktifkan dan aktifkan kembali suara notifikasi.";
  }
  if (detail === "not-supported") return "Browser ini belum mendukung suara otomatis.";
  if (detail === "voice-unavailable") return "Suara pilihan tidak tersedia. Periksa pengaturan suara sistem.";
  return "Suara notifikasi gagal diputar. Periksa output audio dan dukungan text-to-speech.";
}

function startIndonesianSpeech(text: string, feedback: SpeechFeedback) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    feedback("error", "not-supported");
    return;
  }

  try {
    const synthesis = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "id-ID";
    utterance.rate = 0.94;
    utterance.pitch = 1;

    const voices = synthesis.getVoices();
    const voice = voices.find((item) => item.lang.toLowerCase().startsWith("id"))
      ?? voices.find((item) => item.default)
      ?? voices[0];
    if (voice) utterance.voice = voice;

    utterance.onstart = () => feedback("started");
    utterance.onend = () => feedback("ended");
    utterance.onerror = (event) => feedback("error", event.error);
    synthesis.resume();
    synthesis.speak(utterance);
    return utterance;
  } catch (error) {
    feedback("error", error instanceof Error ? error.message : "speech-start-failed");
  }
}

export function NotificationCenter({ context }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [speechMessage, setSpeechMessage] = useState("");
  const [connection, setConnection] = useState<keyof typeof CONNECTION_LABELS>("connecting");
  const [busy, setBusy] = useState(false);
  const speechPreference = useRef(false);
  const speechBlocked = useRef(false);
  const speechQueue = useRef<SpeechMessage[]>([]);
  const activeSpeech = useRef<{ utterance?: SpeechSynthesisUtterance } | null>(null);
  const syncNotifications = useRef<(() => void) | null>(null);

  const { authUserId, desaId } = context;
  const storageKey = DEVICE_SOUND_KEY + ":" + authUserId;
  const unreadCount = items.filter((item) => !item.dibaca).length;
  const refreshRoute = useEffectEvent(() => router.refresh());

  const playNextSpeech = useCallback(function playNextSpeech() {
    if (!speechPreference.current || activeSpeech.current) return;
    const message = speechQueue.current.shift();
    if (!message) return;

    const playback: { utterance?: SpeechSynthesisUtterance } = {};
    activeSpeech.current = playback;
    playback.utterance = startIndonesianSpeech(message.text, (status, detail) => {
      if (activeSpeech.current !== playback) return;
      message.feedback(status, detail);
      if (status === "started") return;
      activeSpeech.current = null;
      queueMicrotask(playNextSpeech);
    });
  }, []);

  const clearSpeech = useCallback(() => {
    speechQueue.current = [];
    if (!activeSpeech.current) return;
    activeSpeech.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    const enabled = window.localStorage.getItem(storageKey) === "true";
    speechPreference.current = enabled;
    speechBlocked.current = false;
    setSpeechEnabled(enabled);
  }, [storageKey]);

  useEffect(() => {
    const controller = new AbortController();
    const openedAt = Date.now();
    const seenIds = new Set<string>();
    const channelSuffix = desaId + "-" + authUserId + "-" + ++nextChannelId;
    let notificationChannel: ReturnType<typeof supabase.channel> | undefined;
    let activityChannel: ReturnType<typeof supabase.channel> | undefined;
    let realtime: "connecting" | "live" | "reconnecting" = "connecting";
    let syncResult: "pending" | "success" | "failed" = "pending";
    let pollTimer: number | undefined;
    let rejoinTimer: number | undefined;
    let refreshTimer: number | undefined;
    let lastRefresh = 0;
    let refreshRequests = false;
    let newestSyncedAt = openedAt;
    let inFlight = false;
    let syncAgain = false;

    const updateConnection = () => {
      if (!navigator.onLine) setConnection("unavailable");
      else if (realtime === "live") setConnection("live");
      else if (syncResult === "failed") setConnection("unavailable");
      else if (realtime === "connecting" && Date.now() - openedAt < FALLBACK_INTERVAL) setConnection("connecting");
      else setConnection(syncResult === "success" ? "fallback" : "reconnecting");
    };

    const refreshDashboard = (requestsChanged = false) => {
      if (controller.signal.aborted) return;
      refreshRequests ||= requestsChanged;
      if (refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        lastRefresh = Date.now();
        if (refreshRequests) {
          refreshRequests = false;
          window.dispatchEvent(new CustomEvent(DASHBOARD_REQUESTS_CHANGED, { detail: desaId }));
        }
        refreshRoute();
      }, Math.max(200, 750 - (Date.now() - lastRefresh)));
    };

    const receiveNotifications = (incoming: IncomingNotification[], fromRealtime = false) => {
      const rows = incoming.filter((row) => row.desa_id === desaId && row.auth_user_id === authUserId);
      if (rows.length === 0) return;

      const added = rows.filter((row) => {
        if (seenIds.has(row.id)) return false;
        seenIds.add(row.id);
        return fromRealtime || Date.parse(row.dibuat_pada) >= openedAt;
      });

      setItems((current) => {
        const byId = new Map(current.map((row) => [row.id, row]));
        for (const row of rows) {
          const previous = byId.get(row.id);
          byId.set(row.id, previous?.dibaca && !row.dibaca ? { ...row, dibaca: true } : row);
        }
        return [...byId.values()]
          .sort((first, second) => Date.parse(second.dibuat_pada) - Date.parse(first.dibuat_pada)
            || first.id.localeCompare(second.id))
          .slice(0, NOTIFICATION_LIMIT);
      });

      if (added.length === 0) return;
      refreshDashboard(true);
      if (!speechPreference.current || speechBlocked.current) return;

      for (const row of added) {
        const data = row.data;
        if (data?.suara_aktif === false || typeof data?.speech_text !== "string") continue;
        const text = data.speech_text.trim();
        if (!text) continue;
        speechQueue.current.push({
          text,
          feedback(status, detail) {
            if (status === "started") setSpeechMessage("Suara notifikasi aktif.");
            if (status === "error") {
              if (detail === "not-allowed") {
                speechBlocked.current = true;
                speechQueue.current = [];
              }
              setSpeechMessage(speechErrorMessage(detail));
            }
          },
        });
      }
      playNextSpeech();
    };

    const scheduleSync = (delay = realtime === "live" ? REALTIME_SYNC_INTERVAL : FALLBACK_INTERVAL) => {
      window.clearTimeout(pollTimer);
      if (!navigator.onLine || document.hidden || controller.signal.aborted) return;
      pollTimer = window.setTimeout(sync, delay);
    };

    async function sync() {
      if (controller.signal.aborted || !navigator.onLine || inFlight) return;
      inFlight = true;
      window.clearTimeout(pollTimer);

      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
        const query = () => supabase.from("notifikasi")
          .select(NOTIFICATION_FIELDS)
          .eq("desa_id", desaId)
          .eq("auth_user_id", authUserId)
          .order("dibuat_pada", { ascending: false })
          .order("id")
          .limit(NOTIFICATION_LIMIT)
          .abortSignal(signal);

        const { data, error } = await query();
        if (error) throw error;

        const rows = (data ?? []) as IncomingNotification[];
        // Include late commits near the last sync and page through bursts larger than the popover.
        const floor = new Date(Math.max(openedAt, newestSyncedAt - 10_000)).toISOString();
        let batch = rows;
        while (batch.length === NOTIFICATION_LIMIT) {
          const tail = batch[batch.length - 1];
          if (Date.parse(tail.dibuat_pada) < Date.parse(floor)) break;
          const { data: older, error: pageError } = await query()
            .gte("dibuat_pada", floor)
            .or("dibuat_pada.lt." + tail.dibuat_pada + ",and(dibuat_pada.eq." + tail.dibuat_pada + ",id.gt." + tail.id + ")");
          if (pageError) throw pageError;
          batch = (older ?? []) as IncomingNotification[];
          rows.push(...batch);
        }

        if (controller.signal.aborted) return;
        if (rows[0]) newestSyncedAt = Math.max(newestSyncedAt, Date.parse(rows[0].dibuat_pada));
        // Live inserts can arrive during this query. Merging by ID keeps them in the list.
        receiveNotifications(rows.reverse());
        syncResult = "success";
        setLoadError("");
      } catch {
        if (controller.signal.aborted) return;
        syncResult = "failed";
        setLoadError("Gagal menyinkronkan notifikasi. Periksa koneksi dan sesi masuk, lalu coba lagi.");
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) {
          setLoading(false);
          updateConnection();
          scheduleSync(syncAgain ? 0 : undefined);
          syncAgain = false;
        }
      }
    }

    const recover = () => {
      if (inFlight) syncAgain = true;
      else void sync();
    };

    const updateRealtime = (state: typeof realtime) => {
      const changed = realtime !== state;
      realtime = state;
      updateConnection();
      if (changed) recover();
    };

    const connectNotifications = () => {
      notificationChannel = supabase.channel("notifications-" + channelSuffix)
        .on("postgres_changes", {
          event: "INSERT",
          schema: "public",
          table: "notifikasi",
          filter: "auth_user_id=eq." + authUserId,
        }, (payload) => {
          if (controller.signal.aborted) return;
          const row = payload.new as IncomingNotification;
          if (row.desa_id !== desaId || row.auth_user_id !== authUserId) return;
          updateRealtime("live");
          receiveNotifications([row], true);
        })
        .on("system", {}, (payload) => {
          if (controller.signal.aborted || payload.extension !== "postgres_changes") return;
          updateRealtime(payload.status === "ok" ? "live" : "reconnecting");
        })
        .subscribe((status) => {
          if (controller.signal.aborted) return;
          updateRealtime(status === "SUBSCRIBED" ? "live" : "reconnecting");
          // The client rejoins on transport errors. A server-closed channel needs a new join.
          if (status === "CLOSED" && rejoinTimer === undefined) {
            rejoinTimer = window.setTimeout(() => {
              rejoinTimer = undefined;
              connectNotifications();
            }, FALLBACK_INTERVAL);
          }
        });
    };

    const resumeSync = () => {
      if (!document.hidden) void sync();
    };

    const networkChanged = () => {
      if (!navigator.onLine) {
        realtime = "reconnecting";
        syncResult = "pending";
        window.clearTimeout(pollTimer);
      }
      updateConnection();
      if (navigator.onLine) recover();
    };

    syncNotifications.current = () => void sync();
    document.addEventListener("visibilitychange", resumeSync);
    window.addEventListener("focus", resumeSync);
    window.addEventListener("online", networkChanged);
    window.addEventListener("offline", networkChanged);

    // Skip the transient setup that React discards before remounting effects in development.
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setLoadError("");
      setItems([]);
      updateConnection();
      connectNotifications();
      activityChannel = supabase.channel("dashboard-live-" + channelSuffix);
      for (const table of [
        "permohonan_layanan",
        "lampiran_permohonan",
        "jawaban_formulir_permohonan",
        "tindakan_persetujuan",
        "alur_penandatanganan_surat",
        "surat_terbit",
        "pengaitan_akun_penduduk",
        "pengaduan_masyarakat",
        "disposisi_surat",
        "surat_masuk",
        "surat_keluar",
        "permohonan_informasi_publik",
        "usulan_masyarakat",
        "peristiwa_kependudukan",
      ]) {
        activityChannel.on("postgres_changes", {
          event: "*",
          schema: "public",
          table,
          filter: "desa_id=eq." + desaId,
        }, () => refreshDashboard(table === "permohonan_layanan"));
      }
      activityChannel.subscribe();
      if (navigator.onLine) void sync();
      else {
        setLoading(false);
        setLoadError("Koneksi sedang offline. Notifikasi akan disinkronkan saat koneksi pulih.");
      }
    });

    return () => {
      controller.abort();
      clearSpeech();
      window.clearTimeout(pollTimer);
      window.clearTimeout(rejoinTimer);
      window.clearTimeout(refreshTimer);
      document.removeEventListener("visibilitychange", resumeSync);
      window.removeEventListener("focus", resumeSync);
      window.removeEventListener("online", networkChanged);
      window.removeEventListener("offline", networkChanged);
      syncNotifications.current = null;
      if (notificationChannel) void supabase.removeChannel(notificationChannel);
      if (activityChannel) void supabase.removeChannel(activityChannel);
    };
  }, [authUserId, clearSpeech, desaId, playNextSpeech, supabase]);

  const toggleSpeech = () => {
    const updatePreference = (enabled: boolean) => {
      speechPreference.current = enabled;
      window.localStorage.setItem(storageKey, String(enabled));
      setSpeechEnabled(enabled);
    };

    if (speechPreference.current) {
      updatePreference(false);
      clearSpeech();
      setSpeechMessage("Suara notifikasi dinonaktifkan.");
      return;
    }

    updatePreference(true);
    speechBlocked.current = false;
    setSpeechMessage("Mengaktifkan suara notifikasi...");
    speechQueue.current.push({
      text: "Assalamu'alaikum. Suara notifikasi Dashboard Perangkat Desa Sukarami telah diaktifkan. Setiap informasi penting akan dibacakan melalui perangkat ini.",
      feedback(status, detail) {
        if (status === "started") setSpeechMessage("Suara notifikasi aktif.");
        if (status === "error") {
          updatePreference(false);
          speechQueue.current = [];
          setSpeechMessage(speechErrorMessage(detail));
        }
      },
    });
    // Start the test within the click so the browser can associate it with user activation.
    playNextSpeech();
  };

  const markRead = async (row: NotificationRow) => {
    if (row.dibaca) return;
    const { error } = await supabase
      .from("notifikasi")
      .update({ dibaca: true, dibaca_pada: new Date().toISOString() })
      .eq("id", row.id)
      .eq("auth_user_id", context.authUserId);
    if (!error) {
      setItems((current) => current.map((item) =>
        item.id === row.id ? { ...item, dibaca: true } : item,
      ));
    }
  };

  const markAllRead = async () => {
    if (unreadCount === 0 || busy) return;
    setBusy(true);
    const { error } = await supabase
      .from("notifikasi")
      .update({ dibaca: true, dibaca_pada: new Date().toISOString() })
      .eq("desa_id", context.desaId)
      .eq("auth_user_id", context.authUserId)
      .eq("dibaca", false);
    if (!error) setItems((current) => current.map((item) => ({ ...item, dibaca: true })));
    setBusy(false);
  };

  const openNotification = async (row: NotificationRow) => {
    await markRead(row);
    setOpen(false);
    router.push(centralTaskHref(row.tautan));
  };

  return (
    <div className="bj-notification-center">
      <button
        className={"bj-icon-button bj-notification-trigger" + (open ? " is-open" : "")}
        type="button"
        aria-label="Buka pusat notifikasi"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={18} />
        {unreadCount > 0 && <span className="bj-notification-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && (
        <>
          <button
            type="button"
            className="bj-notification-backdrop"
            aria-label="Tutup notifikasi"
            onClick={() => setOpen(false)}
          />
          <section className="bj-notification-popover" aria-label="Pusat notifikasi">
            <header className="bj-notification-popover__header">
              <div>
                <span className="bj-eyebrow">PUSAT INFORMASI</span>
                <h2>Notifikasi</h2>
                <small>
                  <i className={connection === "live" ? "is-live" : ""} />
                  {CONNECTION_LABELS[connection]}
                </small>
              </div>
              <button type="button" className="bj-notification-close" onClick={() => setOpen(false)} aria-label="Tutup">
                <X size={17} />
              </button>
            </header>

            <div className="bj-notification-toolbar">
              <span>{unreadCount} belum dibaca</span>
              <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0 || busy}>
                {busy ? <LoaderCircle size={13} className="bj-spin" /> : <CheckCheck size={13} />}
                Tandai semua dibaca
              </button>
            </div>

            <div className="bj-notification-list">
              {loading ? (
                <div className="bj-notification-empty"><LoaderCircle size={18} className="bj-spin" /> Memuat notifikasi...</div>
              ) : loadError && items.length === 0 ? (
                <div className="bj-notification-empty">
                  <Bell size={21} />
                  <strong>Notifikasi belum dapat dimuat</strong>
                  <span>{loadError}</span>
                  <button type="button" onClick={() => syncNotifications.current?.()}>Coba lagi</button>
                </div>
              ) : items.length === 0 ? (
                <div className="bj-notification-empty">
                  <Bell size={21} />
                  <strong>Belum ada notifikasi</strong>
                  <span>Aktivitas baru akan muncul di sini secara otomatis.</span>
                </div>
              ) : items.slice(0, 8).map((item) => (
                <button
                  type="button"
                  className={"bj-notification-item" + (!item.dibaca ? " is-unread" : "")}
                  key={item.id}
                  onClick={() => void openNotification(item)}
                >
                  <span className={"bj-notification-item__marker bj-notification-item__marker--" + item.kategori}>
                    <Circle size={7} fill="currentColor" />
                  </span>
                  <span className="bj-notification-item__content">
                    <strong>{item.judul}</strong>
                    <span>{item.pesan}</span>
                    <time>{formatTime(item.dibuat_pada)}</time>
                  </span>
                  {!item.dibaca && <i className="bj-notification-unread-dot" />}
                  <ChevronRight size={15} className="bj-notification-item__arrow" />
                </button>
              ))}
            </div>

            <footer className="bj-notification-popover__footer">
              <button type="button" className="bj-notification-sound" onClick={toggleSpeech}>
                {speechEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                Suara {speechEnabled ? "aktif" : "nonaktif"}
              </button>
              {speechMessage && <small className="bj-notification-speech-status" role="status">{speechMessage}</small>}
              <Link href="/perangkat/notifikasi" onClick={() => setOpen(false)}>
                Lihat semua <ChevronRight size={14} />
              </Link>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}

export function NotificationListPage({ context }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [totalCount, setTotalCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const [result, unreadResult] = await Promise.all([
      supabase
        .from("notifikasi")
        .select("id,judul,pesan,kategori,tautan,data,dibaca,dibuat_pada", { count: "exact" })
        .eq("desa_id", context.desaId)
        .eq("auth_user_id", context.authUserId)
        .order("dibuat_pada", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
      supabase.from("notifikasi")
        .select("id", { count: "exact", head: true })
        .eq("desa_id", context.desaId)
        .eq("auth_user_id", context.authUserId)
        .eq("dibaca", false),
    ]);
    const { data, error, count } = result;
    if (error) {
      console.error("[notifikasi] Gagal memuat halaman notifikasi:", {
        code: error.code ?? null,
        message: error.message ?? null,
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      setLoadError(error.message || "Akses daftar notifikasi ditolak.");
      setItems([]);
    } else {
      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      setTotalCount(total);
      if (page > totalPages) {
        setPage(totalPages);
      } else {
        setItems((data ?? []) as NotificationRow[]);
      }
      setLoadError("");
    }
    if (!unreadResult.error) setUnreadCount(unreadResult.count ?? 0);
    setLoading(false);
  }, [context.authUserId, context.desaId, page, pageSize, supabase]);

  useEffect(() => {
    // Initial data fetch is intentionally started by the subscription effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const channel = supabase
      .channel("notification-list-" + context.authUserId)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifikasi",
        filter: "auth_user_id=eq." + context.authUserId,
      }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [context.authUserId, load, supabase]);

  const openRow = async (row: NotificationRow) => {
    if (!row.dibaca) {
      await supabase.from("notifikasi")
        .update({ dibaca: true, dibaca_pada: new Date().toISOString() })
        .eq("id", row.id)
        .eq("auth_user_id", context.authUserId);
    }
    router.push(centralTaskHref(row.tautan));
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const firstRow = totalCount ? (page - 1) * pageSize + 1 : 0;
  const lastRow = Math.min(page * pageSize, totalCount);
  const renderPagination = (position: "top" | "bottom") => (
    <div className={"bj-list-pagination bj-list-pagination--" + position}>
      <span>Menampilkan <strong>{firstRow.toLocaleString("id-ID")}–{lastRow.toLocaleString("id-ID")}</strong> dari <strong>{totalCount.toLocaleString("id-ID")}</strong> notifikasi</span>
      <div className="bj-list-pagination__controls">
        <label><span>Baris</span>
          <select value={pageSize} aria-label="Jumlah notifikasi per halaman" onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            <option value={25}>25</option><option value={50}>50</option><option value={100}>100</option><option value={200}>200</option>
          </select>
        </label>
        <button type="button" onClick={() => setPage(1)} disabled={page <= 1 || loading}>Pertama</button>
        <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}>Sebelumnya</button>
        <strong>Halaman {page.toLocaleString("id-ID")} dari {totalPages.toLocaleString("id-ID")}</strong>
        <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || loading}>Berikutnya</button>
        <button type="button" onClick={() => setPage(totalPages)} disabled={page >= totalPages || loading}>Terakhir</button>
      </div>
    </div>
  );

  return (
    <div className="bj-page bj-notification-page">
      <div className="bj-page-title">
        <div>
          <span className="bj-eyebrow">AKTIVITAS SISTEM</span>
          <h1>Pusat notifikasi</h1>
          <p>Semua informasi dan aktivitas yang ditujukan kepada akun Anda.</p>
        </div>
        <span className="bj-notification-page-count">{unreadCount.toLocaleString("id-ID")} belum dibaca</span>
      </div>
      <section className="bj-panel bj-notification-full-list">
        {renderPagination("top")}
        {loading ? (
          <div className="bj-notification-empty"><LoaderCircle size={18} className="bj-spin" /> Memuat notifikasi...</div>
        ) : loadError ? (
          <div className="bj-notification-empty">
            <Bell size={22} />
            <strong>Notifikasi belum dapat dimuat</strong>
            <span>{loadError}</span>
            <button type="button" onClick={() => void load()}>Coba lagi</button>
          </div>
        ) : items.length === 0 ? (
          <div className="bj-notification-empty"><Bell size={22} /><strong>Belum ada aktivitas</strong><span>Notifikasi baru akan muncul secara otomatis.</span></div>
        ) : items.map((item) => (
          <button
            type="button"
            key={item.id}
            className={"bj-notification-full-row" + (!item.dibaca ? " is-unread" : "")}
            onClick={() => void openRow(item)}
          >
            <span className="bj-notification-full-row__icon"><Bell size={17} /></span>
            <span className="bj-notification-full-row__body">
              <strong>{item.judul}</strong>
              <span>{item.pesan}</span>
              <time>{formatTime(item.dibuat_pada)}</time>
            </span>
            {!item.dibaca && <i className="bj-notification-unread-dot" />}
            <ChevronRight size={16} />
          </button>
        ))}
        {renderPagination("bottom")}
      </section>
    </div>
  );
}
