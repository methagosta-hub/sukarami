import Link from 'next/link'
import {sanityClient} from '@/lib/sanity'
import { ArrowUpRight, Newspaper, Megaphone, Users, Images, FileText, BriefcaseBusiness, ChartNoAxesColumn, PanelsTopLeft, Settings2, CalendarDays, ShieldCheck, ExternalLink, Sparkles, Network, Award } from 'lucide-react'

export const revalidate = 60

const studioUrl = 'https://bandar-jaya-admin.sanity.studio/'
const modulePaths: Record<string,string> = {newsArticle:'berita',announcement:'pengumuman',villageActivity:'kegiatan',villageProfile:'profil',organizationMember:'perangkat',villageFigure:'tokoh',organizationChart:'struktur-pemerintahan',villageService:'layanan',publicDocument:'dokumen',galleryItem:'galeri',villageStatistic:'statistik',siteSettings:'website',homePage:'beranda',heroSection:'hero',callToAction:'cta',welcomePopup:'popup'}

const modules = [
  {title:'Berita Desa',description:'Tulis berita, unggah foto utama, atur kategori, penulis, dan tanggal terbit.',type:'newsArticle',icon:Newspaper,group:'Informasi'},
  {title:'Pengumuman',description:'Terbitkan informasi resmi, surat edaran, dan lampiran dokumen.',type:'announcement',icon:Megaphone,group:'Informasi'},
  {title:'Kegiatan Desa',description:'Kelola agenda, dokumentasi, lokasi, dan status kegiatan desa.',type:'villageActivity',icon:CalendarDays,group:'Informasi'},
  {title:'Profil Desa',description:'Perbarui sejarah, visi misi, geografis, dan potensi desa.',type:'villageProfile',icon:PanelsTopLeft,group:'Profil & Layanan'},
  {title:'Unsur Pemerintahan',description:'Kelola Kepala Desa, Sekdes, BPD, dan unsur kelembagaan desa.',type:'organizationMember',icon:Users,group:'Profil & Layanan'},
  {title:'Bagan Pemerintahan',description:'Atur posisi kartu pejabat dengan drag-and-drop dan hubungkan garis atasan/induk.',type:'organizationChart',icon:Network,group:'Profil & Layanan'},
  {title:'Profil Tokoh Desa',description:'Terbitkan kisah, kontribusi, dan nilai keteladanan tokoh desa.',type:'villageFigure',icon:Award,group:'Profil & Layanan'},
  {title:'Layanan Desa',description:'Atur jenis layanan, persyaratan, alur, biaya, dan kontak.',type:'villageService',icon:BriefcaseBusiness,group:'Profil & Layanan'},
  {title:'Dokumen Publik',description:'Kelola dokumen PDF yang telah diperiksa dan layak dipublikasikan.',type:'publicDocument',icon:FileText,group:'Media & Data'},
  {title:'Galeri Foto & Video',description:'Unggah dokumentasi dan atur media yang tampil di website.',type:'galleryItem',icon:Images,group:'Media & Data'},
  {title:'Statistik Desa',description:'Masukkan indikator, sumber data, tanggal, dan verifikasi statistik.',type:'villageStatistic',icon:ChartNoAxesColumn,group:'Media & Data'},
  {title:'Pengaturan Website',description:'Atur identitas, alamat, kontak, media sosial, footer, dan SEO.',type:'siteSettings',icon:Settings2,group:'Pengaturan'},
  {title:'Pengaturan Beranda',description:'Atur pengantar, urutan, dan visibilitas bagian halaman utama.',type:'homePage',icon:PanelsTopLeft,group:'Pengaturan'},
  {title:'Hero & Banner Beranda',description:'Ubah headline, foto latar, deskripsi, dan tombol halaman utama.',type:'heroSection',icon:Sparkles,group:'Pengaturan'},
  {title:'Pop-up Selamat Datang',description:'Atur gambar pengumuman penting yang tampil saat pengunjung pertama membuka website.',type:'welcomePopup',icon:Images,group:'Pengaturan'},
  {title:'Banner Ajakan',description:'Kelola banner ajakan dan tombol di bagian bawah beranda.',type:'callToAction',icon:ArrowUpRight,group:'Pengaturan'},
]

async function getCounts() {
  try {
    const types = ['newsArticle','announcement','villageActivity','organizationMember','villageFigure','villageService','publicDocument','galleryItem','villageStatistic','welcomePopup']
    const result = await sanityClient.fetch<Record<string,number>>( `{
      "newsArticle": count(*[_type == "newsArticle"]),
      "announcement": count(*[_type == "announcement"]),
      "villageActivity": count(*[_type == "villageActivity"]),
      "organizationMember": count(*[_type == "organizationMember"]),
      "villageFigure": count(*[_type == "villageFigure"]),
      "villageService": count(*[_type == "villageService"]),
      "publicDocument": count(*[_type == "publicDocument"]),
      "galleryItem": count(*[_type == "galleryItem"]),
      "villageStatistic": count(*[_type == "villageStatistic"]),
      "welcomePopup": count(*[_type == "welcomePopup"])
    }`)
    return {total: types.reduce((sum,key)=>sum+(result?.[key] || 0),0), news:result?.newsArticle || 0, announcements:result?.announcement || 0, documents:result?.publicDocument || 0, gallery:result?.galleryItem || 0, figures:result?.villageFigure || 0}
  } catch {
    return {total:0,news:0,announcements:0,documents:0,gallery:0,figures:0}
  }
}

