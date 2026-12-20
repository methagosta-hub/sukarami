import { notFound } from "next/navigation";
import GoogleSatelliteMap from "@/components/maps/google-satellite-map";

export const metadata = {
  title: "Pengujian Google Satellite | Desa Sukarami",
};

export default function TestGoogleMapsPage() {
  // Route diagnostik ini hanya boleh diakses pada development lokal.
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main
      style={{
        width: "min(1440px, calc(100% - 32px))",
        margin: "24px auto 40px",
      }}
    >
      <header style={{ marginBottom: 18 }}>
        <p
          style={{
            margin: "0 0 6px",
            color: "#64748b",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: ".08em",
          }}
        >
          PENGUJIAN LOKAL · TIDAK MENGUBAH PETA UTAMA
        </p>
        <h1 style={{ margin: 0, color: "#172b24", fontSize: 26 }}>
          Google Satellite — Desa Sukarami
        </h1>
        <p style={{ margin: "8px 0 0", color: "#64748b", fontSize: 14 }}>
          Uji kualitas citra satelit Google pada area yang sama dengan Peta
          Kependudukan.
        </p>
      </header>

      <GoogleSatelliteMap
        center={{ lat: -2.73075, lng: 103.85822 }}
        zoom={18}
      />
    </main>
  );
}
