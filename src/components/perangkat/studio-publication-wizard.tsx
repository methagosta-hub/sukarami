"use client";
import {useEffect,useState} from "react";
import type {StudioDocument} from "@/lib/perangkat/document-studio";
import {publishHybridMaster} from "@/app/perangkat/(app)/templat-surat/studio/actions";
export function StudioPublicationWizard({document,onClose}:{document:StudioDocument;onClose:()=>void}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [published,setPublished]=useState<number|null>(null);
 useEffect(()=>{
  if(published===null)return;
  const timer=window.setTimeout(onClose,1800);
  return()=>window.clearTimeout(timer);
 },[published,onClose]);
 async function publish(){
  if(busy||published!==null)return;
  setBusy(true);setError("");
  try{const result=await publishHybridMaster(document);if(result.ok)setPublished(result.version);else setError(result.message);}
  catch{setError("Publikasi gagal. Periksa riwayat versi sebelum mencoba kembali.");}
  finally{setBusy(false);}
 }
 return <dialog open aria-labelledby="studio-publish-title" style={{position:"fixed",inset:0,margin:"auto",width:"min(560px, calc(100vw - 32px))",maxHeight:"90dvh",overflow:"auto",zIndex:1000,padding:24,border:"1px solid #94a3b8",borderRadius:12,boxShadow:"0 0 0 100vmax #0006"}}>
 <h2 id="studio-publish-title">Publikasi Master Template</h2>
 <p>{document.name} — {document.code}</p><p>Klasifikasi: {document.classification}</p>
 <p>Versi baru berlaku hari ini (WIB). Versi sebelumnya tetap tersimpan. Pengaturan pelayanan dilakukan melalui Manajemen Pelayanan.</p>
 {error&&<p role="alert">{error}</p>}
 {published!==null&&<p role="status">Versi {published} berhasil diterbitkan.</p>}
 <div style={{display:"flex",gap:8,marginTop:20}}><button type="button" disabled={busy} onClick={onClose}>Tutup</button><button type="button" disabled={busy||published!==null} onClick={publish}>{busy?"Menerbitkan…":"Terbitkan Master"}</button></div>
 </dialog>;
}
