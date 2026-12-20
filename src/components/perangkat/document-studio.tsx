"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  createStudioDocument, createStudioBlock, studioHeaderLines, studioOfficeAddress, moveStudioBlock, studioPageLayout, type StudioPageLayout,
  STUDIO_RESIDENT_CATALOG, STUDIO_SYSTEM_CATALOG, studioCustomKey,
  renderStudioHtml, validateStudioDocument, validateStudioPartyValues, synchronizeStudioPartyFields, type StudioDocument, type StudioBlock,
  importLegacyConfig, type StudioBlockType, type StudioField, type StudioRow,
} from "@/lib/perangkat/document-studio";
import { STUDIO_PRESETS } from "@/lib/perangkat/document-studio-presets";
import { buildStudioDraftEnvelope } from "@/lib/perangkat/document-studio-adapter";
import { ClassificationPicker, type ClassificationNode, type ClassificationFavorite } from "@/components/perangkat/classification-picker";
import styles from "./document-studio.module.css";
import { StudioPublicationWizard } from "./studio-publication-wizard";
import { saveHybridDraft, loadHybridDraft } from "@/app/perangkat/(app)/templat-surat/studio/actions";

const blockNames: Record<StudioBlockType, string> = {
  header:"Kop surat", title:"Judul", metadata:"Metadata surat", recipient:"Tujuan surat", paragraph:"Paragraf",
  identity:"Identitas pihak", table:"Tabel data", list:"Daftar", signature:"Tanda tangan", spacer:"Baris kosong",
  copies:"Tembusan", separator:"Pemisah", footer:"Footer",
};
const inputNames: Record<StudioField["type"], string> = {
  text:"Teks", textarea:"Teks panjang", number:"Angka", date:"Tanggal", time:"Waktu", address:"Alamat",
  scroll_select:"Pilihan", checkbox_group:"Beberapa pilihan", radio_check:"Pilihan tunggal",
};
const token = (key: string) => "{{" + key + "}}";
const emptyField = (): StudioField => ({
  id:crypto.randomUUID(), key:"", label:"", category:"Data tambahan", type:"text",
  required:true, enabled:true, order:100, options:[], source:"custom",
});

type ModalKind = "add" | "field" | "settings" | "preview" | "validate" | "signers" | "new" | "classification";

function Modal({title, close, children, wide=false}: {title:string; close:()=>void; children:ReactNode; wide?:boolean}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className={styles.modal+(wide?" "+styles.wideModal:"")} onCancel={event => {event.preventDefault();close();}}>
    <div className={styles.header}><h2>{title}</h2><button type="button" onClick={close} aria-label="Tutup dialog">×</button></div>
    {children}
  </dialog>;
}

type ClassificationContext = {
  desaId: string;
  penggunaId: string;
  classifications: ClassificationNode[];
  initialFavorites: ClassificationFavorite[];
  loadFailed?: boolean;
  favoritesLoadFailed?: boolean;
};

