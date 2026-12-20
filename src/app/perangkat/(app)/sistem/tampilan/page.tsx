import { UiLayoutSettings } from "@/components/perangkat/ui-layout-settings";

export default function TampilanLayoutPage() {
  return <div className="bj-page bj-page--settings">
    <div className="bj-page-title"><div><span className="bj-eyebrow">PENGATURAN · SISTEM</span><h1>Tampilan & Layout</h1><p>Pilih workspace dan pulihkan preferensi tampilan tanpa mengubah data desa.</p></div></div>
    <UiLayoutSettings />
  </div>;
}
