"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, MapPin, RefreshCw, Search } from "lucide-react";
import { parseRegionAddress, type RegionAddress } from "@/lib/perangkat/alamat-wilayah";

export {
  formatRegionAddress, isCompleteRegionAddress, parseRegionAddress, serializeRegionAddress,
} from "@/lib/perangkat/alamat-wilayah";
export type { RegionAddress } from "@/lib/perangkat/alamat-wilayah";

type RegionOption = { id: string; name: string; postal_code?: string };
type RegionResponse = { data: RegionOption[]; meta?: { updated_at?: string; generated_at?: string } };
type RegionLevel = "province" | "regency" | "district" | "village";

type Props = {
  value?: RegionAddress | null;
  onChange: (value: RegionAddress | null) => void;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
};

const CACHE_PREFIX = "bj-region-v1:";
const MEMORY_CACHE = new Map<string, RegionResponse>();

function getLocalCache(key: string): RegionResponse | null {
  const memory = MEMORY_CACHE.get(key);
  if (memory) return memory;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RegionResponse;
    if (!Array.isArray(parsed.data)) return null;
    MEMORY_CACHE.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function setLocalCache(key: string, response: RegionResponse) {
  MEMORY_CACHE.set(key, response);
  try { window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(response)); } catch { /* cache is optional */ }
}

function useRegionOptions(level: RegionLevel, parent = "") {
  const cacheKey = level + ":" + parent;
  const [options, setOptions] = useState<RegionOption[]>([]);
  const [updatedAt, setUpdatedAt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (level !== "province" && !parent) {
      setOptions([]);
      setUpdatedAt("");
      setLoading(false);
      setError("");
      return;
    }

    const cached = getLocalCache(cacheKey);
    if (cached) {
      setOptions(cached.data);
      setUpdatedAt(cached.meta?.updated_at ?? cached.meta?.generated_at ?? "");
    } else {
      setOptions([]);
    }
    setLoading(!cached);
    setError("");

    void fetch("/api/wilayah?level=" + encodeURIComponent(level) + "&parent=" + encodeURIComponent(parent), {
      headers: { Accept: "application/json" },
    }).then(async (response) => {
      const body = await response.json() as RegionResponse & { error?: string };
      if (!response.ok || !Array.isArray(body.data)) throw new Error(body.error || "Data wilayah gagal dimuat.");
      if (!active) return;
      setOptions(body.data);
      setUpdatedAt(body.meta?.updated_at ?? body.meta?.generated_at ?? "");
      setLocalCache(cacheKey, body);
      setError("");
    }).catch((fetchError: unknown) => {
      if (!active) return;
      if (!cached) setError(fetchError instanceof Error ? fetchError.message : "Data wilayah gagal dimuat.");
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [cacheKey, level, parent]);

  return { options, updatedAt, loading, error };
}

function RegionPicker({
  label, value, options, onSelect, loading, error, disabled, placeholder, fallbackName,
}: {
  label: string;
  value: string;
  options: RegionOption[];
  onSelect: (option: RegionOption | null) => void;
  loading: boolean;
  error: string;
  disabled?: boolean;
  placeholder: string;
  fallbackName?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const selected = options.find((item) => item.id === value) ?? null;

  useEffect(() => { setQuery(selected?.name ?? fallbackName ?? ""); }, [selected?.id, selected?.name, fallbackName]);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    const results = term
      ? options.filter((item) => item.name.toLocaleLowerCase("id-ID").includes(term) || item.id.includes(term))
      : options;
    return results.slice(0, 60);
  }, [options, query]);

  return (
    <div className="bj-address-level">
      <span className="bj-address-level__label">{label}</span>
      <div className="bj-address-level__control">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={query}
          disabled={disabled || options.length === 0}
          placeholder={loading ? "Memuat data wilayah..." : placeholder}
          aria-label={"Cari " + label}
          aria-expanded={open}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && filtered[0]) {
              event.preventDefault();
              onSelect(filtered[0]);
              setQuery(filtered[0].name);
              setOpen(false);
            }
          }}
        />
        {loading ? <RefreshCw className="bj-address-level__loading" size={15} /> : <ChevronDown size={15} />}
      </div>
      {open && !disabled && options.length > 0 && (
        <div className="bj-address-level__options" role="listbox" aria-label={"Hasil " + label}>
          {filtered.map((item) => (
            <button
              type="button"
              key={item.id}
              role="option"
              aria-selected={item.id === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { onSelect(item); setQuery(item.name); setOpen(false); }}
            >
              <span><strong>{item.name}</strong><small>{item.id}{item.postal_code ? " · " + item.postal_code : ""}</small></span>
              {item.id === value && <Check size={16} />}
            </button>
          ))}
          {filtered.length === 0 && <p>Tidak ada wilayah yang cocok.</p>}
          {filtered.length === 60 && <small className="bj-address-level__limit">60 hasil pertama ditampilkan. Persempit kata pencarian.</small>}
        </div>
      )}
      {loading && options.length === 0 && <small className="bj-address-level__hint">Mengambil referensi wilayah Indonesia...</small>}
      {error && options.length === 0 && <small className="bj-address-level__hint">Koneksi sumber sedang tidak tersedia dan cache belum ada di perangkat ini.</small>}
    </div>
  );
}

