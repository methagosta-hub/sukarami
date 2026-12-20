"use client";

import { AddressIndonesiaField } from "@/components/ui/alamat-indonesia-field";
import { Info } from "lucide-react";
import { formatFullAddress, type RegionAddress } from "@/lib/perangkat/alamat-wilayah";
import styles from "./alamat-lengkap-field.module.css";

type Props = {
  label?: string;
  regionValue: RegionAddress | null;
  onRegionChange: (value: RegionAddress | null) => void;
  streetValue?: string;
  onStreetChange?: (value: string) => void;
  rtValue?: string;
  onRtChange?: (value: string) => void;
  rwValue?: string;
  onRwChange?: (value: string) => void;
  dusunValue?: string;
  onDusunChange?: (value: string) => void;
  showStreet?: boolean;
  showRt?: boolean;
  showRw?: boolean;
  showDusun?: boolean;
  required?: boolean;
  streetRequired?: boolean;
  disabled?: boolean;
  streetLabel?: string;
  compact?: boolean;
  helpText?: string;
};

export function AlamatLengkapField({
  label = "Alamat lengkap",
  regionValue,
  onRegionChange,
  streetValue = "",
  onStreetChange,
  rtValue = "",
  onRtChange,
  rwValue = "",
  onRwChange,
  dusunValue = "",
  onDusunChange,
  showStreet = true,
  showRt = true,
  showRw = true,
  showDusun = true,
  required = false,
  streetRequired = false,
  disabled = false,
  streetLabel = "Nama jalan",
  compact = false,
  helpText = "Pilih wilayah dari referensi alamat Indonesia. Nama jalan, RT, RW, dan dusun diisi manual.",
}: Props) {
  const preview = formatFullAddress({
    alamat: streetValue,
    rt: rtValue,
    rw: rwValue,
    dusun: dusunValue,
    alamat_wilayah: regionValue,
  });

  return (
    <section className={`${styles.group} ${compact ? styles.compact : ""}`} aria-label={label}>
      <div className={styles.heading}>
        <strong>{label}{required ? " *" : ""}</strong>
        <details className={styles.hint}>
          <summary aria-label="Buka petunjuk alamat" title="Petunjuk alamat"><Info size={13} /></summary>
          <div role="tooltip">{helpText}</div>
        </details>
      </div>

      <AddressIndonesiaField
        label="Wilayah administratif"
        value={regionValue}
        onChange={onRegionChange}
        required={required}
        disabled={disabled}
        compact={compact}
      />

      <div className={styles.manualGrid}>
        {showStreet && onStreetChange && (
          <label className={styles.manualField}>
            <span>{streetLabel}{streetRequired ? " *" : ""}</span>
            <input
              value={streetValue}
              onChange={(event) => onStreetChange(event.target.value)}
              disabled={disabled}
              required={streetRequired}
              maxLength={180}
              placeholder="Contoh: Masjid Jami' Darussalam"
            />
          </label>
        )}
        {showRt && onRtChange && (
          <label className={styles.manualField}>
            <span>RT</span>
            <input value={rtValue} onChange={(event) => onRtChange(event.target.value)} disabled={disabled} maxLength={10} placeholder="Nomor RT" />
          </label>
        )}
        {showRw && onRwChange && (
          <label className={styles.manualField}>
            <span>RW</span>
            <input value={rwValue} onChange={(event) => onRwChange(event.target.value)} disabled={disabled} maxLength={10} placeholder="Nomor RW" />
          </label>
        )}
        {showDusun && onDusunChange && (
          <label className={styles.manualField}>
            <span>Dusun</span>
            <input value={dusunValue} onChange={(event) => onDusunChange(event.target.value)} disabled={disabled} maxLength={80} placeholder="Nama dusun" />
          </label>
        )}
      </div>

      <div className={styles.preview}>
        <span>Pratinjau susunan alamat</span>
        <strong>{preview || "Alamat akan tersusun otomatis setelah wilayah dan keterangan alamat diisi."}</strong>
      </div>
    </section>
  );
}
