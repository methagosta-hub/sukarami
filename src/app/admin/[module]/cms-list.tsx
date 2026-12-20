'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type Doc = {
  _id: string
  _updatedAt?: string
  headline?: string
  title?: string
  slug?: { current?: string }
  status?: string
  publishedAt?: string
  category?: string
  startAt?: string
  priority?: string
}

export function CmsList({
  module,
  type,
  title,
  singular,
  titleField,
  initialDocs,
}: {
  module: string
  type: string
  title: string
  singular: string
  titleField: string
  initialDocs: Doc[]
}) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')

  const docs = useMemo(
    () =>
      initialDocs.filter((doc) => {
        const text = String(doc[titleField as keyof Doc] || '').toLowerCase()
        const match =
          text.includes(search.toLowerCase()) ||
          String(doc.slug?.current || '').includes(search.toLowerCase())
        const state = doc.status || 'Tersimpan'
        return match && (status === 'all' || state === status)
      }),
    [initialDocs, search, status, titleField],
  )

  async function action(doc: Doc, kind: 'publish' | 'draft' | 'delete') {
    if (
      kind === 'delete' &&
      !window.confirm(
        `Hapus ${singular} “${doc[titleField as keyof Doc] || 'tanpa judul'}” secara permanen?`,
      )
    ) {
      return
    }

    setBusy(doc._id)
    setNotice('')

    try {
      const response =
        kind === 'delete'
          ? await fetch(`/api/cms?id=${encodeURIComponent(doc._id)}`, {
              method: 'DELETE',
            })
          : await fetch('/api/cms', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: doc._id,
                type,
                status: kind === 'publish' ? 'published' : 'draft',
              }),
            })

      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Aksi gagal.')

      setNotice(
        kind === 'delete'
          ? 'Konten berhasil dihapus.'
          : kind === 'publish'
            ? 'Konten berhasil diterbitkan.'
            : 'Konten dikembalikan menjadi draf.',
      )
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Terjadi kesalahan.')
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="cms-module-list">
      <div className="cms-list-tools">
        <input
          aria-label="Cari konten"
          placeholder={`Cari ${singular.toLowerCase()} atau slug…`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Filter status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">Semua status</option>
          <option value="published">Terbit</option>
          <option value="draft">Draf</option>
          <option value="review">Ditinjau</option>
          <option value="archived">Arsip</option>
          <option value="upcoming">Akan datang</option>
          <option value="ongoing">Berlangsung</option>
          <option value="completed">Selesai</option>
          <option value="cancelled">Dibatalkan</option>
          <option value="Tersimpan">Tersimpan</option>
        </select>
        <span>
          {docs.length} dari {initialDocs.length} konten
        </span>
      </div>

      {notice && (
        <p className="cms-list-notice" role="status">
          {notice}
        </p>
      )}

      {docs.length === 0 ? (
        <div className="cms-module-empty">
          <strong>
            {initialDocs.length
              ? 'Tidak ada konten yang cocok.'
              : `Belum ada ${title.toLowerCase()}.`}
          </strong>
          <p>
            {initialDocs.length
              ? 'Ubah kata pencarian atau filter status.'
              : 'Mulai dengan menambahkan konten pertama.'}
          </p>
          <Link className="cms-dashboard__primary" href={`/admin/${module}?new=1`}>
            + Tambah {singular}
          </Link>
        </div>
      ) : (
        <div className="cms-module-table">
          {docs.map((doc) => {
            const label = String(doc[titleField as keyof Doc] || 'Tanpa judul')
            const state = doc.status || 'Tersimpan'
            const canPublish =
              type === 'newsArticle' ||
              type === 'announcement' ||
              type === 'villageFigure'

            return (
              <article
                className="cms-module-row cms-module-row--managed"
                key={doc._id}
              >
                <Link
                  className="cms-module-row__main"
                  href={`/admin/${module}?id=${encodeURIComponent(doc._id)}`}
                >
                  <span>
                    <strong>{label}</strong>
                    <small>
                      /
                      {type === 'newsArticle'
                        ? 'berita'
                        : type === 'announcement'
                          ? 'pengumuman'
                          : type === 'villageActivity'
                            ? 'kegiatan'
                            : type === 'villageFigure'
                              ? 'profil-tokoh'
                              : module}
                      /{doc.slug?.current || 'slug-belum-dibuat'} · Diperbarui{' '}
                      {doc._updatedAt
                        ? new Date(doc._updatedAt).toLocaleDateString('id-ID')
                        : '—'}
                    </small>
                  </span>
                  <span className="cms-module-row__status">{state}</span>
                  <span className="cms-list-edit">Edit →</span>
                </Link>

                <div className="cms-list-actions">
                  {canPublish && state !== 'published' && (
                    <button
                      disabled={busy === doc._id}
                      onClick={() => action(doc, 'publish')}
                    >
                      Terbitkan
                    </button>
                  )}
                  {canPublish && state === 'published' && (
                    <button
                      disabled={busy === doc._id}
                      onClick={() => action(doc, 'draft')}
                    >
                      Jadikan draf
                    </button>
                  )}
                  <button
                    className="cms-list-delete"
                    disabled={busy === doc._id}
                    onClick={() => action(doc, 'delete')}
                  >
                    Hapus
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