export function AddressIndonesiaField({
  value = null, onChange, label = "Alamat wilayah administratif", required = false, disabled = false, compact = false,
}: Props) {
  const parsedValue = parseRegionAddress(value);
  const current: RegionAddress = parsedValue ?? {
    province_code: "", province_name: "", regency_code: "", regency_name: "",
    district_code: "", district_name: "", village_code: "", village_name: "",
    postal_code: "", source: "emsifa", source_updated_at: "",
  };
  const provinces = useRegionOptions("province");
  const regencies = useRegionOptions("regency", current?.province_code ?? "");
  const districts = useRegionOptions("district", current?.regency_code ?? "");
  const villages = useRegionOptions("village", current?.district_code ?? "");
  const sourceDate = villages.updatedAt || districts.updatedAt || regencies.updatedAt || provinces.updatedAt;


  function update(patch: Partial<RegionAddress>) {
    const next: RegionAddress = {
      province_code: current?.province_code ?? "",
      province_name: current?.province_name ?? "",
      regency_code: current?.regency_code ?? "",
      regency_name: current?.regency_name ?? "",
      district_code: current?.district_code ?? "",
      district_name: current?.district_name ?? "",
      village_code: current?.village_code ?? "",
      village_name: current?.village_name ?? "",
      postal_code: current?.postal_code ?? "",
      source: "emsifa",
      source_updated_at: sourceDate || current?.source_updated_at || "",
      ...patch,
    };
    onChange(next.province_code || next.regency_code || next.district_code || next.village_code ? next : null);
  }

  return (
    <section className={"bj-address-field" + (compact ? " is-compact" : "")}>
      <div className="bj-address-field__heading">
        <div><strong>{label}{required ? " *" : ""}</strong><small>Pilih berurutan dari provinsi hingga desa/kelurahan sesuai alamat dokumen.</small></div>
      </div>
      <div className="bj-address-field__grid">
        <RegionPicker
          label="Provinsi" value={current.province_code} options={provinces.options} fallbackName={current.province_name}
          loading={provinces.loading} error={provinces.error} disabled={disabled}
          placeholder="Cari provinsi..."
          onSelect={(item) => update({
            province_code: item?.id ?? "", province_name: item?.name ?? "",
            regency_code: "", regency_name: "", district_code: "", district_name: "",
            village_code: "", village_name: "", postal_code: "",
          })}
        />
        <RegionPicker
          label="Kabupaten / Kota" value={current.regency_code} options={regencies.options} fallbackName={current.regency_name}
          loading={regencies.loading} error={regencies.error} disabled={disabled || !current.province_code}
          placeholder="Cari kabupaten/kota..."
          onSelect={(item) => update({
            regency_code: item?.id ?? "", regency_name: item?.name ?? "",
            district_code: "", district_name: "", village_code: "", village_name: "", postal_code: "",
          })}
        />
        <RegionPicker
          label="Kecamatan" value={current.district_code} options={districts.options} fallbackName={current.district_name}
          loading={districts.loading} error={districts.error} disabled={disabled || !current.regency_code}
          placeholder="Cari kecamatan..."
          onSelect={(item) => update({
            district_code: item?.id ?? "", district_name: item?.name ?? "",
            village_code: "", village_name: "", postal_code: "",
          })}
        />
        <RegionPicker
          label="Desa / Kelurahan" value={current.village_code} options={villages.options} fallbackName={current.village_name}
          loading={villages.loading} error={villages.error} disabled={disabled || !current.district_code}
          placeholder="Cari desa/kelurahan..."
          onSelect={(item) => update({
            village_code: item?.id ?? "", village_name: item?.name ?? "",
            postal_code: item?.postal_code ?? "",
          })}
        />
      </div>
      {current.postal_code && <div className="bj-address-level bj-address-postal">
        <span className="bj-address-level__label">Kode pos dari referensi wilayah</span>
        <div className="bj-address-level__hint"><MapPin size={13} /> {current.postal_code}</div>
      </div>}
      <div className="bj-address-field__foot">
        {current.village_code
          ? <span><Check size={14} /> {current.postal_code ? "Kode pos " + current.postal_code : "Wilayah terpilih"} · Kode {current.village_code}</span>
          : <span><MapPin size={14} /> Pilih desa/kelurahan untuk melengkapi kode wilayah.</span>}
        {sourceDate && <small>Referensi diperbarui {sourceDate} · Emsifa / Kepmendagri</small>}
      </div>
      {(provinces.error || regencies.error || districts.error || villages.error) && (
        <p className="bj-address-field__error">Jika referensi belum pernah dimuat di perangkat ini, sambungkan internet untuk memuat pilihan wilayah.</p>
      )}
    </section>
  );
}