export function DocumentStudio({storageKey="budes-document-studio-v2", classificationContext,conversion,initialMaster,officeAddress=""}:{initialMaster?:{document:StudioDocument;version:number;published:boolean};storageKey?:string; classificationContext?:ClassificationContext;conversion?:{config:unknown;name:string;code:string;classification:string;version:string};officeAddress?:string}) {
  const [conversionPending,setConversionPending]=useState(Boolean(conversion));
  const [doc,setDoc] = useState<StudioDocument>(()=>initialMaster?.document??createStudioDocument());
  const [mode,setMode] = useState<"document"|"form">("document");
  const [selected,setSelected] = useState("");
  const [library,setLibrary]=useState<{id:string;updated:string;document:StudioDocument}[]>([]);
  const [libraryQuery,setLibraryQuery]=useState("");
  const [creation,setCreation]=useState<StudioDocument|null>(null);
  const [creationSample,setCreationSample]=useState<Record<string,unknown>>({});
  const [fieldSearch,setFieldSearch]=useState("");
  const [fieldCategory,setFieldCategory]=useState("Semua");
  const [fieldPicks,setFieldPicks]=useState<string[]>([]);
  const [fieldTab,setFieldTab]=useState<"catalog"|"custom">("catalog");
  const [fieldId,setFieldId] = useState("");
  const [modal,setModal] = useState<ModalKind|null>(null);
  const [fieldDraft,setFieldDraft] = useState<StudioField|null>(null);
  const [insertTarget,setInsertTarget] = useState("");
  const [beforeId,setBeforeId] = useState("");
  const [notice,setNotice] = useState("");
  const [step,setStep]=useState(0);
  const [mobile,setMobile]=useState(false);
  const [formMessage,setFormMessage]=useState("");
  const [simMode,setSimMode] = useState<"NIK_DESA"|"NON_NIK">("NIK_DESA");
  const [answers,setAnswers] = useState<Record<string,unknown>>({});
  const [dirty,setDirty] = useState(false);
  const [focusMode,setFocusMode] = useState(false);
  const studioRef = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!focusMode)return;
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!studioRef.current?.querySelector("dialog[open]"))setFocusMode(false);};
    window.addEventListener("keydown",escape);
    return ()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",escape);};
  },[focusMode]);
  const [zoom,setZoom]=useState(75);
  const page=studioPageLayout(doc.pageLayout);
  const [dragId,setDragId]=useState("");
  const [dropTarget,setDropTarget]=useState<{id:string;after:boolean}|null>(null);
  const [outlineWidth,setOutlineWidth]=useState(260);
  const [propertiesWidth,setPropertiesWidth]=useState(320);
  const canvasNodes=useRef(new Map<string,HTMLDivElement>());
  const [showOutline,setShowOutline] = useState(true);
  const [showProperties,setShowProperties] = useState(true);
  const [past,setPast] = useState<StudioDocument[]>([]);
  const [future,setFuture] = useState<StudioDocument[]>([]);
  const [loaded,setLoaded] = useState(false);
  const block = doc.blocks.find(b=>b.id===selected);
  const field = doc.fields.find(f=>f.id===fieldId);
  const issues = validateStudioDocument(doc);
  const errors = issues.filter(i=>i.severity==="error");
  const sortedFields = [...doc.fields].sort((a,b)=>a.order-b.order);
  const previewValues={
    ...answers,
    alamat_kantor_desa:officeAddress,
    // Keep system supplied fields visible in the editor preview before a draft
    // has a final number or the applicant has filled in the related values.
    nomor_surat:answers.nomor_surat||"[Nomor diisi saat finalisasi]",
    perihal:answers.perihal||"[Perihal belum diisi]",
    lampiran:answers.lampiran||"[Tidak ada lampiran]",
  };

  const groups=[...new Set(sortedFields.filter(f=>f.enabled).map(f=>f.category.trim()||"Data tambahan"))];
  const currentStep=Math.min(step,groups.length);
  const stepFields=sortedFields.filter(f=>f.enabled&&(f.category.trim()||"Data tambahan")===groups[currentStep]);
  const missing=(fields:StudioField[])=>fields.filter(f=>f.required&&(answers[f.key]==null||String(answers[f.key]).trim()===""));
  function moveField(id:string,delta:number){const list=[...sortedFields];const i=list.findIndex(f=>f.id===id);if(i<0||i+delta<0||i+delta>=list.length)return;[list[i],list[i+delta]]=[list[i+delta],list[i]];change({...doc,fields:list.map((f,index)=>({...f,order:index+1}))});}
  useEffect(()=>{
    let cancelled=false;
    async function restore(){
    try {
      const storedLibrary=localStorage.getItem(storageKey+":library");
      if(storedLibrary){const entries=JSON.parse(storedLibrary);if(Array.isArray(entries))setLibrary(entries.filter(e=>e?.document?.schemaVersion===2&&typeof e.id==="string"));}
      const saved=localStorage.getItem(storageKey);
      if(initialMaster&&!saved){setDoc(synchronizeStudioPartyFields(initialMaster.document));setNotice("Versi database "+initialMaster.version+(initialMaster.published?" — revisi akan membuat versi baru.":" — draf terbaru."));setLoaded(true);return;}
      if(saved) {
        const parsed=synchronizeStudioPartyFields(JSON.parse(saved) as StudioDocument);
        if(parsed.schemaVersion===2 && Array.isArray(parsed.blocks) && Array.isArray(parsed.fields) && Array.isArray(parsed.signers)) {
          // Validate the stored object structurally before it is used by the editor.
          validateStudioDocument(parsed);
          renderStudioHtml(parsed);
          setDoc(parsed);
          const code=localStorage.getItem(storageKey+":database-code");
          if(code&&code===parsed.code&&!conversion){
            const result=await loadHybridDraft(code);
            if(cancelled)return;
            if(result.ok){const persisted=result.document as StudioDocument;setDoc(persisted);localStorage.setItem(storageKey,JSON.stringify(persisted));setNotice("Versi database "+result.version+" dimuat.");}
            else setNotice("Database tidak dapat dimuat; salinan lokal ditampilkan. "+result.message);
          }
        }
      }
    } catch {setNotice("Draf lokal tidak dapat dibaca. Editor menggunakan template kosong.");}
    if(!cancelled)setLoaded(true);
    }
    void restore();
    return ()=>{cancelled=true;};
  },[storageKey,conversion,initialMaster]);

  useEffect(()=>{
    if(!dirty)return;
    const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",guard);
    return()=>window.removeEventListener("beforeunload",guard);
  },[dirty]);

  useEffect(()=>{
    if(!loaded||!dirty)return;
    try{
      localStorage.setItem(storageKey,JSON.stringify(doc));
      // The browser copy now contains edits newer than the last database save.
      // Do not let restore() replace it with the older Supabase version.
      localStorage.removeItem(storageKey+":database-code");
    }catch{/* Keep the editor responsive; the manual save action reports storage errors. */}
  },[doc,dirty,loaded,storageKey]);

  function change(next:StudioDocument) {
    next=synchronizeStudioPartyFields(next);
    setPast(history=>[...history.slice(-39),doc]);setFuture([]);setDoc(next);setDirty(true);setNotice("");
  }
  function undo() {
    const previous=past.at(-1);if(!previous)return;
    setFuture(history=>[doc,...history]);setPast(history=>history.slice(0,-1));setDoc(previous);setDirty(true);
  }
  function redo() {
    const next=future[0];if(!next)return;
    setPast(history=>[...history,doc]);setFuture(history=>history.slice(1));setDoc(next);setDirty(true);
  }
  function updateBlock(id:string,patch:Partial<StudioBlock>) {
    change({...doc,blocks:doc.blocks.map(item=>item.id===id?{...item,...patch}:item)});
  }
  function updateField(id:string,patch:Partial<StudioField>) {
    change({...doc,fields:doc.fields.map(item=>item.id===id?{...item,...patch}:item)});
  }
  function storeLibrary(entries:typeof library){
    try{localStorage.setItem(storageKey+":library",JSON.stringify(entries));setLibrary(entries);return true;}catch{setNotice("Penyimpanan library gagal.");return false;}
  }
  function archiveDraft(){
    if(!doc.name.trim()||!doc.code.trim()){setNotice("Isi nama dan kode template terlebih dahulu.");return;}
    const existing=library.find(e=>e.document.code===doc.code);
    if(existing&&!window.confirm("Perbarui draf library dengan kode yang sama?"))return;
    if(storeLibrary([{id:existing?.id||crypto.randomUUID(),updated:new Date().toISOString(),document:doc},...library.filter(e=>e.id!==existing?.id)]))setNotice("Salinan draf tersimpan di library lokal.");
  }
  function beginCreation(next:StudioDocument,sample:Record<string,unknown>={}){
    setCreation(next);setCreationSample(sample);setNotice("");
  }
  const [dbBusy,setDbBusy]=useState(false);
  const [publicationOpen,setPublicationOpen]=useState(false);
  async function saveDatabase(){
    if(dbBusy)return;
    setDbBusy(true);
    try{
      const result=await saveHybridDraft(doc);
      if(!result.ok){setNotice(result.message);return;}
      const verified=await loadHybridDraft(doc.code);
      if(!verified.ok||verified.version!==result.version){setNotice("Draf tersimpan, tetapi verifikasi versi database gagal.");return;}
      const persisted=verified.document as StudioDocument;
      if(JSON.stringify(persisted.fields.map(f=>[f.id,f.key,f.enabled,f.required,f.type,f.label,f.category,f.order,f.options,f.help??null,f.autoFrom??null,f.source]))!==JSON.stringify(doc.fields.map(f=>[f.id,f.key,f.enabled,f.required,f.type,f.label,f.category,f.order,f.options,f.help??null,f.autoFrom??null,f.source]))){setNotice("Draf tersimpan, tetapi field hasil pembacaan berbeda. Periksa kembali database.");return;}
      localStorage.setItem(storageKey,JSON.stringify(persisted));
      localStorage.setItem(storageKey+":database-code",persisted.code);
      setDoc(persisted);
      setDirty(false);
      setNotice("Draf database versi "+result.version+" tersimpan dan field terverifikasi.");
    }catch{setNotice("Penyimpanan database gagal.");}finally{setDbBusy(false);}
  }
  async function openDatabase(){
    if(dbBusy)return;
    const code=window.prompt("Kode Master Template Hybrid",doc.code);
    if(!code?.trim())return;
    setDbBusy(true);
    try{
      const result=await loadHybridDraft(code);
      if(!result.ok){setNotice(result.message);return;}
      if(dirty&&!window.confirm("Ganti draf yang belum disimpan?"))return;
      const persisted=result.document as StudioDocument;
      localStorage.setItem(storageKey,JSON.stringify(persisted));
      localStorage.setItem(storageKey+":database-code",persisted.code);
      setDoc(persisted);setPast([]);setFuture([]);setSelected("");setFieldId("");setAnswers({});setModal(null);setDirty(false);
      setNotice("Versi database "+result.version+" dibuka.");
    }catch{setNotice("Pembacaan database gagal.");}finally{setDbBusy(false);}
  }
  function save() {
    try {
      const persisted=synchronizeStudioPartyFields(doc);
      localStorage.setItem(storageKey,JSON.stringify(persisted));setDoc(persisted);localStorage.removeItem(storageKey+":database-code");setDirty(false);
      setNotice("Draf tersimpan di perangkat ini. Data layanan aktif belum berubah.");
    } catch {setNotice("Penyimpanan draf gagal. Gunakan Unduh konfigurasi untuk menyimpan salinan.");}
  }
  function download(filename:string,content:string,type:string) {
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function exportConfig() {
    const safeName=(doc.code||"template").replace(/[^a-zA-Z0-9_-]/g,"_");
    download(safeName+".json",JSON.stringify(buildStudioDraftEnvelope(doc),null,2),"application/json");
    setNotice("Konfigurasi diunduh. Belum dipublikasikan ke layanan.");
  }
  function replaceDraft(next:StudioDocument, sample:Record<string,unknown>={}) {
    if(dirty&&!window.confirm("Ganti draf yang belum disimpan?"))return;
    change(next);setSelected("");setFieldId("");setAnswers(sample);setModal(null);
  }
  async function importFile(file:File) {
    if(file.size>1_000_000){setNotice("Berkas konfigurasi terlalu besar.");return;}
    try{
      const raw=JSON.parse(await file.text());
      const candidate=raw.document??raw;
      const next:StudioDocument=candidate.schemaVersion===2?candidate:importLegacyConfig(candidate);
      validateStudioDocument(next);renderStudioHtml(next);
      replaceDraft(next);
    }catch{setNotice("Berkas konfigurasi tidak valid.");}
  }
  function addBlock(type:StudioBlockType) {
    const next=createStudioBlock(type);
    let parties=doc.parties;
    if(type==="identity"){
      let party=parties?.[0];
      if(!party){
        party={id:"party_"+crypto.randomUUID().replaceAll("-",""),label:"Pemohon",source:"pemohon",required:true,mustDifferFrom:[],fields:["nama_lengkap","nik","alamat"]};
        parties=[party];
      }
      next.partyId=party.id;
      next.rows=party.fields.map(key=>({id:crypto.randomUUID(),key:party.source==="pemohon"?key:"party_"+party.id+"_"+key,label:key.replaceAll("_"," "),format:"plain",empty:"dash"}));
    }
    const blocks=[...doc.blocks];
    const index=beforeId?blocks.findIndex(item=>item.id===beforeId):-1;
    blocks.splice(index<0?blocks.length:index,0,next);
    change({...doc,blocks,parties});setSelected(next.id);setModal(null);
  }
  function addParty(){
    const party={id:"party_"+crypto.randomUUID().replaceAll("-",""),label:"Pihak "+((doc.parties?.length??0)+1),source:"isian_khusus" as const,required:true,mustDifferFrom:[],fields:["nama_lengkap","nik","alamat"]};
    const generated=party.fields.map((key,index)=>({id:crypto.randomUUID(),key:"party_"+party.id+"_"+key,label:party.label+" - "+key.replaceAll("_"," "),category:party.label,type:key.startsWith("tanggal_")?"date" as const:key.startsWith("waktu_")?"time" as const:"text" as const,required:true,enabled:true,order:700+(doc.parties?.length??0)*10+index,options:[],source:"custom" as const}));
    change({...doc,parties:[...(doc.parties??[]),party],fields:[...doc.fields,...generated]});
  }
  function updateParty(id:string,patch:Partial<NonNullable<StudioDocument["parties"]>[number]>) {
    const previous=(doc.parties??[]).find(party=>party.id===id);
    if(!previous)return;
    const current={...previous,...patch,id};
    const parties=(doc.parties??[]).map(party=>party.id===id?current:party);
    const fields=doc.fields.map(field=>{
      if(current.source==="pemohon" || !current.fields.some(key=>field.key==="party_"+id+"_"+key))return field;
      return {
        ...field,
        ...(patch.label!==undefined&&field.category===previous.label?{category:current.label}:{}),
        ...(patch.label!==undefined&&field.label.startsWith(previous.label+" - ")?{label:current.label+field.label.slice(previous.label.length)}:{}),
        ...(patch.required!==undefined?{required:patch.required}:{}),
      };
    });
    const blocks=previous.source===current.source ? doc.blocks : doc.blocks.map(block=>{
      if(block.partyId!==id)return block;
      return {...block,rows:current.fields.map(key=>({
        id:crypto.randomUUID(),key:current.source==="pemohon"?key:"party_"+id+"_"+key,
        label:key.replaceAll("_"," "),format:"plain" as const,empty:"dash" as const,
      }))};
    });
    change({...doc,parties,fields,blocks});
  }
  function bindPartyField(blockId:string,partyId:string,key:string,checked:boolean){
    const party=(doc.parties??[]).find(p=>p.id===partyId);if(!party)return;
    const rawKey=party.source==="pemohon"?key:"party_"+party.id+"_"+key;
    const rows=doc.blocks.find(b=>b.id===blockId)?.rows??[];
    const nextRows=checked?[...rows,{id:crypto.randomUUID(),key:rawKey,label:key.replaceAll("_"," "),format:key.startsWith("tanggal_")?"date" as const:key.startsWith("waktu_")?"time" as const:"plain" as const,empty:"dash" as const}]:rows.filter(r=>r.key!==rawKey);
    const parties=(doc.parties??[]).map(p=>p.id===partyId?{...p,fields:checked?[...new Set([...p.fields,key])]:p.fields.filter(x=>x!==key)}:p);
    let fields=doc.fields;
    if((party.source==="isian_khusus"||party.source==="penduduk_dipilih")&&checked&&!fields.some(f=>f.key===rawKey))fields=[...fields,{id:crypto.randomUUID(),key:rawKey,label:party.label+" - "+key.replaceAll("_"," "),category:party.label,type:key.startsWith("tanggal_")?"date":key.startsWith("waktu_")?"time":"text",required:party.required,enabled:true,order:700+fields.length,options:[],source:"custom"}];
    change({...doc,parties,fields,blocks:doc.blocks.map(b=>b.id===blockId?{...b,partyId,rows:nextRows}:b)});
  }
  function setRecipient(blockId:string,patch:Partial<NonNullable<StudioBlock["recipient"]>>){
    const current=doc.blocks.find(item=>item.id===blockId)?.recipient;
    updateBlock(blockId,{recipient:{prefix:"Yth.",name:"",agency:"",address:"",...current,...patch}});
  }  function updatePage(patch:Partial<StudioPageLayout>){
    change({...doc,pageLayout:{paper:page.paper,orientation:page.orientation,margin:page.margin,...patch}});
  }
  function selectOutline(id:string) {
    setSelected(id);setShowProperties(true);
    canvasNodes.current.get(id)?.scrollIntoView({block:"nearest",behavior:"smooth"});
  }
  function reorder(source:string,target:string,after:boolean) {
    if(!source||source===target)return;
    const item=doc.blocks.find(b=>b.id===source);
    if(!item)return;
    const blocks=doc.blocks.filter(b=>b.id!==source);
    const index=blocks.findIndex(b=>b.id===target);
    if(index<0)return;
    blocks.splice(index+(after?1:0),0,item);
    if(blocks.every((b,i)=>b.id===doc.blocks[i]?.id))return;
    change({...doc,blocks});setSelected(source);
  }
  function duplicate(item:StudioBlock) {
    const copy={...item,id:crypto.randomUUID(),rows:item.rows.map(row=>({...row,id:crypto.randomUUID()}))};
    const blocks=[...doc.blocks];blocks.splice(blocks.findIndex(b=>b.id===item.id)+1,0,copy);
    change({...doc,blocks});setSelected(copy.id);setShowProperties(true);
  }
  function openAdd(id=""){setBeforeId(id);setModal("add");}
  function startField(id="") {
    setInsertTarget(id);setFieldDraft(emptyField());setFieldSearch("");setFieldCategory("Semua");setFieldPicks([]);setFieldTab("catalog");setNotice("");setModal("field");
  }
  function insertField(key:string, newField?:StudioField) {
    const target=doc.blocks.find(item=>item.id===insertTarget);
    const fields=newField?[...doc.fields,newField]:doc.fields;
    let blocks=doc.blocks;
    if(target) {
      const isRows=target.type==="table"||target.type==="identity";
      const newRow:StudioRow={id:crypto.randomUUID(),label:fields.find(f=>f.key===key)?.label||key,key,format:"plain",empty:"dash"};
      blocks=blocks.map(item=>item.id===target.id?{
        ...item,...(isRows?{rows:[...item.rows,newRow]}:{text:item.text+(item.text?" ":"")+token(key)})
      }:item);
    }
    change({...doc,fields,blocks});
    if(newField)setFieldId(newField.id);
    setModal(null);
  }
  const catalog=[
    ...STUDIO_RESIDENT_CATALOG.map(f=>({...f,kind:"resident" as const})),
    ...STUDIO_SYSTEM_CATALOG.map(f=>({...f,category:"Administrasi surat",type:"text" as const,kind:"system" as const})),
    ...doc.fields.filter(f=>!STUDIO_RESIDENT_CATALOG.some(c=>c.key===f.key)&&!STUDIO_SYSTEM_CATALOG.some(c=>c.key===f.key)).map(f=>({...f,category:"Field draf",kind:"existing" as const}))
  ];
  function insertCatalog(){
    const target=doc.blocks.find(b=>b.id===insertTarget);
    const chosen=fieldPicks.map(key=>catalog.find(f=>f.key===key)).filter((f):f is typeof catalog[number]=>!!f);
    const fields=[...doc.fields];
    for(const f of chosen){
      if(f.kind==="resident"&&!fields.some(x=>x.key===f.key))fields.push({...emptyField(),key:f.key,label:f.label,category:f.category,type:f.type,source:"resident",order:fields.length+1});
    }
    const blocks=doc.blocks.map(b=>{
      if(b.id!==target?.id)return b;
      if(b.type==="identity"||b.type==="table")return {...b,rows:[...b.rows,...chosen.filter(f=>!b.rows.some(r=>r.key===f.key)).map(f=>({id:crypto.randomUUID(),key:f.key,label:f.label,format:f.type==="date"?"date" as const:"plain" as const,empty:"dash" as const}))]};
      return {...b,text:[b.text,...chosen.map(f=>token(f.key))].filter(Boolean).join(" ")};
    });
    change({...doc,fields,blocks});setModal(null);
  }
  function makeField() {
    if(!fieldDraft)return;
    const key=studioCustomKey(fieldDraft.label,doc.fields.map(f=>f.key));
    if(!fieldDraft.label.trim()||!/^[a-z][a-z0-9_]*$/.test(key)||doc.fields.some(f=>f.key===key)){
      setNotice("Masukkan nama dan key unik (huruf kecil, angka, garis bawah).");return;
    }
    insertField(key,{...fieldDraft,key,source:"custom",label:fieldDraft.label.trim()});
  }

  function sampleValue(key:string) {
    if(key==="alamat_kantor_desa")return officeAddress;
    const value=answers[key];
    if(value !== undefined && value !== "") {
      if(Array.isArray(value))return value.join(", ");
      const raw=String(value);const field=doc.fields.find(item=>item.key===key);
      if(field?.type==="date"&&/^(\d{4})-(\d{2})-(\d{2})$/.test(raw)){const [,year,month,day]=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)!;const date=new Date(Date.UTC(Number(year),Number(month)-1,Number(day)));return date.getUTCFullYear()===Number(year)&&date.getUTCMonth()===Number(month)-1&&date.getUTCDate()===Number(day)?day+"/"+month+"/"+year:"—";}
      if(field?.type==="time"&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw))return "—";
      return raw;
    }
    return token(key);
  }
  function inputError(fields:StudioField[]) {
    for(const f of fields){const raw=answers[f.key];if(raw==null||raw==="")continue;const value=String(raw);
      if(f.type==="date"){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);if(!m)return f.label+" harus memakai format YYYY-MM-DD.";const [,y,mo,d]=m.map(Number);const date=new Date(Date.UTC(y,mo-1,d));if(date.getUTCFullYear()!==y||date.getUTCMonth()!==mo-1||date.getUTCDate()!==d)return f.label+" bukan tanggal kalender yang valid.";}
      if(f.type==="time"&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return f.label+" harus memakai format HH:mm (00:00–23:59).";
    }return "";
  }
  function interpolate(text:string){return text.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi,(_,key:string)=>sampleValue(key));}
  function canvasBlock(item:StudioBlock) {
    if(!item.enabled)return <small className={styles.muted}>Disembunyikan: {item.label||blockNames[item.type]}</small>;
    const text=interpolate(item.text);
    if(item.type==="header"){return <header className={styles.letterHead}><img src="/logo/logo_warna.svg" alt="Logo desa"/><div className={styles.headerText}>{studioHeaderLines(item.text).map((line,index)=><span key={index} className={/^DESA\s/i.test(line.trim())?styles.villageName:styles.headerLine}>{interpolate(line)}</span>)}{studioOfficeAddress(item,officeAddress)&&<small>{studioOfficeAddress(item,officeAddress)}</small>}</div></header>;}
    if(item.type==="footer")return <footer className={styles.letterFoot}>{text}</footer>;
    if(item.type==="title")return <h2>{text||item.label}</h2>;
    if(item.type==="metadata"){
      const rows=item.metadataRows??[
        {id:"nomor",label:"Nomor",key:"nomor_surat",enabled:true},
        {id:"perihal",label:"Perihal",key:"perihal",enabled:true},
        {id:"lampiran",label:"Lampiran",key:"lampiran",enabled:true},
      ];
      // This is an editor preview: show configured rows even while values are
      // empty, and explain system values that are supplied later in the flow.
      // The actual renderer still omits an empty attachment row when configured.
      const visibleRows=rows.filter(row=>row.enabled);
      return <div className={styles.metadataPreview} style={{textAlign:item.alignment,marginLeft:item.alignment==="right"||item.alignment==="center"?"auto":undefined,marginRight:item.alignment==="center"?"auto":undefined}}>
        <div>{visibleRows.map(row=>{
          const current=String(answers[row.key]??"").trim();
          const value=current?sampleValue(row.key):row.key==="nomor_surat"?"Diisi saat finalisasi":row.key==="perihal"?"Belum diisi":row.key==="lampiran"?item.hideEmptyAttachment?"Tidak ada · disembunyikan jika kosong":"Tidak ada":"—";
          return <div className={styles.metadataPreviewRow} key={row.id}><span>{row.label}</span><b>:</b><span>{value}</span></div>;
        })}</div>
      </div>;
    }
    if(item.type==="recipient"){
      const recipient=item.recipient??{prefix:"Yth.",name:"",agency:"",address:""};
      const name=recipient.nameKey?sampleValue(recipient.nameKey):recipient.name;
      const agency=recipient.agencyKey?sampleValue(recipient.agencyKey):recipient.agency;
      const address=recipient.addressKey?sampleValue(recipient.addressKey):recipient.address;
      return <div className={styles.recipient} style={{textAlign:item.alignment}}>
        {recipient.prefix&&<p>{recipient.prefix}</p>}
        {(name||recipient.nameKey)&&<strong>{name||"Nama/jabatan penerima"}</strong>}
        {(agency||recipient.agencyKey)&&<p>{agency||"Instansi tujuan"}</p>}
        {(address||recipient.addressKey)&&<p>{address||"Alamat/tempat tujuan"}</p>}
        {!name&&!recipient.nameKey&&!agency&&!recipient.agencyKey&&!address&&!recipient.addressKey&&<small className={styles.muted}>Isi nama penerima atau instansi pada panel properti.</small>}
      </div>;
    }
    if(item.type==="separator")return <hr/>;
    if(item.type==="identity"||item.type==="table")return <>
      <h3>{item.label}</h3><table><tbody>{item.rows.map(row=><tr key={row.id}><td>{row.label}</td><td>{sampleValue(row.key)}</td></tr>)}</tbody></table>
      {!item.rows.length&&<small className={styles.muted}>Tambahkan field pada panel properti.</small>}
    </>;
    if(item.type==="signature"){const orderedSigners=[...doc.signers].sort((a,b)=>Number(a.nameKey==="nama_kepala_desa")-Number(b.nameKey==="nama_kepala_desa"));return <><p className={styles.signatureDate}>{text}</p><div className={styles.signatures+(doc.signers.length===1?" "+styles.singleSignature:"")}>{orderedSigners.map(s=><div key={s.id} className={styles.signature}><span>{s.label}<br/>{s.role}</span><b>{sampleValue(s.nameKey)}</b></div>)}{!doc.signers.length&&<small>Belum ada penandatangan.</small>}</div></>;}
    if(item.type==="spacer")return <div className={styles.spacerPreview} style={{height:Math.max(4,Math.min(60,Number(item.spaceMm)||8))*96/25.4}} aria-label={"Baris kosong "+(item.spaceMm??8)+" mm"}><small>Baris kosong · {item.spaceMm??8} mm</small></div>;
    return <p style={{textAlign:item.alignment}}>{text||item.label}</p>;
  }
  function simulationInput(f:StudioField) {
    const value=answers[f.key]??"";
    const set=(next:unknown)=>setAnswers(current=>({...current,[f.key]:next}));
    if(f.type==="textarea"||f.type==="address")return <textarea value={String(value)} onChange={e=>set(e.target.value)} />;
    if(f.type==="scroll_select")return <select value={String(value)} onChange={e=>set(e.target.value)}><option value="">Pilih...</option>{f.options.map(o=><option key={o}>{o}</option>)}</select>;
    if(f.type==="checkbox_group")return <div>{f.options.map(o=><label className={styles.checkLabel} key={o}><input type="checkbox" checked={Array.isArray(value)&&value.includes(o)} onChange={e=>set(e.target.checked?[...(Array.isArray(value)?value:[]),o]:(Array.isArray(value)?value.filter(v=>v!==o):[]))}/>{o}</label>)}</div>;
    if(f.type==="radio_check")return <div>{f.options.map(o=><label className={styles.checkLabel} key={o}><input type="radio" name={f.id} checked={value===o} onChange={()=>set(o)}/>{o}</label>)}</div>;
    return <><input type={f.type==="date"?"date":f.type==="time"?"time":f.type==="number"?"number":"text"} value={String(value)} onChange={e=>set(e.target.value)}/>{f.type==="date"&&<small>Disimpan YYYY-MM-DD, ditampilkan DD/MM/YYYY.</small>}{f.type==="time"&&<small>Gunakan 24 jam, HH:mm (00:00–23:59).</small>}</>;
  }
  function fieldEditor(f:StudioField,update:(patch:Partial<StudioField>)=>void, editKey=false) {
    return <>
      <label>Label pertanyaan<input value={f.label} onChange={e=>update({label:e.target.value})}/></label>
      <details><summary>Informasi teknis token</summary><label>Key token<input value={editKey?studioCustomKey(f.label,doc.fields.map(x=>x.key)):f.key} readOnly/></label></details>
      <label>Kelompok<input value={f.category} onChange={e=>update({category:e.target.value})}/></label>
      <label>Tipe input<select value={f.type} onChange={e=>update({type:e.target.value as StudioField["type"]})}>{Object.entries(inputNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <p className={styles.muted}>Sumber: {f.source==="resident"?"Data penduduk (pemetaan draf)":"Isian warga"}</p>
      {f.source==="custom"&&<>
        <label>Petunjuk pengisian<input value={f.help??""} onChange={e=>update({help:e.target.value})}/></label>
        {f.type!=="address"&&f.type!=="checkbox_group"&&<label>Nilai awal<input type={["number","date","time"].includes(f.type)?f.type:"text"} value={String(f.defaultValue??"")} onChange={e=>update({defaultValue:e.target.value||undefined})}/></label>}
        {["text","textarea","number"].includes(f.type)&&<label>Placeholder<input value={String(f.validation?.placeholder??"")} onChange={e=>update({validation:{...f.validation,placeholder:e.target.value||undefined}})}/></label>}
        {f.type==="number"&&(["min","max","step"] as const).map(k=><label key={k}>{k==="min"?"Minimum":k==="max"?"Maksimum":"Kelipatan (step)"}<input type="number" step="any" value={String(f.validation?.[k]??"")} onChange={e=>update({validation:{...f.validation,[k]:e.target.value===""?undefined:e.target.valueAsNumber}})}/></label>)}
      </>}
      <label>Urutan formulir<input type="number" value={f.order} onChange={e=>update({order:Number(e.target.value)||0})}/></label>
      <label className={styles.checkLabel}><input type="checkbox" checked={f.required} onChange={e=>update({required:e.target.checked})}/>Wajib</label>
      <label className={styles.checkLabel}><input type="checkbox" checked={f.enabled} onChange={e=>update({enabled:e.target.checked})}/>Aktif di formulir</label>
      {["scroll_select","checkbox_group","radio_check"].includes(f.type)&&<label>Opsi (satu per baris)<textarea value={f.options.join("\n")} onChange={e=>update({options:e.target.value.split("\n")})}/></label>}
    </>;
  }

  if(!loaded)return <p>Memuat Document Studio…</p>;
  return <div ref={studioRef} className={styles.studio+(focusMode?" "+styles.focusMode:"")}>
    <header className={styles.toolbar}>
      <Link href="/perangkat/templat-surat" onClick={e=>{if(dirty&&!window.confirm("Perubahan belum disimpan. Keluar dari Studio?"))e.preventDefault();}}>← Template</Link>
      <div className={styles.brand}><b>BUDES Document Studio</b><small>{doc.name||"Template baru"} · {initialMaster?"Versi "+initialMaster.version+" · ":""}Draf lokal {dirty?"• belum disimpan":""}</small></div>
      <div className={styles.modes}><button type="button" className={mode==="document"?styles.active:""} aria-pressed={mode==="document"} onClick={()=>setMode("document")}>Dokumen</button><button type="button" className={mode==="form"?styles.active:""} aria-pressed={mode==="form"} onClick={()=>setMode("form")}>Formulir pelayanan</button></div>
      <div className={styles.actions}>
        <button type="button" onClick={()=>{setCreation(null);setLibraryQuery("");setNotice("");setModal("new");}}>Library / buat</button>
        <button type="button" onClick={()=>setModal("settings")} title="Pengaturan identitas template">⚙ Pengaturan</button>
        <button type="button" aria-pressed={focusMode} onClick={()=>setFocusMode(v=>!v)}>{focusMode?"Keluar layar penuh":"Layar penuh"}</button>
        <button type="button" onClick={undo} disabled={!past.length} title="Batalkan">↶</button><button type="button" onClick={redo} disabled={!future.length} title="Ulangi">↷</button>
        <button type="button" onClick={()=>setModal("preview")}>Preview</button>
        <button type="button" onClick={save}>Simpan lokal</button>
        <button type="button" disabled={dbBusy} onClick={saveDatabase}>Simpan ke Supabase</button>
        <button type="button" disabled={dbBusy} onClick={openDatabase}>Buka draf database</button>
        <button type="button" onClick={()=>setPublicationOpen(true)}>Terbitkan Template</button>
        {publicationOpen&&<StudioPublicationWizard document={doc} onClose={()=>setPublicationOpen(false)}/>}
        <button type="button" className={styles.primary} onClick={()=>setModal("validate")}>Validasi ({errors.length})</button>
      </div>
    </header>
    <div className={styles.workspace} style={{gridTemplateColumns:[showOutline?`min(${outlineWidth}px,24vw)`:"0px","minmax(0,1fr)",showProperties?`min(${propertiesWidth}px,30vw)`:"0px"].join(" ")}}>
      {showOutline?<aside className={styles.outline}>
        <div className={styles.header}><h2>{mode==="document"?"Struktur dokumen":"Daftar field"}</h2><button type="button" onClick={()=>setShowOutline(false)} title="Sembunyikan panel">‹</button></div>
        {mode==="document"?<>
          <button type="button" className={styles.primary} onClick={()=>openAdd()}>+ Tambah blok</button>
          <div className={styles.items}>{doc.blocks.map((item,i)=><div key={item.id} style={{borderTop:dropTarget?.id===item.id&&!dropTarget.after?"3px solid #147c70":undefined,borderBottom:dropTarget?.id===item.id&&dropTarget.after?"3px solid #147c70":undefined,opacity:dragId===item.id ? 0.5 : 1}} className={styles.item+" "+(selected===item.id?styles.active:"")} onDragOver={e=>{if(!dragId)return;e.preventDefault();const rect=e.currentTarget.getBoundingClientRect();setDropTarget({id:item.id,after:e.clientY>rect.top+rect.height/2});}} onDrop={e=>{if(!dragId)return;e.preventDefault();const rect=e.currentTarget.getBoundingClientRect();reorder(dragId,item.id,e.clientY>rect.top+rect.height/2);setDragId("");setDropTarget(null);}}>
            <span draggable title="Tarik untuk mengurutkan" style={{cursor:"grab",padding:"4px"}} onDragStart={e=>{e.dataTransfer.setData("text/plain",item.id);e.dataTransfer.effectAllowed="move";setDragId(item.id);}} onDragEnd={()=>{setDragId("");setDropTarget(null);}}>⠿</span>
            <button type="button" aria-pressed={selected===item.id} onClick={()=>selectOutline(item.id)}>{item.label||blockNames[item.type]}<small>{blockNames[item.type]}{item.rows.length?" · "+item.rows.length+" field":""}{issues.some(issue=>issue.blockId===item.id)?" · ⚠":""}{!item.enabled?" · tersembunyi":""}</small></button>
            <details style={{position:"relative"}}><summary aria-label={"Tindakan "+item.label} style={{cursor:"pointer",listStyle:"none",padding:"6px"}}>⋯</summary><div style={{position:"absolute",right:0,zIndex:10,background:"white",border:"1px solid #cbd5e1",borderRadius:6,padding:4,minWidth:160,display:"grid"}} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
              <button type="button" onClick={()=>selectOutline(item.id)}>Ubah nama / properti</button>
              <button type="button" onClick={()=>duplicate(item)}>Duplikasi</button>
              <button type="button" disabled={i===0} onClick={()=>change(moveStudioBlock(doc,item.id,-1))}>Pindah ke atas</button>
              <button type="button" disabled={i===doc.blocks.length-1} onClick={()=>change(moveStudioBlock(doc,item.id,1))}>Pindah ke bawah</button>
              <button type="button" onClick={()=>openAdd(item.id)}>Sisipkan sebelumnya</button>
              <button type="button" onClick={()=>openAdd(doc.blocks[i+1]?.id||"")}>Sisipkan sesudahnya</button>
              <button type="button" className={styles.danger} onClick={()=>{if(window.confirm("Hapus blok ini?")){change({...doc,blocks:doc.blocks.filter(b=>b.id!==item.id)});if(selected===item.id)setSelected("");}}}>Hapus blok</button>
            </div></details>
          </div>)}</div><label>Lebar panel <input aria-label="Lebar panel struktur" type="range" min={200} max={360} value={outlineWidth} onChange={e=>setOutlineWidth(Number(e.target.value))}/></label>
        </>:<>
          <button type="button" className={styles.primary} onClick={()=>startField()}>+ Field baru</button>
          <div className={styles.items}>{sortedFields.map(f=><div className={styles.item+" "+(fieldId===f.id?styles.active:"")} key={f.id}><button type="button" onClick={()=>setFieldId(f.id)}>{f.label||f.key}<small>{f.category} · {f.order}</small></button><button type="button" aria-label={"Naikkan "+f.label} onClick={()=>moveField(f.id,-1)}>↑</button><button type="button" aria-label={"Turunkan "+f.label} onClick={()=>moveField(f.id,1)}>↓</button></div>)}</div>
        </>}
      </aside>:<div/>}
      <main className={styles.canvas}>
        <div className={styles.header}><h2>{mode==="document"?"Kanvas dokumen":"Simulasi pengisian"}</h2><div className={styles.actions}>{!showOutline&&<button onClick={()=>setShowOutline(true)}>Struktur</button>}{!showProperties&&<button onClick={()=>setShowProperties(true)}>Properti</button>}</div></div>
        {mode==="document"?<>
          <div className={styles.pageTools}>
            <label>Ukuran<select value={page.paper} onChange={e=>updatePage({paper:e.target.value as StudioPageLayout["paper"]})}><option>A4</option><option>F4</option><option>Legal</option></select></label>
            <label>Orientasi<select value={page.orientation} onChange={e=>updatePage({orientation:e.target.value as StudioPageLayout["orientation"]})}><option value="portrait">Potret</option><option value="landscape">Lanskap</option></select></label>
            <label>Margin (mm)<input type="number" min={10} max={35} value={page.margin} onChange={e=>updatePage({margin:Math.max(10,Math.min(35,Number(e.target.value)))})}/></label>
            <label>Zoom<select value={zoom} onChange={e=>setZoom(Number(e.target.value))}>{Array.from(new Set([25,50,75,100,125,150,200,zoom])).sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n}%</option>)}</select></label>
            <button type="button" onClick={()=>{const width=studioRef.current?.querySelector("main")?.clientWidth||600;setZoom(Math.max(25,Math.min(200,Math.floor((width-48)/(page.width*96/25.4)*100))));}}>Sesuaikan lebar</button>
          </div>
          <div className={styles.sheetInfo}>{page.paper} · {page.width} × {page.height} mm · {zoom}% · Kanvas kontinu</div>
          <article className={styles.paper+" "+styles.pageSheet} style={{width:page.width+"mm",minHeight:page.height+"mm",padding:page.margin+"mm",zoom:zoom/100}}>{doc.blocks.map(item=><div key={item.id}>
          <button type="button" className={styles.insert} onClick={()=>openAdd(item.id)} aria-label={"Sisipkan blok sebelum "+item.label}>+</button>
          <div ref={node=>{if(node)canvasNodes.current.set(item.id,node);else canvasNodes.current.delete(item.id);}} role="button" tabIndex={0} onClick={()=>{setSelected(item.id);setShowProperties(true);}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelected(item.id);setShowProperties(true);}}} className={styles.block+" "+(selected===item.id?styles.selectedBlock:"")}>{canvasBlock(item)}</div>
        </div>)}<button type="button" onClick={()=>openAdd()}>+ Sisipkan blok</button></article></>:
        <section className={styles.formCard}><h2>{doc.name||"Simulasi layanan"}</h2><p className={styles.muted}>Simulasi lokal dengan data fiktif. Tidak mengirim permohonan.</p>
          <div style={{maxWidth:mobile?390:undefined,margin:"auto"}}><div className={styles.actions}><button type="button" aria-pressed={mobile} onClick={()=>setMobile(v=>!v)}>{mobile?"Desktop":"Simulasi HP"}</button><button className={simMode==="NIK_DESA"?styles.active:""} onClick={()=>setSimMode("NIK_DESA")}>NIK Desa</button><button className={simMode==="NON_NIK"?styles.active:""} onClick={()=>setSimMode("NON_NIK")}>Non-NIK</button></div>
          <div className={styles.actions}>{groups.map((g,i)=><button type="button" key={g} aria-pressed={currentStep===i} onClick={()=>{setStep(i);setFormMessage("");}}>{i+1}. {g}</button>)}</div>
          {groups.length>0&&<><p>Tahap {currentStep+1} dari {groups.length+1} · {groups[currentStep]||"Konfirmasi"}</p><progress max={groups.length+1} value={currentStep+1}/></>}
          {stepFields.map(f=><div key={f.id} className={styles.formRow}><div><small className={styles.muted}>{f.category}</small><label>{f.label} {f.required?"*":""}{f.source==="resident"&&simMode==="NIK_DESA"&&<small>Simulasi data penduduk</small>}</label>{simulationInput(f)}</div><button type="button" onClick={()=>{setFieldId(f.id);setShowProperties(true);}}>Atur</button></div>)}
          {!groups.length&&<p>Belum ada pertanyaan aktif.</p>}
          {groups.length>0&&currentStep===groups.length&&<><h3>Ringkasan jawaban</h3>{sortedFields.filter(f=>f.enabled).map(f=><p key={f.id}><b>{f.label}:</b> {f.type==="date"&&/^\d{4}-\d{2}-\d{2}$/.test(String(answers[f.key]??""))?String(answers[f.key]).slice(8,10)+"/"+String(answers[f.key]).slice(5,7)+"/"+String(answers[f.key]).slice(0,4):String(answers[f.key]??"—")}</p>)}<button type="button" onClick={()=>setModal("preview")}>Preview surat</button></>}
          {formMessage&&<p role="alert">{formMessage}</p>}
          {groups.length>0&&<div className={styles.actions}><button type="button" disabled={currentStep===0} onClick={()=>{setStep(currentStep-1);setFormMessage("");}}>Kembali</button><button type="button" className={styles.primary} onClick={()=>{const activeFields=currentStep===groups.length?sortedFields.filter(f=>f.enabled):stepFields;const absent=missing(activeFields);if(absent.length){setFormMessage("Lengkapi: "+absent.map(f=>f.label).join(", "));return;}const invalid=inputError(activeFields);if(invalid){setFormMessage(invalid);return;}if(currentStep===groups.length){const partyIssues=validateStudioPartyValues(doc,answers);if(partyIssues.length){setFormMessage(partyIssues.join(" "));return;}}setFormMessage(currentStep===groups.length?"Simulasi selesai. Tidak ada permohonan dikirim.":"");if(currentStep<groups.length)setStep(currentStep+1);}}>{currentStep===groups.length?"Selesaikan simulasi":"Lanjutkan"}</button></div>}</div>
        </section>}
      </main>
      {showProperties?<aside className={styles.properties}>
        <label>Lebar panel <input aria-label="Lebar panel properti" type="range" min={240} max={440} value={propertiesWidth} onChange={e=>setPropertiesWidth(Number(e.target.value))}/></label><div className={styles.header}><h2>{mode==="document"?(block?"Properti blok":"Pengaturan dokumen"):"Properti field"}</h2><button type="button" onClick={()=>setShowProperties(false)} title="Sembunyikan panel">›</button></div>
        {mode==="document"?(block?<>
          <div className={styles.notice}><strong>{blockNames[block.type]}</strong><p>{block.label||"Tanpa nama"} · {block.enabled?"Aktif":"Tersembunyi"}</p><button type="button" onClick={()=>{setSelected("");setFieldId("");}}>Pengaturan dokumen</button></div>
          <details open className={styles.section}><summary>Identitas dan tampilan</summary><label>Nama blok<input value={block.label} onChange={e=>updateBlock(block.id,{label:e.target.value})}/></label>
          <label className={styles.checkLabel}><input type="checkbox" checked={block.enabled} onChange={e=>updateBlock(block.id,{enabled:e.target.checked})}/>Tampilkan blok</label>
          <label>Perataan<select value={block.alignment} onChange={e=>updateBlock(block.id,{alignment:e.target.value as StudioBlock["alignment"]})}>{["left","center","right","justify"].map(a=><option key={a}>{a}</option>)}</select></label>
          </details><details open className={styles.section}><summary>{block.type==="identity"||block.type==="table"?"Baris dan sumber data":block.type==="signature"?"Penandatangan":"Isi dokumen"}</summary>
          {block.type==="identity"||block.type==="table"?<>
            {block.type==="identity"&&<>
              <label>Pihak yang diwakili<select value={block.partyId??""} onChange={e=>{
                const party=(doc.parties??[]).find(p=>p.id===e.target.value);
                if(!party){updateBlock(block.id,{partyId:undefined,rows:[]});return;}
                updateBlock(block.id,{partyId:party.id,rows:party.fields.map(key=>({id:crypto.randomUUID(),key:party.source==="pemohon"?key:"party_"+party.id+"_"+key,label:key.replaceAll("_"," "),format:key.startsWith("tanggal_")?"date":key.startsWith("waktu_")?"time":"plain",empty:"dash"}))});
              }}><option value="">Pilih pihak</option>{(doc.parties??[]).map(p=><option key={p.id} value={p.id}>{p.label} · {p.source}</option>)}</select></label>
              <button type="button" onClick={()=>updateBlock(block.id,{type:"table",partyId:undefined})}>Ubah menjadi tabel data</button>
              <p className={styles.muted}>Gunakan Tabel data untuk pertanyaan peristiwa seperti tanggal, waktu, penyebab, atau tempat. Blok Identitas pihak hanya untuk data orang yang dipilih.</p>
              {!(doc.parties??[]).length&&<p className={styles.notice}>Tambahkan pihak pada Pengaturan dokumen terlebih dahulu.</p>}
              {block.partyId&&<div className={styles.section}><strong>Field identitas pihak</strong>{STUDIO_RESIDENT_CATALOG.map(item=>{
                const party=(doc.parties??[]).find(p=>p.id===block.partyId);const key=party?.source==="pemohon"?item.key:"party_"+(party?.id??"")+"_"+item.key;
                return <label key={item.key} className={styles.checkLabel}><input type="checkbox" checked={block.rows.some(row=>row.key===key)} onChange={e=>bindPartyField(block.id,block.partyId!,item.key,e.target.checked)}/>{item.label}</label>;
              })}</div>}
              {block.partyId&&doc.parties?.find(p=>p.id===block.partyId)?.source==="penduduk_dipilih"&&<p role="alert" className={styles.notice}>Pada editor transaksi surat, petugas memilih warga melalui NIK dan tombol Isi dari data penduduk. Server akan mencocokkan kembali NIK pada data aktif di desa ini.</p>}
            </>}
            {block.rows.map(row=><div key={row.id} className={styles.section}>
              <label>Label cetak<input value={row.label} onChange={e=>updateBlock(block.id,{rows:block.rows.map(r=>r.id===row.id?{...r,label:e.target.value}:r)})}/></label>
              <label>Sumber field<select value={row.key} onChange={e=>{const key=e.target.value;const source=doc.fields.find(f=>f.key===key);const format:StudioRow["format"]=source?.type==="date"||key==="tanggal_surat"||key.startsWith("tanggal_")?"date":source?.type==="time"||key.startsWith("waktu_")?"time":"plain";updateBlock(block.id,{rows:block.rows.map(r=>r.id===row.id?{...r,key,format}:r)});}}><option value="">Pilih field</option>{doc.fields.map(f=><option key={f.id} value={f.key}>{f.label}</option>)}{STUDIO_SYSTEM_CATALOG.map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
              <label>Format nilai<select value={row.format==="plain"&&(doc.fields.find(f=>f.key===row.key)?.type==="date"||row.key==="tanggal_surat"||row.key.startsWith("tanggal_"))?"date":row.format==="plain"&&(doc.fields.find(f=>f.key===row.key)?.type==="time"||row.key.startsWith("waktu_"))?"time":row.format} onChange={e=>updateBlock(block.id,{rows:block.rows.map(r=>r.id===row.id?{...r,format:e.target.value as StudioRow["format"]}:r)})}>{["plain","currency","number","date","time"].map(format=><option key={format}>{format}</option>)}</select></label>
              <label>Jika kosong<select value={row.empty} onChange={e=>updateBlock(block.id,{rows:block.rows.map(r=>r.id===row.id?{...r,empty:e.target.value as StudioRow["empty"]}:r)})}><option value="dash">Tanda -</option><option value="hide">Sembunyikan</option></select></label>
              <button className={styles.danger} type="button" onClick={()=>updateBlock(block.id,{rows:block.rows.filter(r=>r.id!==row.id)})}>Hapus baris</button>
            </div>)}
            {block.type==="table"?<button type="button" onClick={()=>startField(block.id)}>+ Sisipkan field/baris</button>:<p className={styles.muted}>Field identitas diatur melalui daftar Field identitas pihak di atas. Untuk keterangan peristiwa, ubah blok ini menjadi Tabel data.</p>}
          </>:block.type==="metadata"?<>
            <p className={styles.muted}>Baris metadata berbagi perataan ini, terpisah dari perataan judul.</p>
            {(block.metadataRows??[]).map((row,index)=><div key={row.id} className={styles.section}><label className={styles.checkLabel}><input type="checkbox" checked={row.enabled} onChange={e=>updateBlock(block.id,{metadataRows:block.metadataRows?.map(r=>r.id===row.id?{...r,enabled:e.target.checked}:r)})}/>{row.label}</label><label>Label<input value={row.label} onChange={e=>updateBlock(block.id,{metadataRows:block.metadataRows?.map(r=>r.id===row.id?{...r,label:e.target.value}:r)})}/></label><label>Sumber<select value={row.key} onChange={e=>updateBlock(block.id,{metadataRows:block.metadataRows?.map(r=>r.id===row.id?{...r,key:e.target.value}:r)})}><option value="nomor_surat">Nomor sistem</option><option value="perihal">Perihal</option><option value="lampiran">Lampiran</option>{doc.fields.map(f=><option key={f.id} value={f.key}>{f.label}</option>)}</select></label><div className={styles.actions}><button type="button" disabled={index===0} onClick={()=>{const rows=[...(block.metadataRows??[])];[rows[index-1],rows[index]]=[rows[index],rows[index-1]];updateBlock(block.id,{metadataRows:rows});}}>Naik</button><button type="button" disabled={index===(block.metadataRows?.length??1)-1} onClick={()=>{const rows=[...(block.metadataRows??[])];[rows[index+1],rows[index]]=[rows[index],rows[index+1]];updateBlock(block.id,{metadataRows:rows});}}>Turun</button></div></div>)}
            <label className={styles.checkLabel}><input type="checkbox" checked={block.hideEmptyAttachment!==false} onChange={e=>updateBlock(block.id,{hideEmptyAttachment:e.target.checked})}/>Sembunyikan Lampiran jika kosong</label>
          </>:block.type==="recipient"?<>
            <label>Prefix/sapaan<input value={block.recipient?.prefix??"Yth."} onChange={e=>setRecipient(block.id,{prefix:e.target.value})}/></label><label>Nama atau jabatan penerima<input value={block.recipient?.name??""} disabled={Boolean(block.recipient?.nameKey)} onChange={e=>setRecipient(block.id,{name:e.target.value})}/></label><label>Sumber nama<select value={block.recipient?.nameKey??""} onChange={e=>setRecipient(block.id,{nameKey:e.target.value||undefined})}><option value="">Teks tetap</option>{doc.fields.map(f=><option key={f.id} value={f.key}>{f.label}</option>)}</select></label><label>Instansi<input value={block.recipient?.agency??""} disabled={Boolean(block.recipient?.agencyKey)} onChange={e=>setRecipient(block.id,{agency:e.target.value})}/></label><label>Sumber instansi<select value={block.recipient?.agencyKey??""} onChange={e=>setRecipient(block.id,{agencyKey:e.target.value||undefined})}><option value="">Teks tetap</option>{doc.fields.map(f=><option key={f.id} value={f.key}>{f.label}</option>)}</select></label><label>Alamat/tempat<input value={block.recipient?.address??""} disabled={Boolean(block.recipient?.addressKey)} onChange={e=>setRecipient(block.id,{address:e.target.value})}/></label><label>Sumber alamat/tempat<select value={block.recipient?.addressKey??""} onChange={e=>setRecipient(block.id,{addressKey:e.target.value||undefined})}><option value="">Teks tetap</option>{doc.fields.map(f=><option key={f.id} value={f.key}>{f.label}</option>)}</select></label>
          </>:block.type==="header"?<>
            <label>Isi kop<textarea value={block.text} onChange={e=>updateBlock(block.id,{text:e.target.value})}/></label><label>Alamat kantor desa<textarea className={styles.officeAddressInput} value={block.officeAddress??""} placeholder={officeAddress||"Ketik alamat lengkap kantor desa"} onChange={e=>updateBlock(block.id,{officeAddress:e.target.value})}/></label><p className={styles.muted}>Alamat manual diprioritaskan. Kosongkan untuk memakai alamat profil resmi desa.</p>{!studioOfficeAddress(block,officeAddress)&&<p className={styles.notice}>Isi alamat kantor desa pada kolom di atas.</p>}
          </>:block.type==="signature"?<button type="button" onClick={()=>setModal("signers")}>Kelola penandatangan ({doc.signers.length})</button>:block.type==="spacer"?<label>Tinggi baris kosong (mm)<input type="number" min={4} max={60} value={block.spaceMm??8} onChange={e=>updateBlock(block.id,{spaceMm:Math.max(4,Math.min(60,Number(e.target.value)||4))})}/></label>:block.type==="separator"?null:<>
            <label>Isi blok<textarea value={block.text} onChange={e=>updateBlock(block.id,{text:e.target.value})}/></label><button type="button" onClick={()=>startField(block.id)}>Sisipkan field</button>
          </>}
          </details><details className={styles.section}><summary>Tindakan blok</summary><div className={styles.section}><button type="button" onClick={()=>{const copy={...block,id:crypto.randomUUID(),rows:block.rows.map(r=>({...r,id:crypto.randomUUID()}))};const index=doc.blocks.findIndex(b=>b.id===block.id);const blocks=[...doc.blocks];blocks.splice(index+1,0,copy);change({...doc,blocks});setSelected(copy.id);}}>Duplikasi</button> <button type="button" className={styles.danger} onClick={()=>{change({...doc,blocks:doc.blocks.filter(b=>b.id!==block.id)});setSelected("");}}>Hapus blok</button></div></details>
        </>:<><div className={styles.notice}>Pengaturan berlaku pada draf lokal, bukan template aktif.</div><details open className={styles.section}><summary>Identitas template</summary><label>Nama<input value={doc.name} onChange={e=>change({...doc,name:e.target.value})}/></label><label>Kode<input value={doc.code} onChange={e=>change({...doc,code:e.target.value})}/></label><button type="button" onClick={()=>setModal("settings")}>Identitas dan klasifikasi</button></details><details open className={styles.section}><summary>Pihak dalam surat ({doc.parties?.length??0})</summary><p className={styles.muted}>Setiap pihak memiliki ID stabil. Mengubah label peran tidak mengubah token field.</p>{(doc.parties??[]).map(p=><div key={p.id} className={styles.section}><label>Label peran<input value={p.label} onChange={e=>updateParty(p.id,{label:e.target.value})}/></label><label>Sumber data<select value={p.source} onChange={e=>updateParty(p.id,{source:e.target.value as NonNullable<StudioDocument["parties"]>[number]["source"]})}><option value="pemohon">Pemohon</option><option value="penduduk_dipilih">Penduduk yang dipilih khusus</option><option value="isian_khusus">Isian khusus</option></select></label><strong>Field identitas yang dimiliki</strong><p className={styles.muted}>Pilih hanya identitas orang ini. Pertanyaan peristiwa surat (misalnya penyebab/tanggal meninggal) dimasukkan ke blok Tabel data.</p>{STUDIO_RESIDENT_CATALOG.map(item=><label key={item.key} className={styles.checkLabel}><input type="checkbox" checked={p.fields.includes(item.key)} disabled={p.source==="penduduk_dipilih"&&item.key==="nik"} onChange={e=>updateParty(p.id,{fields:e.target.checked?[...new Set([...p.fields,item.key])]:p.fields.filter(key=>key!==item.key)})}/>{item.label}</label>)}<label className={styles.checkLabel}><input type="checkbox" checked={p.required} onChange={e=>updateParty(p.id,{required:e.target.checked})}/>Data pihak wajib</label>{p.source==="penduduk_dipilih"&&<p role="alert" className={styles.notice}>Identitas diisi dari penduduk aktif yang dipilih petugas melalui NIK pada editor transaksi.</p>}<p className={styles.muted}>ID: {p.id}</p><strong>Harus berbeda dari</strong>{(doc.parties??[]).filter(other=>other.id!==p.id).map(other=><label className={styles.checkLabel} key={other.id}><input type="checkbox" checked={p.mustDifferFrom.includes(other.id)} onChange={e=>updateParty(p.id,{mustDifferFrom:e.target.checked?[...new Set([...p.mustDifferFrom,other.id])]:p.mustDifferFrom.filter(id=>id!==other.id)})}/>{other.label}</label>)}<button type="button" className={styles.danger} onClick={()=>{change({...doc,parties:(doc.parties??[]).filter(x=>x.id!==p.id),blocks:doc.blocks.map(b=>b.partyId===p.id?{...b,partyId:undefined}:b)});}}>Hapus pihak</button></div>)}<button type="button" onClick={addParty}>+ Tambah pihak</button></details><details open className={styles.section}><summary>Halaman</summary><label>Ukuran<select value={page.paper} onChange={e=>updatePage({paper:e.target.value as StudioPageLayout["paper"]})}><option>A4</option><option>F4</option><option>Legal</option></select></label><label>Orientasi<select value={page.orientation} onChange={e=>updatePage({orientation:e.target.value as StudioPageLayout["orientation"]})}><option value="portrait">Potret</option><option value="landscape">Lanskap</option></select></label><label>Margin (mm)<input type="number" min={10} max={35} value={page.margin} onChange={e=>updatePage({margin:Math.max(10,Math.min(35,Number(e.target.value)))})}/></label></details><details className={styles.section}><summary>Ringkasan dan validasi</summary><p>{doc.blocks.length} blok · {doc.fields.length} field · {doc.signers.length} penandatangan</p><button type="button" onClick={()=>setModal("validate")}>Validasi ({errors.length})</button></details></>):field?<> 
          {fieldEditor(field,patch=>updateField(field.id,patch))}
          <button className={styles.danger} type="button" onClick={()=>{if(window.confirm("Hapus field? Referensi pada dokumen akan diperiksa saat validasi.")){change({...doc,fields:doc.fields.filter(f=>f.id!==field.id)});setFieldId("");}}}>Hapus field</button>
        </>:<p className={styles.muted}>Pilih pertanyaan untuk mengatur formulir.</p>}
      </aside>:<div/>}
    </div>
    <footer className={styles.footer}><span role="status">{notice||"Draf eksperimental — belum terhubung dengan penerbitan versi atau database aktif."}</span><button type="button" onClick={exportConfig}>Unduh konfigurasi</button></footer>

    {conversionPending&&conversion&&<Modal title="Konversi template lama" wide close={()=>setConversionPending(false)}>
      <p><strong>{conversion.name}</strong> · Versi {conversion.version}</p>
      <p>Konversi hanya konfigurasi terstruktur ke draf lokal. Versi asli tidak berubah. Redaksi HTML asli, format, kop, QR, nomor, field multipihak dan tanda tangan wajib dibandingkan secara manual; tidak ada jaminan kesetaraan.</p>
      <div className={styles.actions}><button type="button" onClick={()=>setConversionPending(false)}>Batal</button><button type="button" className={styles.primary} onClick={()=>{try{const next={...importLegacyConfig(conversion.config),name:conversion.name,code:conversion.code,classification:conversion.classification};if(dirty&&!window.confirm("Ganti draf yang belum disimpan?"))return;change(next);setSelected("");setFieldId("");setAnswers({});setConversionPending(false);setModal("validate");}catch{setNotice("Konfigurasi lama tidak dapat dikonversi.");}}}>Konversi ke draf lokal</button></div>
      {notice&&<p role="alert">{notice}</p>}
    </Modal>}
    {modal==="new"&&<Modal title={creation?"Identitas template baru":"Template Library · Lokal"} wide close={()=>setModal(null)}>
      {creation?<><p>Tahap 2 dari 2 · Lengkapi identitas sebelum membuka Studio.</p><label>Nama template<input value={creation.name} onChange={e=>setCreation({...creation,name:e.target.value})}/></label><label>Kode template<input value={creation.code} onChange={e=>setCreation({...creation,code:e.target.value})}/></label><div className={styles.actions}><button type="button" onClick={()=>setCreation(null)}>Kembali</button><button type="button" className={styles.primary} disabled={!creation.name.trim()||!creation.code.trim()} onClick={()=>replaceDraft(creation,creationSample)}>Buka Studio</button></div></>:<>
      <p className={styles.muted}>Draf lokal pada perangkat dan alamat preview ini. Bukan master template aktif.</p>
      <div className={styles.actions}><button type="button" className={styles.primary} onClick={archiveDraft}>Simpan salinan draf saat ini</button><button type="button" onClick={()=>beginCreation({...doc,name:doc.name+" (Salinan)",code:""})}>Duplikasi draf saat ini</button></div>
      <label>Cari draf<input value={libraryQuery} onChange={e=>setLibraryQuery(e.target.value)} placeholder="Nama atau kode"/></label>
      <p>{library.length} draf tersimpan</p>
      {library.filter(e=>(e.document.name+" "+e.document.code).toLowerCase().includes(libraryQuery.toLowerCase())).map(e=><div key={e.id} className={styles.section}><strong>{e.document.name}</strong><p>{e.document.code} · {e.document.blocks.length} blok · {e.document.fields.length} field · {new Date(e.updated).toLocaleString("id-ID")}</p><div className={styles.actions}><button type="button" onClick={()=>replaceDraft(e.document)}>Buka</button><button type="button" onClick={()=>beginCreation({...e.document,name:e.document.name+" (Salinan)",code:""})}>Duplikasi</button><button type="button" onClick={()=>{if(window.confirm("Hapus salinan lokal ini?"))storeLibrary(library.filter(x=>x.id!==e.id));}}>Hapus salinan</button></div></div>)}
      <h3>Tahap 1 dari 2 · Pilih sumber template</h3><div className={styles.modalGrid}><button type="button" onClick={()=>beginCreation(createStudioDocument())}>Template kosong</button>{STUDIO_PRESETS.map(preset=><button type="button" key={preset.key} onClick={()=>beginCreation(preset.create(),preset.sampleValues)}>{preset.label}</button>)}</div>
      <div className={styles.section}><label>Impor konfigurasi JSON<input type="file" accept=".json,application/json" onChange={e=>{if(e.target.files?.[0])void importFile(e.target.files[0]);}}/></label></div></>}
      {notice&&<p role="status">{notice}</p>}
    </Modal>}
    {modal==="add"&&<Modal title="Tambah blok" close={()=>setModal(null)}><div className={styles.modalGrid}>{Object.entries(blockNames).map(([type,label])=><button type="button" key={type} onClick={()=>addBlock(type as StudioBlockType)}>+ {label}</button>)}</div></Modal>}
    {modal==="field"&&<Modal title="Field Explorer" wide close={()=>setModal(null)}>
      <div className={styles.actions}><button type="button" aria-pressed={fieldTab==="catalog"} onClick={()=>setFieldTab("catalog")}>Field tersedia</button><button type="button" aria-pressed={fieldTab==="custom"} onClick={()=>setFieldTab("custom")}>+ Field kustom</button></div>
      {fieldTab==="catalog"?<>
        <p className={styles.muted}>Identitas pemohon · Katalog token draf, bukan pembacaan database langsung.</p>
        <label>Cari field<input value={fieldSearch} onChange={e=>setFieldSearch(e.target.value)} placeholder="Nama, NIK, alamat…"/></label>
        <label>Kategori<select value={fieldCategory} onChange={e=>setFieldCategory(e.target.value)}>{["Semua",...new Set(catalog.map(f=>f.category))].map(c=><option key={c}>{c}</option>)}</select></label>
        <div className={styles.modalGrid}>{catalog.filter(f=>(insertTarget||f.kind==="resident")&&(fieldCategory==="Semua"||f.category===fieldCategory)&&(f.label+" "+f.key).toLowerCase().includes(fieldSearch.toLowerCase())).map(f=><label key={f.key} className={styles.checkLabel}><input type="checkbox" checked={fieldPicks.includes(f.key)} onChange={e=>setFieldPicks(old=>e.target.checked?[...old,f.key]:old.filter(k=>k!==f.key))}/>{f.label}<small>{f.kind==="system"?"Sistem":f.kind==="resident"?"Penduduk":"Draf"}</small></label>)}</div>
        <button type="button" className={styles.primary} disabled={!fieldPicks.length} onClick={insertCatalog}>{insertTarget?"Sisipkan":"Tambahkan"} field ({fieldPicks.length})</button>
      </>:fieldDraft&&<div className={styles.section}><h3>Buat field kustom</h3>{fieldEditor(fieldDraft,patch=>setFieldDraft(current=>current?{...current,...patch}:current),true)}
        {notice&&<p role="alert" className={styles.danger}>{notice}</p>}<button type="button" className={styles.primary} onClick={makeField}>Buat field{insertTarget?" dan sisipkan":""}</button></div>}
    </Modal>}
    {modal==="settings"&&<Modal title="Identitas template" close={()=>setModal(null)}>
      <label>Nama<input value={doc.name} onChange={e=>change({...doc,name:e.target.value})}/></label>
      <label>Kode<input value={doc.code} onChange={e=>change({...doc,code:e.target.value})}/></label>
      {classificationContext&&!classificationContext.loadFailed?<>
        <label>Klasifikasi (draf)<input value={doc.classification} readOnly placeholder="Belum dipilih"/></label>
        <button type="button" onClick={()=>setModal("classification")}>Pilih klasifikasi resmi</button>
      </>:<>
        <label>Klasifikasi (draf)<input value={doc.classification} onChange={e=>change({...doc,classification:e.target.value})}/></label>
        <p className={styles.notice}>Data klasifikasi resmi belum tersedia. Kode draf belum terverifikasi.</p>
      </>}
      <p className={styles.muted}>Pemilihan kode tidak mengubah template aktif atau nomor surat.</p>
      <button type="button" className={styles.primary} onClick={()=>setModal(null)}>Selesai</button>
    </Modal>}
    {modal==="classification"&&classificationContext&&<Modal title="Pilih klasifikasi surat" close={()=>setModal("settings")} wide>
      {classificationContext.favoritesLoadFailed&&<p className={styles.notice}>Daftar favorit belum dapat dimuat. Klasifikasi resmi tetap tersedia.</p>}
      <ClassificationPicker
        value={doc.classification}
        onChange={classification=>change({...doc,classification})}
        classifications={classificationContext.classifications}
        initialFavorites={classificationContext.initialFavorites}
        desaId={classificationContext.desaId}
        penggunaId={classificationContext.penggunaId}
      />
      <button className={styles.primary} type="button" onClick={()=>setModal("settings")}>Selesai memilih</button>
    </Modal>}
    {modal==="signers"&&<Modal title="Kelola penandatangan" close={()=>setModal(null)}>
      <p className={styles.muted}>Mengatur tampilan blok tanda tangan saja, bukan mandat atau TTE.</p>
      {doc.signers.map(s=><div key={s.id} className={styles.section}>
        <label>Label<input value={s.label} onChange={e=>change({...doc,signers:doc.signers.map(x=>x.id===s.id?{...x,label:e.target.value}:x)})}/></label>
        <label>Peran<input value={s.role} onChange={e=>change({...doc,signers:doc.signers.map(x=>x.id===s.id?{...x,role:e.target.value}:x)})}/></label>
        <label>Sumber nama<select value={s.nameKey} onChange={e=>change({...doc,signers:doc.signers.map(x=>x.id===s.id?{...x,nameKey:e.target.value}:x)})}><option value="">Pilih field</option><option value="nama_lengkap">Nama Pemohon</option><option value="nama_kepala_desa">Nama Kepala Desa (sistem)</option>{doc.fields.filter(f=>f.key!=="nama_lengkap"&&f.key!=="nama_penduduk"&&/(nama|name|pemohon|pelapor|pihak)/i.test(f.key+" "+f.label+" "+f.category)).filter(f=>{
          const partyId=/^party_(.+)_nama_(?:lengkap|penduduk)$/.exec(f.key)?.[1];
          const party=(doc.parties??[]).find(item=>item.id===partyId);
          return !party||!/(almarhum|almarhumah|jenazah|orang meninggal|yang meninggal)/i.test(party.label);
        }).map(f=><option key={f.id} value={f.key}>{f.label}</option>)}</select></label>
        <button type="button" className={styles.danger} onClick={()=>change({...doc,signers:doc.signers.filter(x=>x.id!==s.id)})}>Hapus</button>
      </div>)}<button type="button" disabled={doc.signers.length>=6} onClick={()=>change({...doc,signers:[...doc.signers,{id:crypto.randomUUID(),label:"Pemohon",role:"Pemohon",nameKey:"nama_lengkap"}]})}>+ Tambah pihak</button>
    </Modal>}
    {modal==="preview"&&<Modal title="Pratinjau dokumen" close={()=>setModal(null)}>
      <iframe title="Pratinjau hasil renderer" sandbox="" srcDoc={renderStudioHtml(doc,previewValues)} className={styles.previewFrame}/>
      <button type="button" onClick={()=>download("preview.html",renderStudioHtml(doc,previewValues),"text/html")}>Unduh HTML preview</button>
    </Modal>}
    {modal==="validate"&&<Modal title="Validasi draf" close={()=>setModal(null)}>
      <div className={styles.notice}>Publikasi Master Template mengikuti konfigurasi server. Pengujian penerbitan dan PDF final belum terverifikasi.</div>
      <p>{errors.length} kesalahan · {issues.length-errors.length} peringatan</p>
      <ul className={styles.issues}>{issues.map((issue,i)=><li key={i}>{issue.severity==="error"?"Kesalahan":"Peringatan"}: {issue.message} {issue.blockId&&<button type="button" onClick={()=>{setMode("document");setSelected(issue.blockId||"");setModal(null);}}>Buka blok</button>}{issue.fieldKey&&<button type="button" onClick={()=>{setMode("form");setFieldId(doc.fields.find(f=>f.key===issue.fieldKey)?.id||"");setModal(null);}}>Buka field</button>}</li>)}</ul>
      <button className={styles.primary} type="button" onClick={()=>{save();setModal(null);}}>Simpan draf</button> <button type="button" onClick={exportConfig}>Unduh konfigurasi</button>
    </Modal>}
  </div>;
}

export default DocumentStudio;
