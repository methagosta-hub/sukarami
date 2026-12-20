import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@sanity/client'
import { cmsModules } from '@/lib/cms-fields'
import { requireCmsApiAccess } from '@/lib/cms-auth'

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || '5ggdyiik'
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const allowed = new Set<string>(cmsModules.map((module) => module.type))

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function reader() {
  return createClient({
    projectId,
    dataset,
    apiVersion: '2026-11-28',
    useCdn: false,
  })
}

function writer() {
  const token = process.env.SANITY_API_TOKEN
  if (!token) throw new Error('SANITY_API_TOKEN belum diatur di server.')
  return createClient({
    projectId,
    dataset,
    apiVersion: '2026-11-28',
    useCdn: false,
    token,
  })
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96)
}

const slugSources: Record<string, string> = {
  newsArticle: 'headline',
  announcement: 'title',
  villageActivity: 'title',
  villageService: 'title',
  villageFigure: 'fullName',
}

function revalidateCmsPaths() {
  revalidatePath('/')
  revalidatePath('/admin')
  revalidatePath('/pemerintahan')
  revalidatePath('/profil-desa')
  revalidatePath('/profil-tokoh')
  revalidatePath('/profil-tokoh/[slug]', 'page')
  revalidatePath('/informasi')
  revalidatePath('/berita')
  revalidatePath('/berita/[slug]', 'page')
}

