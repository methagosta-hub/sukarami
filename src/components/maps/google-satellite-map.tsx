"use client";

import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps } from "@/lib/maps/google-maps-loader";

type MapCenter = { lat: number; lng: number };
type Props = { center: MapCenter; zoom?: number };


export default function GoogleSatelliteMap({ center, zoom = 18 }: Props) {
  const mapElementRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const centerLat = center.lat;
  const centerLng = center.lng;

  useEffect(() => {
    let cancelled = false;

    async function initializeMap() {
      const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();

      if (!apiKey) {
        setError(
          "API Key belum diisi. Tambahkan NEXT_PUBLIC_GOOGLE_MAPS_API_KEY pada .env.local, lalu restart server Next.js."
        );
        setLoading(false);
        return;
      }

      try {
        const mapsLibrary = await loadGoogleMaps(apiKey);
        if (cancelled || !mapElementRef.current) return;

        new mapsLibrary.Map(mapElementRef.current, {
          center: { lat: centerLat, lng: centerLng },
          zoom,
          mapTypeId: mapsLibrary.MapTypeId.SATELLITE,
          mapTypeControl: true,
          mapTypeControlOptions: {
            mapTypeIds: [
              mapsLibrary.MapTypeId.SATELLITE,
              mapsLibrary.MapTypeId.HYBRID,
              mapsLibrary.MapTypeId.ROADMAP,
              mapsLibrary.MapTypeId.TERRAIN,
            ],
          },
          streetViewControl: false,
          fullscreenControl: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: "greedy",
        });

        setLoading(false);
      } catch (cause) {
        if (cancelled) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Google Maps gagal dimuat. Periksa koneksi dan konfigurasi API Key."
        );
        setLoading(false);
      }
    }

    void initializeMap();
    return () => {
      cancelled = true;
    };
  }, [centerLat, centerLng, zoom]);

  return (
    <section className="bj-google-test">
      <div className="bj-google-test__toolbar">
        <div>
          <strong>Google Satellite</strong>
          <span>Desa Sukarami · Zoom awal {zoom}</span>
        </div>
        <span className="bj-google-test__status">
          {error ? "Perlu pemeriksaan" : loading ? "Memuat peta..." : "Peta aktif"}
        </span>
      </div>

      {error && (
        <div className="bj-google-test__error" role="alert">
          <strong>Google Maps belum dapat ditampilkan.</strong>
          <p>{error}</p>
        </div>
      )}

      <div className="bj-google-test__map-shell">
        {loading && !error && (
          <div className="bj-google-test__loading">Memuat citra satelit Google...</div>
        )}
        <div
          ref={mapElementRef}
          className="bj-google-test__map"
          aria-label="Peta satelit Google untuk Desa Sukarami"
        />
      </div>

      <p className="bj-google-test__note">
        Halaman pengujian lokal. Bandingkan citra pada zoom 18, 19, 20, dan 21
        menggunakan kontrol zoom pada peta.
      </p>

      <style jsx>{`
        .bj-google-test { display: grid; gap: 12px; width: 100%; }
        .bj-google-test__toolbar {
          display: flex; align-items: center; justify-content: space-between;
          gap: 12px; padding: 12px 14px; border: 1px solid #e2e8f0;
          border-radius: 12px; background: #fff;
        }
        .bj-google-test__toolbar > div { display: grid; gap: 3px; }
        .bj-google-test__toolbar strong { color: #172b24; font-size: 14px; }
        .bj-google-test__toolbar span, .bj-google-test__note {
          color: #64748b; font-size: 12px;
        }
        .bj-google-test__status {
          padding: 5px 9px; border-radius: 999px; background: #f1f5f9;
          color: #334155 !important; white-space: nowrap;
        }
        .bj-google-test__map-shell {
          position: relative; min-height: 520px; height: 72vh;
          overflow: hidden; border: 1px solid #dbe3e8;
          border-radius: 14px; background: #e8edf0;
        }
        .bj-google-test__map { width: 100%; height: 100%; min-height: 520px; }
        .bj-google-test__loading {
          position: absolute; z-index: 1; top: 14px; left: 50%;
          transform: translateX(-50%); padding: 9px 13px;
          border-radius: 999px; background: rgba(255,255,255,.96);
          color: #334155; font-size: 12px;
          box-shadow: 0 2px 12px rgba(15,23,42,.12);
        }
        .bj-google-test__error {
          padding: 12px 14px; border: 1px solid #fecaca;
          border-radius: 10px; background: #fef2f2;
          color: #991b1b; font-size: 13px;
        }
        .bj-google-test__error p { margin: 4px 0 0; }
        .bj-google-test__note { margin: 0; line-height: 1.6; }
        @media (max-width: 640px) {
          .bj-google-test__map-shell, .bj-google-test__map {
            min-height: 440px; height: 68vh;
          }
          .bj-google-test__toolbar { align-items: flex-start; flex-direction: column; }
        }
      `}</style>
    </section>
  );
}