export default async function AdminDashboardPage() {
  const counts = await getCounts()
  const groups = ['Informasi','Profil & Layanan','Media & Data','Pengaturan']
  return <main className="cms-dashboard">
    <div className="cms-dashboard__topline"><div className="cms-dashboard__topline-inner"><span><span className="cms-dashboard__live-dot"/> PORTAL PENGELOLAAN WEBSITE</span><Link href="/">Lihat website publik <ArrowUpRight size={14}/></Link></div></div>
    <div className="cms-dashboard__container">
      <section className="cms-dashboard__welcome">
        <div className="cms-dashboard__welcome-copy"><span className="cms-dashboard__eyebrow">CONTENT MANAGEMENT SYSTEM</span><h1>Dashboard <em>Konten Desa.</em></h1><p>Kelola informasi, profil, layanan, dan dokumentasi Desa Sukarami dari satu tempat. Semua perubahan konten tersimpan di Sanity dan dapat ditampilkan pada website publik.</p><div className="cms-dashboard__welcome-actions"><a className="cms-dashboard__primary" href={studioUrl} target="_blank" rel="noreferrer">Buka Admin Website <ExternalLink size={16}/></a><Link className="cms-dashboard__secondary" href="/">Kembali ke halaman utama <ArrowUpRight size={16}/></Link></div></div>
        <div className="cms-dashboard__welcome-art"><div className="cms-dashboard__art-orbit cms-dashboard__art-orbit--one"/><div className="cms-dashboard__art-orbit cms-dashboard__art-orbit--two"/><div className="cms-dashboard__art-icon"><PanelsTopLeft size={54} strokeWidth={1.2}/></div><span className="cms-dashboard__art-caption">Sukarami<br/>DIGITAL VILLAGE</span></div>
      </section>
      <section className="cms-dashboard__stats" aria-label="Ringkasan konten">
        <div className="cms-dashboard__stats-heading"><div><span className="cms-dashboard__eyebrow">RINGKASAN</span><h2>Konten website</h2></div><span className="cms-dashboard__refresh"><span className="cms-dashboard__live-dot"/> Data Sanity · diperbarui berkala</span></div>
        <div className="cms-dashboard__stat-grid">
          <div className="cms-dashboard__stat"><span className="cms-dashboard__stat-icon"><PanelsTopLeft size={18}/></span><strong>{counts.total}</strong><span>Total data konten</span></div>
          <div className="cms-dashboard__stat"><span className="cms-dashboard__stat-icon"><Newspaper size={18}/></span><strong>{counts.news}</strong><span>Berita</span></div>
          <div className="cms-dashboard__stat"><span className="cms-dashboard__stat-icon"><Megaphone size={18}/></span><strong>{counts.announcements}</strong><span>Pengumuman</span></div>
          <div className="cms-dashboard__stat"><span className="cms-dashboard__stat-icon"><FileText size={18}/></span><strong>{counts.documents}</strong><span>Dokumen publik</span></div>
          <div className="cms-dashboard__stat"><span className="cms-dashboard__stat-icon"><Images size={18}/></span><strong>{counts.gallery}</strong><span>Galeri media</span></div>
          <div className="cms-dashboard__stat"><span className="cms-dashboard__stat-icon"><Award size={18}/></span><strong>{counts.figures}</strong><span>Profil tokoh</span></div>
        </div>
      </section>
      <section className="cms-dashboard__modules">
        <div className="cms-dashboard__section-heading"><div><span className="cms-dashboard__eyebrow">PUSAT PENGELOLAAN</span><h2>Apa yang ingin Anda kelola?</h2><p>Pilih modul untuk melihat daftar data, menambah konten, mengedit, atau menghapus langsung dari dashboard ini.</p></div><span className="cms-dashboard__module-count">16 RUANG KERJA</span></div>
        {groups.map(group=><div className="cms-dashboard__group" key={group}><h3>{group}</h3><div className="cms-dashboard__module-grid">{modules.filter(item=>item.group===group).map(item=>{const Icon=item.icon;return <Link className="cms-dashboard__module" href={`/admin/${modulePaths[item.type]}`} key={item.type}><span className="cms-dashboard__module-icon"><Icon size={21} strokeWidth={1.7}/></span><span className="cms-dashboard__module-copy"><strong>{item.title}</strong><small>{item.description}</small></span><ArrowUpRight className="cms-dashboard__module-arrow" size={17}/></Link>})}</div></div>)}
      </section>
      <section className="cms-dashboard__guide"><div className="cms-dashboard__guide-icon"><ShieldCheck size={22}/></div><div><strong>Konten tetap dikelola dengan aman</strong><p>Kelola konten langsung dari dashboard ini: lihat daftar posting, cari dan filter status, tambah, edit, terbitkan, jadikan draf, atau hapus. Sanity Studio tetap tersedia sebagai alat editorial lanjutan.</p></div><a href={studioUrl} target="_blank" rel="noreferrer">Masuk ke Sanity <ArrowUpRight size={15}/></a></section>
      <footer className="cms-dashboard__footer"><span>© Pemerintah Desa Sukarami</span><span>CONTENT MANAGEMENT · POWERED BY SANITY</span></footer>
    </div>
  </main>
}