export async function GET(request: NextRequest) {
  const denied = await requireCmsApiAccess()
  if (denied) return denied

  const type = request.nextUrl.searchParams.get('type')
  const id = request.nextUrl.searchParams.get('id')
  if (!type || !allowed.has(type)) {
    return NextResponse.json({ error: 'Modul tidak dikenal.' }, { status: 400 })
  }

  try {
    const client = reader()
    if (id) {
      const doc = await client.getDocument(id)
      return NextResponse.json({ doc })
    }
    const docs = await client.fetch(
      `*[_type==$type]|order(_updatedAt desc)[0...100]{_id,_updatedAt,...}`,
      { type },
    )
    return NextResponse.json({ docs })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal membaca data.' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireCmsApiAccess()
  if (denied) return denied

  try {
    const client = writer()
    const form = await request.formData()
    const type = String(form.get('type') || '')
    const id = String(form.get('id') || '')
    if (!allowed.has(type)) {
      return NextResponse.json({ error: 'Modul tidak dikenal.' }, { status: 400 })
    }

    const data = JSON.parse(String(form.get('data') || '{}')) as Record<string, unknown>

    for (const [key, value] of form.entries()) {
      if (key.startsWith('file:') && value instanceof File && value.size) {
        const field = key.slice(5)
        const isFile = ['file', 'attachment'].includes(field)
        const asset = await client.assets.upload(
          isFile ? 'file' : 'image',
          Buffer.from(await value.arrayBuffer()),
          { filename: value.name, contentType: value.type },
        )
        data[field] = isFile
          ? { _type: 'file', asset: { _type: 'reference', _ref: asset._id } }
          : { _type: 'image', asset: { _type: 'reference', _ref: asset._id } }
      }
    }

    // Slug dibuat otomatis dari headline/judul. Slug lama dipertahankan agar URL terbit tidak berubah.
    const slugSource = slugSources[type]
    if (slugSource && typeof data[slugSource] === 'string') {
      const existing = id
        ? await client.fetch<{ current?: string } | null>(`*[_id==$id][0].slug`, { id })
        : null
      const current = existing?.current
      data.slug = current
        ? { _type: 'slug', current }
        : { _type: 'slug', current: slugify(String(data[slugSource])) }
    }

    if (!String(data.coverAlt || '').trim() && type === 'newsArticle' && typeof data.headline === 'string') data.coverAlt = data.headline
    if (!String(data.backgroundAlt || '').trim() && type === 'heroSection' && typeof data.headline === 'string') data.backgroundAlt = data.headline
    if (!String(data.coverAlt || '').trim() && type === 'villageProfile' && typeof data.title === 'string') data.coverAlt = data.title
    if (!String(data.photoAlt || '').trim() && type === 'organizationMember' && typeof data.fullName === 'string') data.photoAlt = `Foto ${data.fullName}`
    if (!String(data.photoAlt || '').trim() && type === 'villageFigure' && typeof data.fullName === 'string') data.photoAlt = `Foto ${data.fullName}`
    if (!String(data.alt || '').trim() && type === 'galleryItem' && typeof data.title === 'string') data.alt = data.title

    for (const key of ['publishedAt', 'updatedAtEditorial', 'validUntil', 'startAt', 'endAt']) {
      if (typeof data[key] === 'string' && data[key] && !String(data[key]).endsWith('Z')) {
        data[key] = new Date(String(data[key])).toISOString()
      }
    }

    for (const key of ['tags', 'missions', 'requirements']) {
      if (typeof data[key] === 'string') {
        data[key] = (data[key] as string).split('\n').map((value) => value.trim()).filter(Boolean)
      }
    }

    for (const key of ['body', 'history', 'geographicalDescription', 'description', 'biography', 'contributions']) {
      if (typeof data[key] === 'string' && ['newsArticle', 'announcement', 'villageProfile', 'villageActivity', 'villageFigure'].includes(type)) {
        const blocks = (data[key] as string).split(/\n\s*\n/).map((value) => value.trim()).filter(Boolean)
        data[key] = blocks.map((text, index) => ({
          _type: 'block',
          _key: `p${index}`,
          style: 'normal',
          markDefs: [],
          children: [{ _type: 'span', _key: `s${index}`, text, marks: [] }],
        }))
      }
    }

    if (!id && type === 'welcomePopup') {
      if (typeof data.isActive === 'undefined') data.isActive = false
      if (!String(data.altText || '').trim()) data.altText = 'Pengumuman penting Pemerintah Desa Sukarami'
    }
    if (!id && type === 'heroSection') {
      if (typeof data.isVisible === 'undefined') data.isVisible = true
      if (typeof data.backgroundPosition === 'undefined') data.backgroundPosition = 'center 20%'
    }
    if (!id && type === 'callToAction' && typeof data.isVisible === 'undefined') data.isVisible = true
    if (!id && type === 'organizationMember') {
      if (typeof data.organizationUnit === 'undefined') data.organizationUnit = 'Pemerintah Desa'
      if (typeof data.isActive === 'undefined') data.isActive = true
      if (typeof data.showInChart === 'undefined') data.showInChart = true
    }
    if (!id && type === 'villageFigure') {
      if (typeof data.status === 'undefined') data.status = 'draft'
      if (typeof data.isFeatured === 'undefined') data.isFeatured = false
    }
    if (!id && type === 'villageService' && typeof data.isActive === 'undefined') data.isActive = true
    if (!id && type === 'announcement') {
      if (typeof data.status === 'undefined') data.status = 'draft'
      if (typeof data.priority === 'undefined') data.priority = 'normal'
    }
    if (!id && type === 'villageStatistic') {
      if (typeof data.isVerified === 'undefined') data.isVerified = false
      if (typeof data.isVisible === 'undefined') data.isVisible = false
    }
    if (!id && type === 'publicDocument' && typeof data.isPublic === 'undefined') data.isPublic = false
    if (!id && type === 'galleryItem' && typeof data.isPublished === 'undefined') data.isPublished = false

    for (const key of ['_id', '_type', '_rev', '_createdAt', '_updatedAt']) {
      delete data[key]
    }

    const result = id
      ? await client.patch(id).set(data).commit()
      : await client.create({ _type: type, ...data })

    revalidateCmsPaths()
    return NextResponse.json({ ok: true, id: result._id })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menyimpan data.' },
      { status: 500 },
    )
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await requireCmsApiAccess()
  if (denied) return denied

  try {
    const client = writer()
    const id = request.nextUrl.searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'ID dokumen tidak ditemukan.' }, { status: 400 })
    }
    await client.delete(id)
    revalidateCmsPaths()
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menghapus data.' },
      { status: 500 },
    )
  }
}

export async function PATCH(request: NextRequest) {
  const denied = await requireCmsApiAccess()
  if (denied) return denied

  try {
    const body = (await request.json()) as { id?: string; type?: string; status?: string }
    if (!body.id || !body.type || !allowed.has(body.type)) {
      return NextResponse.json({ error: 'ID atau modul tidak valid.' }, { status: 400 })
    }

    const allowedStatuses: Record<string, string[]> = {
      newsArticle: ['draft', 'review', 'published', 'archived'],
      announcement: ['draft', 'published', 'archived'],
      villageActivity: ['upcoming', 'ongoing', 'completed', 'cancelled'],
      villageFigure: ['draft', 'published', 'archived'],
    }
    if (!allowedStatuses[body.type]?.includes(body.status || '')) {
      return NextResponse.json({ error: 'Status tidak sesuai dengan modul.' }, { status: 400 })
    }

    const client = writer()
    const result = await client
      .patch(body.id)
      .set({
        status: body.status,
        ...(body.status === 'published' ? { publishedAt: new Date().toISOString() } : {}),
      })
      .commit()

    revalidateCmsPaths()
    return NextResponse.json({ ok: true, id: result._id })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memperbarui status.' },
      { status: 500 },
    )
  }
}
