"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { archiveMasterTemplate, importPortableHybridTemplates } from "@/app/perangkat/(app)/templat-surat/studio/actions";
import { TemplateVersionHistory } from "@/components/perangkat/template-version-history";
import { TemplateArchiveButton } from "@/components/perangkat/template-archive-button";

type Entry = Record<string, unknown>;
type Props = { templates: Entry[]; versions: Entry[]; services: Entry[]; canArchive: boolean; initialQuery?: string; initialStatus?: string };
const archived = (template: Entry) => Boolean(template.diarsipkan_pada);
const latestFor = (versions: Entry[], id: unknown) => versions.filter(version => String(version.templat_surat_id) === String(id)).sort((a,b)=>Number(b.nomor_versi)-Number(a.nomor_versi))[0];
const editorFor = (version?: Entry) => (version?.konfigurasi_tampilan as Entry|null)?.schemaVersion===2 ? "Hybrid V2" : "Legacy V1";

export function TemplateLibrary({ templates, versions, services, canArchive, initialQuery = "", initialStatus = "all" }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [query,setQuery]=useState(initialQuery);
  const [status,setStatus]=useState(initialStatus==="Aktif"?"active":initialStatus==="Nonaktif"?"inactive":initialStatus==="Arsip"?"archive":initialStatus);
  const [selected,setSelected]=useState<string[]>([]);
  const [preview,setPreview]=useState<Entry|null>(null);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const visible=useMemo(()=>templates.filter(template=>{
    const isArchived=archived(template);
    const matchesStatus=status==="all"||(status==="archive"?isArchived:status==="active"?template.aktif===true&&!isArchived:template.aktif!==true&&!isArchived);
    return matchesStatus&&(`${String(template.nama_templat??"")} ${String(template.kode_templat??"")}`).toLocaleLowerCase("id").includes(query.trim().toLocaleLowerCase("id"));
  }),[templates,status,query]);
  const selectedEntries=templates.filter(template=>selected.includes(String(template.id)));
  const activeCount=templates.filter(t=>t.aktif===true&&!archived(t)).length;
  const inactiveCount=templates.filter(t=>t.aktif!==true&&!archived(t)).length;
  const archiveCount=templates.filter(archived).length;

  function toggle(id:string,checked:boolean){setSelected(current=>checked?[...new Set([...current,id])]:current.filter(value=>value!==id));}
  function exportSelected(){
    const exports=selectedEntries.flatMap(template=>{
      const version=latestFor(versions,template.id);
      const config=version?.konfigurasi_tampilan as Entry|null;
      const studioDocument=config?.studio;
      return config?.schemaVersion===2&&studioDocument?[{document:studioDocument}]:[];
    });
    if(!exports.length){setFeedback("Pilih template Hybrid V2. Template Legacy perlu dikonversi melalui Studio sebelum dapat diekspor sebagai paket impor.");return;}
    const bundle={format:"bandar-jaya-hybrid-template/v1",exportedAt:new Date().toISOString(),templates:exports};
    const url=URL.createObjectURL(new Blob([JSON.stringify(bundle,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="bandar-jaya-template-bundle.json";anchor.click();URL.revokeObjectURL(url);
    setFeedback(`${exports.length} template Hybrid diekspor sebagai JSON. Template Legacy terpilih tidak disertakan.`);
  }
  async function importFile(file?:File){
    if(!file)return;
    setBusy(true);setFeedback("");
    try{
      const parsed=JSON.parse(await file.text()) as unknown;
      const result=await importPortableHybridTemplates(parsed);
      if(!result.ok){setFeedback(result.message);return;}
      setFeedback(`${result.imported.length} draf berhasil diimpor: ${result.imported.join(", ")}. Draf nonaktif dan belum terhubung ke layanan.`);
      router.refresh();
    }catch(error){setFeedback(error instanceof Error?`JSON tidak valid: ${error.message}`:"Berkas JSON tidak dapat dibaca.");}
    finally{setBusy(false);if(fileRef.current)fileRef.current.value="";}
  }
  async function archiveSelected(){
    if(!canArchive||!selectedEntries.length||busy)return;
    const reason=window.prompt("Alasan pengarsipan template terpilih:","Template percobaan tidak lagi digunakan.");
    if(reason===null)return;
    if(!reason.trim()){setFeedback("Alasan pengarsipan wajib diisi.");return;}
    if(!window.confirm(`Arsipkan ${selectedEntries.length} master? Versi dan arsip surat tetap disimpan.`))return;
    setBusy(true);setFeedback("");
    const results=[] as {name:string;ok:boolean;message?:string;warningServices?:string[]}[];
    for(const template of selectedEntries){
      const result=await archiveMasterTemplate(String(template.id),reason);
      results.push({name:String(template.nama_templat),ok:result.ok,...(result.ok?{warningServices:result.warningServices}:{message:result.message})});
    }
    const successes=results.filter(item=>item.ok);
    const warnings=successes.flatMap(item=>item.warningServices??[]);
    setFeedback(`${successes.length} dari ${results.length} template diarsipkan.${warnings.length?` Layanan terkait perlu menerbitkan format baru: ${[...new Set(warnings)].join(", ")}.`:""}${results.some(item=>!item.ok)?` Gagal: ${results.filter(item=>!item.ok).map(item=>`${item.name} (${item.message})`).join("; ")}`:""}`);
    setSelected([]);setBusy(false);router.refresh();
  }

  return <>
    <section style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:14}}>
      <div><h1 style={{marginBottom:3}}>Master Template Surat</h1><p style={{margin:0,color:"#64748b"}}>Cari, tinjau, pindahkan, dan kelola format surat.</p></div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="bj-button" href="/perangkat/templat-surat?editor=legacy">Editor lama</Link><button className="bj-button" type="button" disabled={busy} onClick={()=>fileRef.current?.click()}>Impor JSON</button><input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={event=>void importFile(event.target.files?.[0])}/><Link className="bj-button bj-button--primary" href="/perangkat/templat-surat/studio">+ Template Hybrid</Link></div>
    </section>
    <section aria-label="Ringkasan template" style={{display:"flex",gap:16,flexWrap:"wrap",padding:"8px 0 14px",color:"#475569",fontSize:13}}><span>Total <b>{templates.length}</b></span><span>Aktif <b>{activeCount}</b></span><span>Nonaktif <b>{inactiveCount}</b></span><span>Arsip <b>{archiveCount}</b></span></section>
    <section style={{position:"sticky",top:0,zIndex:4,display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",padding:"10px 0",background:"#eef3f8",borderBlock:"1px solid #d7e0e9"}} aria-label="Pencarian dan filter template">
      <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama atau kode…" aria-label="Cari nama atau kode template" style={{width:"min(360px,100%)"}}/>
      <select value={status} onChange={e=>setStatus(e.target.value)} aria-label="Filter status"><option value="all">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option><option value="archive">Arsip</option></select>
      <span style={{fontSize:12,color:"#64748b"}}>{visible.length} hasil · {selectedEntries.length} dipilih</span>
      <span style={{flex:1}}/>
      <label style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:12}}><input type="checkbox" checked={visible.length>0&&visible.every(item=>selected.includes(String(item.id)))} onChange={e=>setSelected(current=>e.target.checked?[...new Set([...current,...visible.map(item=>String(item.id))])]:current.filter(id=>!visible.some(item=>String(item.id)===id)))}/> Pilih semua hasil</label>
      <button className="bj-button" type="button" disabled={!selectedEntries.length} onClick={exportSelected}>Ekspor terpilih</button>
      {canArchive&&<button className="bj-button" type="button" disabled={!selectedEntries.length||busy} onClick={()=>void archiveSelected()}>{busy?"Memproses…":"Arsipkan terpilih"}</button>}
    </section>
    {feedback&&<p role="status" style={{padding:"8px 10px",border:"1px solid #cbd5e1",background:"#f8fafc",fontSize:13}}>{feedback}</p>}
    <div style={{maxHeight:"70vh",overflow:"auto",border:"1px solid #dce5eb",borderRadius:8,background:"white"}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
        <thead style={{position:"sticky",top:0,zIndex:2,background:"#f8fafc",textAlign:"left"}}><tr>{["","Master template","Versi / status","Format","Tindakan"].map((label,index)=><th key={index} style={{padding:"9px 10px",borderBottom:"1px solid #dce5eb",fontWeight:600}}>{label}</th>)}</tr></thead>
        <tbody>{visible.map(template=>{
          const version=latestFor(versions,template.id);const isArchived=archived(template);const hybrid=editorFor(version)==="Hybrid V2";
          const versionList=versions.filter(item=>String(item.templat_surat_id)===String(template.id)).sort((a,b)=>Number(b.nomor_versi)-Number(a.nomor_versi));
          return <tr key={String(template.id)} style={{borderBottom:"1px solid #edf1f5",background:isArchived?"#fafafa":"white"}}>
            <td style={{padding:"8px 10px",width:34}}><input type="checkbox" aria-label={`Pilih ${String(template.nama_templat)}`} checked={selected.includes(String(template.id))} onChange={event=>toggle(String(template.id),event.target.checked)}/></td>
            <td style={{padding:"8px 10px",minWidth:240}}><strong style={{fontWeight:650}}>{String(template.nama_templat)}</strong><div style={{fontSize:11,color:"#64748b",marginTop:2}}>{String(template.kode_templat)} · {String(template.kode_klasifikasi??"")}</div></td>
            <td style={{padding:"8px 10px",whiteSpace:"nowrap"}}><span>{isArchived?"Arsip":template.aktif===true?"Aktif":"Nonaktif"}</span><div style={{fontSize:11,color:"#64748b",marginTop:2}}>V{String(version?.nomor_versi??"—")} · {versionList.length} versi · {versionList.filter(v=>v.diterbitkan===true).length} terbit</div></td>
            <td style={{padding:"8px 10px",whiteSpace:"nowrap",color:"#475569"}}>{editorFor(version)}</td>
            <td style={{padding:"8px 10px"}}><div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
              <button type="button" className="bj-button" onClick={()=>setPreview(version??null)} disabled={!version}>Preview</button>
              <TemplateVersionHistory versions={versionList} name={String(template.nama_templat)} services={services.filter(service=>String(service.id)===String(template.jenis_layanan_id))} archived={isArchived}/>
              {hybrid?(isArchived?<span style={{fontSize:11,color:"#64748b"}}>Arsip</span>:<Link className="bj-button" href={`/perangkat/templat-surat/studio?master=${encodeURIComponent(String(template.id))}`}>{version?.diterbitkan?"Revisi":"Buka Studio"}</Link>):!isArchived&&<Link className="bj-button" href={`/perangkat/templat-surat/studio?convert=${encodeURIComponent(String(version?.id??""))}`}>Konversi</Link>}
              {canArchive&&!isArchived&&<TemplateArchiveButton id={String(template.id)} name={String(template.nama_templat)} code={String(template.kode_templat)}/>}
            </div></td>
          </tr>;
        })}{!visible.length&&<tr><td colSpan={5} style={{padding:24,textAlign:"center",color:"#64748b"}}>Tidak ada master template yang cocok dengan pencarian dan filter.</td></tr>}</tbody>
      </table>
    </div>
    <p style={{fontSize:11,color:"#64748b",marginTop:8}}>Impor/ekspor JSON hanya memindahkan konfigurasi Hybrid V2 sebagai draf nonaktif. Template Legacy harus dikonversi lebih dahulu. Template yang diarsipkan tidak dapat dipakai untuk surat baru; versi dan arsip tetap tersimpan.</p>
    {preview&&<div role="dialog" aria-modal="true" aria-label="Preview Master Template" onClick={event=>{if(event.target===event.currentTarget)setPreview(null)}} style={{position:"fixed",inset:0,zIndex:10000,background:"#0f172a99",display:"grid",placeItems:"center",padding:16}}><section style={{width:"min(920px,100%)",height:"min(92vh,900px)",background:"white",borderRadius:10,display:"flex",flexDirection:"column",padding:14}}><header style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><div><strong>Preview isi surat</strong><small style={{display:"block",color:"#64748b"}}>HTML template tersimpan · placeholder belum diisi</small></div><button className="bj-button" type="button" onClick={()=>setPreview(null)}>Tutup</button></header><iframe title="Preview isi Master Template" sandbox="" referrerPolicy="no-referrer" srcDoc={`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; form-action 'none'; base-uri 'none'">${String(preview.isi_templat??"")}`} style={{marginTop:10,flex:1,width:"100%",border:"1px solid #dce5eb",background:"white"}}/></section></div>}
  </>;
}
