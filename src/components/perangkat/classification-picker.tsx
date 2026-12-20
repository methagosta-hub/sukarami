"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Search, Star, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export type ClassificationNode = {
  id: string;
  kode: string;
  nama: string;
  induk_id: string | null;
  tingkat: number;
  urutan: number;
  aktif: boolean;
  penanda_placeholder: boolean;
};

export type ClassificationFavorite = {
  id: string;
  klasifikasi_id: string;
};

type DbResult<T> = { data: T | null; error: { message: string } | null };
type FavoriteClient = {
  from: (table: "favorit_klasifikasi_surat") => {
    insert: (value: Record<string, string>) => {
      select: (columns: string) => {
        single: () => Promise<DbResult<ClassificationFavorite>>;
      };
    };
    delete: () => {
      eq: (column: string, value: string) => {
        eq: (column: string, value: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  };
};

type Props = {
  value: string;
  onChange: (kode: string) => void;
  classifications: ClassificationNode[];
  initialFavorites: ClassificationFavorite[];
  desaId: string;
  penggunaId: string;
  disabled?: boolean;
};

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("id-ID")
    .trim();
}

function codeSort(a: ClassificationNode, b: ClassificationNode) {
  return a.urutan - b.urutan || a.kode.localeCompare(b.kode, "id", { numeric: true });
}

function buildPath(node: ClassificationNode, byId: Map<string, ClassificationNode>) {
  const result: ClassificationNode[] = [];
  let current: ClassificationNode | undefined = node;
  let guard = 0;

  while (current && guard < 8) {
    result.push(current);
    current = current.induk_id ? byId.get(current.induk_id) : undefined;
    guard += 1;
  }

  return result.reverse();
}

export function ClassificationPicker({
  value,
  onChange,
  classifications,
  initialFavorites,
  desaId,
  penggunaId,
  disabled = false,
}: Props) {
  const db = useMemo(() => createClient() as unknown as FavoriteClient, []);
  const [favorites, setFavorites] = useState(initialFavorites);
  const [search, setSearch] = useState("");
  const [favoriteSelectionId, setFavoriteSelectionId] = useState("");
  const [browseState, setBrowseState] = useState<{ value: string; ids: string[] }>({ value: "", ids: [] });
  const [favoriteBusyId, setFavoriteBusyId] = useState<string | null>(null);
  const [favoriteError, setFavoriteError] = useState("");
  const [favoriteMessage, setFavoriteMessage] = useState("");

  const activeNodes = useMemo(
    () => classifications.filter((node) => node.aktif),
    [classifications],
  );
  const byId = useMemo(
    () => new Map(activeNodes.map((node) => [node.id, node])),
    [activeNodes],
  );
  const byCode = useMemo(
    () => new Map(activeNodes.map((node) => [node.kode, node])),
    [activeNodes],
  );
  const childrenByParent = useMemo(() => {
    const grouped = new Map<string | null, ClassificationNode[]>();
    for (const node of activeNodes) {
      const key = node.induk_id;
      const current = grouped.get(key) ?? [];
      current.push(node);
      grouped.set(key, current);
    }
    for (const items of grouped.values()) items.sort(codeSort);
    return grouped;
  }, [activeNodes]);

  const selectedNode = byCode.get(value) ?? null;
  const selectedPath = selectedNode ? buildPath(selectedNode, byId) : [];
  const browsePath = browseState.value === value
    ? browseState.ids
    : selectedPath.map((node) => node.id);
  const favoriteIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.klasifikasi_id)),
    [favorites],
  );

  const searchResults = useMemo(() => {
    const query = normalizeSearch(search);
    if (!query) return [];
    const tokens = query.split(/\s+/).filter(Boolean);

    return activeNodes
      .filter((node) => !node.penanda_placeholder)
      .map((node) => {
        const path = buildPath(node, byId);
        const searchable = normalizeSearch([
          node.kode,
          ...path.map((part) => part.nama),
          ...path.map((part) => part.kode),
        ].join(" "));
        const matches = tokens.every((token) => searchable.includes(token));
        const directName = normalizeSearch(node.nama);
        const directCode = normalizeSearch(node.kode);
        const score = directCode === query ? 0
          : directName === query ? 1
            : directCode.startsWith(query) || directName.startsWith(query) ? 2
              : 3;
        return { node, path, matches, score };
      })
      .filter((result) => result.matches)
      .sort((a, b) => a.score - b.score || codeSort(a.node, b.node))
      .slice(0, 30);
  }, [activeNodes, byId, search]);

  const favoriteNodes = useMemo(
    () => favorites
      .map((favorite) => ({ favorite, node: byId.get(favorite.klasifikasi_id) }))
      .filter((item): item is { favorite: ClassificationFavorite; node: ClassificationNode } => Boolean(item.node)),
    [favorites, byId],
  );

  const browseSelectors: Array<{ level: number; options: ClassificationNode[] }> = [];
  for (let level = 0; level < 6; level += 1) {
    if (level > 0 && !browsePath[level - 1]) break;
    const parentId = level === 0 ? null : browsePath[level - 1];
    const options = (childrenByParent.get(parentId) ?? [])
      .filter((node) => !node.penanda_placeholder);
    if (options.length === 0) break;
    browseSelectors.push({ level, options });
    if (!browsePath[level]) break;
  }

  async function toggleFavorite(node: ClassificationNode) {
    const isEligible = node.tingkat >= 3
      && !node.penanda_placeholder
      && (childrenByParent.get(node.id) ?? []).filter((child) => child.aktif).length === 0;
    if (!isEligible || favoriteBusyId) return;

    setFavoriteBusyId(node.id);
    setFavoriteError("");
    setFavoriteMessage("");
    try {
      const existing = favorites.find((favorite) => favorite.klasifikasi_id === node.id);
      if (existing) {
        const { error } = await db.from("favorit_klasifikasi_surat")
          .delete()
          .eq("id", existing.id)
          .eq("desa_id", desaId);
        if (error) throw new Error(error.message);
        setFavorites((current) => current.filter((favorite) => favorite.id !== existing.id));
        setFavoriteMessage("Dihapus dari daftar favorit.");
      } else {
        const result = await db.from("favorit_klasifikasi_surat")
          .insert({
            desa_id: desaId,
            pengguna_id: penggunaId,
            klasifikasi_id: node.id,
          })
          .select("id,klasifikasi_id")
          .single();
        if (result.error || !result.data) {
          throw new Error(result.error?.message ?? "Favorit belum berhasil disimpan.");
        }
        setFavorites((current) => [...current, result.data as ClassificationFavorite]);
        setFavoriteMessage("Ditambahkan ke favorit perangkat Anda.");
      }
    } catch (error) {
      setFavoriteError(error instanceof Error ? error.message : "Favorit belum dapat diperbarui.");
    } finally {
      setFavoriteBusyId(null);
    }
  }

  function chooseNode(node: ClassificationNode) {
    if (disabled || node.penanda_placeholder || node.tingkat < 2) return;
    const path = buildPath(node, byId).map((part) => part.id);
    onChange(node.kode);
    setBrowseState({ value: node.kode, ids: path });
    setSearch("");
  }

  function changeBrowseLevel(level: number, nextId: string) {
    if (!nextId) {
      const nextPath = browsePath.slice(0, level);
      const parent = level > 0 ? byId.get(nextPath[level - 1]) : null;
      const nextCode = parent && parent.tingkat >= 2 ? parent.kode : "";
      onChange(nextCode);
      setBrowseState({ value: nextCode, ids: nextPath });
      return;
    }
    const nextPath = [...browsePath.slice(0, level), nextId];
    const node = byId.get(nextId);
    if (node && !node.penanda_placeholder && node.tingkat >= 2) {
      onChange(node.kode);
      setBrowseState({ value: node.kode, ids: nextPath });
    } else {
      setBrowseState({ value, ids: nextPath });
    }
  }

  function displayPath(path: ClassificationNode[]) {
    return path.map((node) => node.kode + " · " + node.nama).join("  /  ");
  }

  function canFavorite(node: ClassificationNode) {
    return node.tingkat >= 3
      && !node.penanda_placeholder
      && (childrenByParent.get(node.id) ?? []).filter((child) => child.aktif).length === 0;
  }

  return (
    <section className="bj-classification-picker" aria-label="Pemilihan klasifikasi surat">
      <div className="bj-classification-picker__top">
        <div>
          <span className="bj-classification-picker__eyebrow">MASTER KLASIFIKASI SURAT</span>
          <strong>Pilih kode dari susunan klasifikasi resmi</strong>
          <small>Telusuri bertingkat atau cari kata apa pun pada seluruh nama dan kode klasifikasi.</small>
        </div>
        {selectedNode && <div className="bj-classification-picker__selected-code">
          <span>KODE TERPILIH</span>
          <b>{selectedNode.kode}</b>
        </div>}
      </div>

      <div className="bj-classification-picker__current">
        <div>
          <span>KLASIFIKASI YANG DIGUNAKAN TEMPLATE</span>
          {selectedNode ? <>
            <strong>{selectedNode.nama}</strong>
            <small>{displayPath(selectedPath)}</small>
          </> : value ? <>
            <strong>Kode lama belum terhubung</strong>
            <small>{value} tidak ditemukan dalam master klasifikasi. Silakan pilih kode pengganti dari daftar.</small>
          </> : <>
            <strong>Belum ada klasifikasi yang dipilih</strong>
            <small>Pilih minimal satu subkategori pada daftar di bawah.</small>
          </>}
        </div>
        {selectedNode && !disabled && <button
          type="button"
          className="bj-classification-picker__clear"
          onClick={() => { onChange(""); setBrowseState({ value: "", ids: [] }); }}
          aria-label="Hapus klasifikasi terpilih"
        ><X size={15} /> Hapus</button>}
      </div>

      <div className="bj-classification-picker__search">
        <label htmlFor="bj-classification-global-search"><Search size={17} /><span>PENCARIAN GLOBAL</span></label>
        <input
          id="bj-classification-global-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Contoh: pembangunan desa, kepala desa, aset, bantuan, 141.1 ..."
          autoComplete="off"
        />
        {search.trim() && <button type="button" onClick={() => setSearch("")} aria-label="Bersihkan pencarian"><X size={15} /></button>}
      </div>

      {search.trim() && <div className="bj-classification-picker__results">
        <div className="bj-classification-picker__results-heading">
          <strong>Hasil pencarian</strong>
          <span>{searchResults.length ? "Menampilkan " + searchResults.length + " hasil teratas" : "Tidak ditemukan"}</span>
        </div>
        {searchResults.length === 0 ? <p className="bj-classification-picker__empty">Tidak ada nama atau kode yang cocok. Coba kata yang lebih singkat.</p> : searchResults.map(({ node, path }) => {
          const isSaved = favoriteIds.has(node.id);
          return <article key={node.id} className="bj-classification-picker__result">
            <div>
              <b>{node.kode}</b>
              <strong>{node.nama}</strong>
              <small>{displayPath(path)}</small>
            </div>
            <div className="bj-classification-picker__result-actions">
              <button
                type="button"
                className="bj-classification-picker__choose"
                disabled={disabled || node.tingkat < 2}
                onClick={() => chooseNode(node)}
              ><Check size={14} /> Pilih</button>
              {canFavorite(node) && <button
                type="button"
                className={"bj-classification-picker__star" + (isSaved ? " is-active" : "")}
                onClick={() => void toggleFavorite(node)}
                disabled={favoriteBusyId === node.id}
                title={isSaved ? "Hapus dari favorit" : "Tambah ke favorit"}
                aria-label={isSaved ? "Hapus dari favorit" : "Tambah ke favorit"}
              ><Star size={16} fill={isSaved ? "currentColor" : "none"} /></button>}
            </div>
          </article>;
        })}
      </div>}

      {!search.trim() && <div className="bj-classification-picker__browse">
        <div className="bj-classification-picker__section-title">
          <div><strong>Telusuri berdasarkan tingkatan</strong><small>Kode yang dipilih akan berubah mengikuti pilihan terakhir pada tingkat yang Anda tentukan.</small></div>
          <ChevronDown size={17} />
        </div>
        <div className="bj-classification-picker__levels">
          {browseSelectors.map(({ level, options }) => (
            <label key={level}>
              <span>{level === 0 ? "Kategori utama" : level === 1 ? "Subkategori" : level === 2 ? "Sub-sub kategori" : "Rincian tingkat " + (level + 1)}</span>
              <select
                value={browsePath[level] ?? ""}
                onChange={(event) => changeBrowseLevel(level, event.target.value)}
                disabled={disabled}
              >
                <option value="">Pilih {level === 0 ? "kategori utama" : "tingkat berikutnya"}</option>
                {options.map((node) => <option key={node.id} value={node.id}>
                  {node.kode} · {node.nama}
                </option>)}
              </select>
            </label>
          ))}
        </div>
        {browsePath.length > 0 && <p className="bj-classification-picker__browse-path">
          Jalur: {displayPath(browsePath.map((id) => byId.get(id)).filter((node): node is ClassificationNode => Boolean(node)))}
        </p>}
      </div>}

      <div className="bj-classification-picker__favorites">
        <div className="bj-classification-picker__section-title">
          <div><strong><Star size={16} /> Favorit perangkat</strong><small>Rincian yang sering digunakan, tersimpan khusus untuk akun Anda.</small></div>
          <span>{favoriteNodes.length}</span>
        </div>
        {favoriteNodes.length === 0 ? <p className="bj-classification-picker__empty">Belum ada favorit. Gunakan ikon bintang pada hasil pencarian untuk menyimpan rincian yang sering dipakai.</p> : <>
          <label className="bj-classification-picker__favorite-select">
            <span>Pilih cepat dari favorit saya</span>
            <select
              value={favoriteSelectionId}
              onChange={(event) => {
                const selectedId = event.target.value;
                setFavoriteSelectionId("");
                const node = byId.get(selectedId);
                if (node) chooseNode(node);
              }}
              disabled={disabled}
            >
              <option value="">Pilih kode yang sering digunakan...</option>
              {favoriteNodes.map(({ favorite, node }) => (
                <option key={favorite.id} value={node.id}>{node.kode} · {node.nama}</option>
              ))}
            </select>
          </label>
          <div className="bj-classification-picker__favorite-list">
          {favoriteNodes.map(({ favorite, node }) => (
            <div className="bj-classification-picker__favorite" key={favorite.id}>
              <button type="button" onClick={() => chooseNode(node)} disabled={disabled}>
                <b>{node.kode}</b><span>{node.nama}</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleFavorite(node)}
                disabled={favoriteBusyId === node.id}
                aria-label={"Hapus " + node.nama + " dari favorit"}
                title="Hapus dari favorit"
              ><Star size={15} fill="currentColor" /></button>
            </div>
          ))}
          </div>
        </>}
      </div>

      {(favoriteError || favoriteMessage) && <p className={"bj-classification-picker__feedback" + (favoriteError ? " is-error" : "")}>
        {favoriteError || favoriteMessage}
      </p>}
    </section>
  );
}
