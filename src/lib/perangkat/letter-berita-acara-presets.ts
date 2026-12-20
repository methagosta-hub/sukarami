import type { LetterPreset } from "./letter-presets";

/**
 * Format Berita Acara untuk administrasi Pemerintah Desa Sukarami.
 * Isian berkurung kurawal akan menjadi kolom yang wajib dilengkapi saat
 * petugas membuat dokumen. Template ini tidak mengharuskan pemilihan warga.
 */
export const BERITA_ACARA_PRESETS: LetterPreset[] = [
  {
    id: "ba-musdes",
    category: "Administrasi Rapat",
    name: "Berita Acara Musyawarah Desa (Musdes / Musrenbangdes)",
    code: "BA-MUSDES",
    classificationCode: "BA",
    heading: "BERITA ACARA MUSYAWARAH DESA",
    subject: "Pelaksanaan Musyawarah Desa",
    description: "Mencatat pelaksanaan, peserta, pembahasan, keputusan, dan tindak lanjut Musdes atau Musrenbangdes.",
    requiresResident: false,
    showSignature: true,
    openingParagraphs: [
      "Pada hari {{hari_tanggal}}, pukul {{waktu_mulai}} sampai dengan {{waktu_selesai}}, bertempat di {{tempat_musyawarah}}, telah diselenggarakan {{jenis_musyawarah}} oleh Pemerintah Desa Sukarami bersama Badan Permusyawaratan Desa (BPD) dan unsur masyarakat.",
      "Musyawarah dilaksanakan berdasarkan {{dasar_musyawarah}}."
    ],
    bodyParagraphs: [
      "Musyawarah dipimpin oleh {{nama_pimpinan_musyawarah}} selaku {{jabatan_pimpinan_musyawarah}} dan dicatat oleh {{nama_notulis}}. Jumlah peserta yang hadir sebanyak {{jumlah_peserta}} orang, mewakili unsur {{unsur_peserta}}.",
      "Pokok agenda yang dibahas meliputi: {{agenda_musyawarah}}.",
      "Ringkasan jalannya pembahasan dan pendapat peserta: {{ringkasan_pembahasan}}.",
      "Setelah dilakukan pembahasan dan musyawarah, forum menyepakati hal-hal sebagai berikut: {{hasil_kesepakatan}}.",
      "Tindak lanjut, penanggung jawab, dan batas waktu pelaksanaan: {{tindak_lanjut_musyawarah}}.",
      "Lampiran yang menjadi bagian tidak terpisahkan dari berita acara ini: {{lampiran_musyawarah}}."
    ],
    purpose: "Berita Acara ini menjadi dokumentasi resmi pelaksanaan musyawarah dan dasar tindak lanjut sesuai kewenangan serta ketentuan yang berlaku.",
    closingParagraphs: [
      "Demikian Berita Acara Musyawarah Desa ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.",
      "PIMPINAN MUSYAWARAH,\n\n\n{{nama_pimpinan_musyawarah}}\n{{jabatan_pimpinan_musyawarah}}",
      "NOTULIS,\n\n\n{{nama_notulis}}",
      "PERWAKILAN BPD,\n\n\n{{nama_perwakilan_bpd}}\n{{jabatan_perwakilan_bpd}}"
    ],
    residentFields: []
  },
  {
    id: "ba-bast",
    category: "Aset & Serah Terima",
    name: "Berita Acara Serah Terima (BAST)",
    code: "BA-BAST",
    classificationCode: "BA",
    heading: "BERITA ACARA SERAH TERIMA",
    subject: "Serah Terima Barang / Aset / Pekerjaan / Jabatan",
    description: "Bukti administrasi penyerahan dan penerimaan barang, aset, hasil pekerjaan, bantuan, atau jabatan.",
    requiresResident: false,
    showSignature: false,
    openingParagraphs: [
      "Pada hari {{hari_tanggal}}, pukul {{waktu_serah_terima}}, bertempat di {{tempat_serah_terima}}, kami yang bertanda tangan di bawah ini telah melaksanakan serah terima {{jenis_objek_serah_terima}} berdasarkan {{dasar_serah_terima}}."
    ],
    bodyParagraphs: [
      "PIHAK KESATU (YANG MENYERAHKAN):\nNama: {{nama_pihak_kesatu}}\nJabatan / Instansi: {{jabatan_pihak_kesatu}}\nAlamat: {{alamat_pihak_kesatu}}.",
      "PIHAK KEDUA (YANG MENERIMA):\nNama: {{nama_pihak_kedua}}\nJabatan / Instansi: {{jabatan_pihak_kedua}}\nAlamat: {{alamat_pihak_kedua}}.",
      "Objek yang diserahterimakan: {{uraian_objek_serah_terima}}.",
      "Rincian jumlah / volume / spesifikasi: {{rincian_volume_spesifikasi}}.",
      "Kondisi pada saat penyerahan: {{kondisi_objek_serah_terima}}.",
      "Nilai barang / pekerjaan (apabila relevan): {{nilai_objek_serah_terima}}.",
      "Lokasi atau tempat penempatan objek: {{lokasi_objek_serah_terima}}.",
      "Sejak ditandatanganinya berita acara ini, tanggung jawab atas objek yang diserahterimakan beralih kepada Pihak Kedua sesuai ruang lingkup dan ketentuan yang disepakati, dengan tetap memperhatikan dokumen kontrak, ketentuan aset, dan peraturan yang berlaku.",
      "Dokumen pendukung: {{lampiran_serah_terima}}."
    ],
    purpose: "Berita Acara ini menjadi bukti administrasi serah terima dan dibuat dalam rangkap {{jumlah_rangkap}} yang masing-masing mempunyai kekuatan pembuktian yang sama sesuai ketentuan yang berlaku.",
    closingParagraphs: [
      "Demikian Berita Acara Serah Terima ini dibuat dan ditandatangani oleh kedua belah pihak dalam keadaan sadar, tanpa paksaan dari pihak mana pun, untuk dipergunakan sebagaimana mestinya.",
      "PIHAK KESATU,\n(YANG MENYERAHKAN)\n\n\n{{nama_pihak_kesatu}}\n{{jabatan_pihak_kesatu}}",
      "PIHAK KEDUA,\n(YANG MENERIMA)\n\n\n{{nama_pihak_kedua}}\n{{jabatan_pihak_kedua}}",
      "SAKSI I,\n\n\n{{nama_saksi_pertama}}",
      "SAKSI II,\n\n\n{{nama_saksi_kedua}}"
    ],
    residentFields: []
  },
  {
    id: "ba-pemeriksaan-verifikasi",
    category: "Pemeriksaan & Verifikasi",
    name: "Berita Acara Pemeriksaan / Verifikasi Lapangan",
    code: "BA-VERIF",
    classificationCode: "BA",
    heading: "BERITA ACARA PEMERIKSAAN / VERIFIKASI LAPANGAN",
    subject: "Hasil Pemeriksaan dan Verifikasi",
    description: "Mendokumentasikan pemeriksaan administrasi, kondisi fisik, kemajuan pekerjaan, inventaris, atau verifikasi faktual.",
    requiresResident: false,
    showSignature: true,
    openingParagraphs: [
      "Pada hari {{hari_tanggal}}, pukul {{waktu_pemeriksaan}}, bertempat di {{lokasi_pemeriksaan}}, Tim Pemeriksa telah melaksanakan pemeriksaan / verifikasi terhadap {{objek_pemeriksaan}} berdasarkan {{dasar_pemeriksaan}}."
    ],
    bodyParagraphs: [
      "Pemeriksaan dilaksanakan oleh tim dengan susunan sebagai berikut: Ketua Tim: {{nama_ketua_tim}} ({{jabatan_ketua_tim}}); Anggota: {{nama_anggota_tim}}.",
      "Ruang lingkup dan metode pemeriksaan: {{ruang_lingkup_metode_pemeriksaan}}.",
      "Kondisi atau keadaan objek pada saat pemeriksaan: {{kondisi_objek_diperiksa}}.",
      "Hasil pengukuran / kemajuan fisik / persentase capaian (apabila relevan): {{hasil_pengukuran_capaian}}.",
      "Temuan pemeriksaan, ketidaksesuaian, dan keterangan pendukung: {{temuan_pemeriksaan}}.",
      "Kesimpulan hasil pemeriksaan: {{kesimpulan_pemeriksaan}}.",
      "Rekomendasi dan tindak lanjut yang diperlukan, termasuk penanggung jawab serta batas waktu: {{rekomendasi_tindak_lanjut}}.",
      "Dokumen, foto, daftar cek, atau bukti lain yang dilampirkan: {{lampiran_pemeriksaan}}."
    ],
    purpose: "Berita Acara ini merupakan catatan hasil pemeriksaan pada waktu dan kondisi sebagaimana disebutkan di atas, untuk digunakan sebagai bahan tindak lanjut oleh pejabat atau instansi yang berwenang.",
    closingParagraphs: [
      "Demikian Berita Acara Pemeriksaan / Verifikasi Lapangan ini dibuat dengan sebenarnya berdasarkan hasil pemeriksaan dan keterangan yang diperoleh di lapangan.",
      "KETUA TIM PEMERIKSA,\n\n\n{{nama_ketua_tim}}\n{{jabatan_ketua_tim}}",
      "ANGGOTA TIM PEMERIKSA,\n\n\n{{nama_anggota_tim}}"
    ],
    residentFields: []
  },
  {
    id: "ba-mediasi",
    category: "Mediasi & Kesepakatan",
    name: "Berita Acara Mediasi / Kesepakatan Para Pihak",
    code: "BA-MEDIASI",
    classificationCode: "BA",
    heading: "BERITA ACARA MEDIASI DAN KESEPAKATAN PARA PIHAK",
    subject: "Fasilitasi Penyelesaian Perselisihan",
    description: "Mencatat proses fasilitasi musyawarah warga, pokok perselisihan, pernyataan, dan kesepakatan sukarela para pihak.",
    requiresResident: false,
    showSignature: false,
    openingParagraphs: [
      "Pada hari {{hari_tanggal}}, pukul {{waktu_mediasi}}, bertempat di {{tempat_mediasi}}, telah dilaksanakan fasilitasi mediasi secara musyawarah oleh Pemerintah Desa Sukarami atas perselisihan mengenai {{pokok_perselisihan}}."
    ],
    bodyParagraphs: [
      "PIHAK PERTAMA:\nNama: {{nama_pihak_pertama}}\nAlamat: {{alamat_pihak_pertama}}.",
      "PIHAK KEDUA:\nNama: {{nama_pihak_kedua}}\nAlamat: {{alamat_pihak_kedua}}.",
      "Fasilitator / Mediator: {{nama_mediator}}, {{jabatan_mediator}}.",
      "Kronologi singkat dan pokok permasalahan yang disampaikan: {{kronologi_perselisihan}}.",
      "Pernyataan atau tanggapan Pihak Pertama: {{pernyataan_pihak_pertama}}.",
      "Pernyataan atau tanggapan Pihak Kedua: {{pernyataan_pihak_kedua}}.",
      "Setelah para pihak diberikan kesempatan menyampaikan keterangan dan bermusyawarah, para pihak menyatakan sepakat secara sukarela atas hal-hal berikut: {{butir_kesepakatan}}.",
      "Pelaksanaan kesepakatan, penanggung jawab, dan tenggat waktu: {{pelaksanaan_kesepakatan}}.",
      "Saksi-saksi yang hadir: {{nama_saksi_pertama}} dan {{nama_saksi_kedua}}."
    ],
    purpose: "Berita Acara ini mencatat proses fasilitasi dan kesepakatan yang dinyatakan para pihak. Dokumen ini bukan putusan pengadilan, penetapan hak atas tanah, atau pengganti kewenangan lembaga yang berwenang.",
    closingParagraphs: [
      "Para pihak menyatakan telah membaca atau mendapat penjelasan mengenai isi Berita Acara ini, memahami, dan menandatanganinya secara sukarela tanpa paksaan.",
      "PIHAK PERTAMA,\n\n\n{{nama_pihak_pertama}}",
      "PIHAK KEDUA,\n\n\n{{nama_pihak_kedua}}",
      "SAKSI-SAKSI,\n1. {{nama_saksi_pertama}}\n\n2. {{nama_saksi_kedua}}",
      "MEDIATOR / FASILITATOR,\n\n\n{{nama_mediator}}\n{{jabatan_mediator}}"
    ],
    residentFields: []
  },
  {
    id: "ba-kejadian-bencana-pemusnahan",
    category: "Kejadian, Bencana & Pemusnahan",
    name: "Berita Acara Kejadian / Bencana / Pemusnahan",
    code: "BA-KEJADIAN",
    classificationCode: "BA",
    heading: "BERITA ACARA KEJADIAN / BENCANA / PEMUSNAHAN",
    subject: "Pencatatan Peristiwa dan Tindak Lanjut",
    description: "Dokumentasi kejadian khusus, bencana, kehilangan, kerusakan, atau pemusnahan barang dan arsip.",
    requiresResident: false,
    showSignature: true,
    openingParagraphs: [
      "Pada hari {{hari_tanggal}}, sekitar pukul {{waktu_peristiwa}}, bertempat di {{lokasi_peristiwa}}, telah terjadi / dilaksanakan {{jenis_peristiwa}}."
    ],
    bodyParagraphs: [
      "Peristiwa diketahui dan dilaporkan oleh {{nama_pelapor}} selaku {{jabatan_pelapor}}.",
      "Kronologi peristiwa secara berurutan: {{kronologi_peristiwa}}.",
      "Objek, barang, arsip, fasilitas, atau wilayah yang terdampak: {{objek_terdampak}}.",
      "Kondisi dan dampak yang dapat diamati: {{kondisi_dan_dampak}}.",
      "Taksiran kerugian atau nilai dampak (jika dapat dihitung): {{taksiran_kerugian}}.",
      "Langkah penanganan yang telah dilakukan, termasuk metode pemusnahan apabila berita acara ini digunakan untuk pemusnahan: {{langkah_penanganan}}.",
      "Saksi utama yang mengetahui peristiwa: {{nama_saksi_utama}}.",
      "Rencana tindak lanjut dan kebutuhan pelaporan kepada instansi terkait: {{tindak_lanjut_peristiwa}}.",
      "Bukti pendukung yang dilampirkan, seperti foto, daftar barang, dokumen pemeriksaan, atau keterangan saksi: {{lampiran_peristiwa}}."
    ],
    purpose: "Berita Acara ini dibuat sebagai dokumentasi dan dasar pelaporan atau tindak lanjut administratif sesuai kewenangan. Penetapan status bencana, penghapusan aset, dan pemusnahan arsip tetap harus mengikuti prosedur serta persetujuan pejabat yang berwenang.",
    closingParagraphs: [
      "Demikian Berita Acara ini dibuat berdasarkan keadaan dan keterangan yang diketahui pada saat pencatatan, untuk dipergunakan sebagaimana mestinya.",
      "PELAPOR,\n\n\n{{nama_pelapor}}\n{{jabatan_pelapor}}",
      "SAKSI,\n\n\n{{nama_saksi_utama}}"
    ],
    residentFields: []
  }
];
