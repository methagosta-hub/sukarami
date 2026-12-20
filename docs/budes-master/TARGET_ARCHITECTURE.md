# Arsitektur target

| Komponen | Tanggung jawab | Risiko dan dependensi |
| --- | --- | --- |
| Sukarami | Referensi aplikasi dan kontrak fitur yang sedang berkembang. | Tinggi, perubahan lokal harus ditinjau sebelum dipromosikan ke master. Lihat src, studio dan supabase. |
| GitHub budes-master | Source netral immutable per rilis, schema konfigurasi, manifest baseline dan CI. | Tinggi, perlu release pin dan allowlist artefak. [Template](MASTER_READINESS_REPORT.md) |
| Factory n8n | Intake, approval, antrean, monitoring, status dan koordinasi rollback. | Kritis, perlu registry durabel dan lock per desa. [Workflow](N8N_WORKFLOW_ARCHITECTURE.md) |
| DDM engine melalui worker | Persiapan source, provisioning, checksum, kompatibilitas, verifikasi dan update. UI Windows tetap tersedia untuk operasi manual yang disetujui. | Tinggi, adaptasi kontrak JSON, runtime dan credential refs. [Reuse](DESA_DIGITAL_MANAGER_REUSE_AUDIT.md) |
| Infrastruktur per desa | Repo, project Supabase, project/dataset Sanity, project Vercel dan domain independen. | Kritis, pasangan target divalidasi terhadap receipt sebelum operasi. [Isolasi](SECURITY_AND_DATA_ISOLATION.md) |
| PWA warga | Rilis mandiri yang memakai kontrak portal versi teruji terhadap deployment desa. | Tinggi, perlu resolver target yang tepercaya dan scope sesi. [Kontrak PWA](PWA_MULTI_VILLAGE_COMPATIBILITY.md) |

```mermaid
flowchart LR
  Ref["Sukarami"] --> Release["Rilis budes-master"]
  Intake["Konfigurasi desa"] --> N["n8n"]
  Release --> N
  N <--> Registry["Registry dan receipt"]
  N --> Worker["Worker dengan engine DDM"]
  Worker --> G["Repo desa"]
  Worker --> DB["Supabase desa"]
  Worker --> CMS["Sanity desa"]
  Worker --> V["Vercel desa"]
  G --> V
  V --> DB
  V --> CMS
  P["PWA warga"] -->|"Kontrak portal desa"| DB
```

Pada diagram, hubungan PWA ke Supabase berjalan melalui API server PWA yang menunjuk target desa terverifikasi. Website dan PWA memakai kontrak kompatibel. Jalur distribusi PWA berdiri sendiri. Untuk update website, gunakan satu jalur deployment per operasi, validasi Preview, teruskan hanya setelah approval, dan pertahankan receipt rollback yang dikaitkan ke deployment sehat sebelumnya.
