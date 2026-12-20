# Arsitektur workflow n8n

Status PARTIAL rancangan. n8n mengelola keadaan proses, approval dan jadwal. Worker mengerjakan operasi vendor melalui adapter engine DDM. Registry provisioning menyimpan receipt dan lock per target. Referensi arsitektur existing adalah DDM UpdateEngine.cjs, MasterRegistryStore.cs, dan docs/GLOBAL-UPDATE-ENGINE.md.

| Tahap | Risiko dan dependensi | Aksi dan bukti keluaran |
| --- | --- | --- |
| Intake dan plan | Tinggi, village config dan manifest | Validasi identitas, owner, biaya, region dan scope. Kunci idempotensi villageId+release+operation. Keluarkan dry-run plan sanitasi. |
| Repo dan personalisasi | Tinggi, template dan PrepareVillage.cjs | Verifikasi versi yang disalin, hasilkan perubahan source terstruktur, simpan repo/commit dan hash file. |
| Database dan admin | Kritis, baseline/seed dan ProvisionSupabase.cjs serta ProvisionAdministrator.cjs | Bootstrap target kosong, verifikasi kontrak dan undangan admin, simpan ref serta receipt. |
| CMS | Kritis, ProvisionSanity.cjs | Datangkan project/dataset target, schema, seed netral, CORS dan izin editor. |
| Preview | Tinggi, ProvisionVercel.cjs dan config bundle | Bind repo, env dan project, jalankan Preview, tes fungsi, identitas dan isolasi. |
| Promosi dan monitoring | Kritis, receipt Preview dan izin operator | Domain/production memerlukan approval pilot. Simpan commit, hasil health, deployment ID dan status. Verifikasi target pada setiap monitor/run update. |

Gunakan lock target dengan lease, checkpoint setelah verifikasi, retry terbatas dengan backoff dan Retry-After. Timeout setelah create masuk status RECONCILE dengan lookup terotorisasi sebelum mencoba ulang. Pause berlaku pada batas tahap. Kegagalan menyimpan receipt sanitasi dan mengirim error workflow; tidak menghapus resource otomatis. Pantau health, build dan drift tanpa mengarsipkan payload warga. [HTTP Request n8n](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest) · [Error workflow](https://docs.n8n.io/build/flow-logic/handle-errors-gracefully)

[Perbandingan integrasi](N8N_ENGINE_INTEGRATION_PLAN.md) · [Pemetaan API](PROVISIONING_API_MAPPING.md)
