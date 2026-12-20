/** Draft-only V2 structured document engine. No database mutations. */
export type StudioBlockType = 'header'|'title'|'metadata'|'recipient'|'paragraph'|'identity'|'table'|'list'|'signature'|'spacer'|'copies'|'separator'|'footer';
export type StudioFieldType = 'text'|'textarea'|'number'|'date'|'time'|'address'|'scroll_select'|'checkbox_group'|'radio_check';
export type StudioRow = { id:string; label:string; key:string; format:'plain'|'currency'|'date'|'time'|'number'; empty:'dash'|'hide' };
export type StudioMetadataRow = {id:string;label:string;key:string;enabled:boolean};
export type StudioParty = {id:string;label:string;source:'pemohon'|'penduduk_dipilih'|'isian_khusus';required:boolean;mustDifferFrom:string[];fields:string[]};
export type StudioBlock = { id:string; type:StudioBlockType; label:string; text:string; rows:StudioRow[]; alignment:'left'|'center'|'right'|'justify'; enabled:boolean; partyId?:string; metadataRows?:StudioMetadataRow[]; hideEmptyAttachment?:boolean; spaceMm?:number; officeAddress?:string; recipient?:{prefix:string;name:string;agency:string;address:string;nameKey?:string;agencyKey?:string;addressKey?:string} };
export type StudioField = { id:string; key:string; label:string; category:string; type:StudioFieldType; required:boolean; enabled:boolean; order:number; options:string[]; help?:string; validation?:Record<string,unknown>; defaultValue?:unknown; autoFrom?:string; source:'custom'|'resident' };
export type StudioSigner = { id:string; label:string; nameKey:string; role:string };
export type StudioPageLayout = { paper:'A4'|'F4'|'Legal'; orientation:'portrait'|'landscape'; margin:number };
export function studioPageLayout(value?:Partial<StudioPageLayout>):StudioPageLayout & {width:number;height:number}{
  const paper=value?.paper==='F4'||value?.paper==='Legal'?value.paper:'A4';
  const orientation=value?.orientation==='landscape'?'landscape':'portrait';
  const margin=typeof value?.margin==='number'&&Number.isFinite(value.margin)?Math.max(10,Math.min(35,value.margin)):16;
  const sizes={A4:[210,297],F4:[210,330],Legal:[215.9,355.6]};
  const [w,h]=sizes[paper];return {paper,orientation,margin,width:orientation==='landscape'?h:w,height:orientation==='landscape'?w:h};
}
export type StudioDocument = { conversionNotes?:string[]; pageLayout?:StudioPageLayout; schemaVersion:2; name:string; code:string; classification:string; blocks:StudioBlock[]; fields:StudioField[]; signers:StudioSigner[]; parties?:StudioParty[] };
export type StudioIssue = { severity:'error'|'warning'; message:string; blockId?:string; fieldKey?:string };

const STANDARD_RESIDENT_LABELS:Record<string,string>={
  nama_lengkap:'Nama Lengkap',nama_penduduk:'Nama Lengkap',nik:'NIK',nomor_kk:'Nomor Kartu Keluarga',nomor_kartu_keluarga:'Nomor Kartu Keluarga',
  jenis_kelamin:'Jenis Kelamin',agama:'Agama',alamat:'Alamat',alamat_lengkap:'Alamat Lengkap',alamat_wilayah:'Alamat Wilayah',rt:'RT',rw:'RW',dusun:'Dusun',
  tempat_lahir:'Tempat Lahir',tanggal_lahir:'Tanggal Lahir',status_perkawinan:'Status Perkawinan',pekerjaan:'Pekerjaan',pendidikan_terakhir:'Pendidikan Terakhir',
  kewarganegaraan:'Kewarganegaraan',nomor_telepon:'Nomor Telepon',email:'Email',nama_ayah:'Nama Ayah',nama_ibu:'Nama Ibu',nama_pasangan:'Nama Pasangan',
};
function standardResidentLabel(key:string){return STANDARD_RESIDENT_LABELS[key]??null;}
/** Keep party field membership aligned with explicitly selected identity rows. */
export function synchronizeStudioPartyFields(doc:StudioDocument):StudioDocument{
  const parties=(doc.parties??[]).map(party=>{
    const inferred=new Set(party.fields);
    for(const block of doc.blocks.filter(item=>item.enabled&&item.type==='identity'&&item.partyId===party.id))for(const row of block.rows){
      if(party.source==='pemohon'&&residentKeys.has(row.key))inferred.add(row.key);
      // Identity rows are explicitly bound to this party by block.partyId and
      // use its stable token prefix. Keep custom identity fields (including
      // name/NIK/address) in the party definition too, so publish validation
      // cannot mistake a visible Almarhum row for an unconfigured party.
      if(party.source!=='pemohon'){
        const prefix='party_'+party.id+'_';
        if(row.key.startsWith(prefix)){
          const key=row.key.slice(prefix.length);
          if(/^[a-z][a-z0-9_]{0,63}$/.test(key)&&doc.fields.some(field=>field.key===row.key&&field.source==='custom'))inferred.add(key);
        }
      }
    }
    // A custom party represents a distinct person (for example Almarhum).
    // If an older draft has an empty field list, give it its own identity
    // inputs instead of letting its block fall back to the applicant tokens.
    if(party.source==='isian_khusus'&&inferred.size===0){inferred.add('nama_lengkap');inferred.add('nik');}
    return {...party,fields:[...inferred]};
  });
  const fields=[...doc.fields];
  const blocks=doc.blocks.map(block=>{
    if(block.type!=='identity'||!block.partyId)return block;
    const party=parties.find(item=>item.id===block.partyId);
    if(!party)return block;
    if(party.source==='pemohon')return {...block,rows:block.rows.map(row=>({...row,label:standardResidentLabel(row.key)??row.label}))};
    const hasBoundRows=block.rows.some(row=>row.key.startsWith('party_'+party.id+'_'));
    const rows=hasBoundRows?block.rows.map(row=>{
      const prefix='party_'+party.id+'_';
      const baseKey=row.key.startsWith(prefix)?row.key.slice(prefix.length):row.key;
      return {...row,label:standardResidentLabel(baseKey)??row.label};
    }):party.fields.map(key=>({
      id:block.id+'_row_'+key,
      label:standardResidentLabel(key)??key.replaceAll('_',' '),
      key:'party_'+party.id+'_'+key,
      format:'plain' as const,
      empty:'dash' as const,
    }));
    for(const [index,key] of party.fields.entries()){
      const tokenKey='party_'+party.id+'_'+key;
      if(!fields.some(field=>field.key===tokenKey))fields.push({
        id:'field_'+party.id+'_'+key,
        key:tokenKey,
        label:party.label+' - '+key.replaceAll('_',' '),
        category:party.label,
        type:STUDIO_RESIDENT_CATALOG.find(field=>field.key===key)?.type??'text',
        required:party.required,
        enabled:true,
        order:700+index,
        options:[],
        source:'custom',
      });
    }
    return {...block,rows};
  });
  for(const party of parties.filter(p=>p.source==='pemohon')){
    for(const key of party.fields){
      const spec=STUDIO_RESIDENT_CATALOG.find(item=>item.key===key);
      if(spec && !fields.some(item=>item.key===key)){
        fields.push({...spec,id:'resident-'+key,enabled:true,required:party.required,source:'resident',options:[],order:fields.length+1});
      }
    }
  }
  return {...doc,parties,fields,blocks};
}
export function validateStudioPartyValues(doc:StudioDocument,values:Record<string,unknown>):string[]{
  const issues:string[]=[];const parties=doc.parties??[];
  const keysFor=(party:StudioParty)=>party.fields.map(key=>party.source==='pemohon'?key:'party_'+party.id+'_'+key);
  for(const party of parties){
    if(party.source==='penduduk_dipilih')issues.push(party.label+': pemilihan penduduk belum terhubung.');
    if(party.required)for(const key of keysFor(party))if(values[key]===undefined||values[key]===null||String(values[key]).trim()==='')issues.push(party.label+': lengkapi '+key.replaceAll('_',' ')+'.');
    for(const otherId of party.mustDifferFrom){const other=parties.find(candidate=>candidate.id===otherId);if(!other)continue;
      const left=keysFor(party),right=keysFor(other);
      const nikLeft=left.find(key=>key.endsWith('nik')),nikRight=right.find(key=>key.endsWith('nik'));
      const nameLeft=left.find(key=>key.endsWith('nama_lengkap')||key.endsWith('nama_penduduk')),nameRight=right.find(key=>key.endsWith('nama_lengkap')||key.endsWith('nama_penduduk'));
      const leftNik=nikLeft?String(values[nikLeft]??'').replace(/\s/g,''):'';const rightNik=nikRight?String(values[nikRight]??'').replace(/\s/g,''):'';
      const leftName=nameLeft?String(values[nameLeft]??'').trim().toLocaleLowerCase('id-ID'):'';const rightName=nameRight?String(values[nameRight]??'').trim().toLocaleLowerCase('id-ID'):'';
      if(!leftName||!rightName)issues.push('Nama '+party.label+' dan '+other.label+' harus dilengkapi untuk memeriksa identitas pihak.');
      else if((leftNik&&rightNik&&leftNik===rightNik)||(!(leftNik&&rightNik)&&leftName===rightName))issues.push(party.label+' dan '+other.label+' harus merupakan orang yang berbeda.');
    }
  }
  return [...new Set(issues)];
}
export function validateStudioFieldValues(doc:StudioDocument,values:Record<string,unknown>):string[]{
  const issues:string[]=[];
  for(const field of doc.fields.filter(item=>item.enabled&&item.source==='custom'&&(item.type==='date'||item.type==='time'))){
    const raw=String(values[field.key]??'').trim();
    if(!raw){if(field.required)issues.push(field.label+': wajib diisi.');continue;}
    if(field.type==='date'){
      const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
      if(!match){issues.push(field.label+': gunakan nilai tanggal YYYY-MM-DD yang valid.');continue;}
      const [,year,month,day]=match.map(Number);const date=new Date(Date.UTC(year,month-1,day));
      if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)issues.push(field.label+': tanggal kalender tidak valid.');
    }
    if(field.type==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw))issues.push(field.label+': gunakan waktu HH:mm (00:00–23:59).');
  }
  return issues;
}
const types = new Set<StudioFieldType>(['text','textarea','number','date','time','address','scroll_select','checkbox_group','radio_check']);
const systemKeys = new Set(['nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','perihal','lampiran','alamat_kantor_desa','nama_kepala_desa','nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga','tempat_lahir_tanggal_lahir','tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan','pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat_lengkap','alamat_wilayah','alamat','rt','rw','rt_rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal','nama_ayah','nama_ibu','nama_pasangan','jumlah_tanggungan','nama_pelapor']);
const tokenDependencies:Record<string,string[]>={nama_penduduk:['nama_lengkap'],nomor_kk:['nomor_kartu_keluarga'],tempat_lahir_tanggal_lahir:['tempat_lahir','tanggal_lahir'],alamat_lengkap:['alamat','alamat_wilayah','rt','rw','dusun'],rt_rw:['rt','rw']};
const tokenPattern = /\{\{\s*([a-z0-9_]+)\s*\}\}/g;
const keyPattern = /^[a-z][a-z0-9_]{0,63}$/;
const residentKeys = new Set(['nama_lengkap','nik','nomor_kartu_keluarga','tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan','pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat_wilayah','alamat','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal']);
export const STUDIO_RESIDENT_CATALOG: {key:string;label:string;category:string;type:StudioFieldType}[] = [
{"key":"nama_lengkap","label":"Nama lengkap","category":"Kependudukan","type":"text"},
{"key":"nik","label":"Nomor NIK","category":"Kependudukan","type":"text"},
{"key":"nomor_kartu_keluarga","label":"Nomor KK","category":"Kartu keluarga","type":"text"},
{"key":"tempat_lahir","label":"Tempat lahir","category":"Kependudukan","type":"text"},
{"key":"tanggal_lahir","label":"Tanggal lahir","category":"Kependudukan","type":"date"},
{"key":"jenis_kelamin","label":"Jenis kelamin","category":"Kependudukan","type":"text"},
{"key":"agama","label":"Agama","category":"Kependudukan","type":"text"},
{"key":"status_perkawinan","label":"Status perkawinan","category":"Kependudukan","type":"text"},
{"key":"pekerjaan","label":"Pekerjaan","category":"Kependudukan","type":"text"},
{"key":"pendidikan_terakhir","label":"Pendidikan terakhir","category":"Kependudukan","type":"text"},
{"key":"kewarganegaraan","label":"Kewarganegaraan","category":"Kependudukan","type":"text"},
{"key":"alamat_wilayah","label":"Alamat wilayah","category":"Alamat dan wilayah","type":"address"},
{"key":"alamat","label":"Alamat","category":"Alamat dan wilayah","type":"address"},
{"key":"rt","label":"RT","category":"Alamat dan wilayah","type":"text"},
{"key":"rw","label":"RW","category":"Alamat dan wilayah","type":"text"},
{"key":"dusun","label":"Dusun","category":"Alamat dan wilayah","type":"text"},
{"key":"nomor_telepon","label":"Nomor telepon","category":"Kontak","type":"text"},
{"key":"email","label":"Email","category":"Kontak","type":"text"},
{"key":"tanggal_pindah","label":"Tanggal pindah","category":"Peristiwa","type":"date"},
{"key":"tanggal_meninggal","label":"Tanggal meninggal","category":"Peristiwa","type":"date"}
];
export const STUDIO_SYSTEM_CATALOG = [{key:"nomor_surat",label:"Nomor surat"},{key:"tanggal_surat",label:"Tanggal surat"},{key:"perihal",label:"Perihal"},{key:"lampiran",label:"Lampiran"},{key:"alamat_kantor_desa",label:"Alamat kantor desa"},{key:"nama_kepala_desa",label:"Nama kepala desa"},{key:"tahun_peraturan",label:"Tahun peraturan"}];
export function studioCustomKey(label:string,existing:string[]):string{
 const base=label.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
 const root=("custom_"+(base||"field")).slice(0,55);let key=root,n=2;
 while(existing.includes(key)||systemKeys.has(key))key=root+"_"+n++;
 return key;
}
const id = () => globalThis.crypto.randomUUID();
const labels:Record<StudioBlockType,string> = {header:'Kop surat',title:'Judul',metadata:'Metadata',recipient:'Tujuan surat',paragraph:'Paragraf',identity:'Identitas pihak',table:'Tabel data',list:'Daftar',signature:'Tanda tangan',spacer:'Baris kosong',copies:'Tembusan',separator:'Pemisah',footer:'Footer'};
export function createStudioBlock(type:StudioBlockType):StudioBlock {
  const text:Partial<Record<StudioBlockType,string>> = {header:'PEMERINTAH KABUPATEN MUSI BANYUASIN\nKECAMATAN SEKAYU\nDESA Sukarami',title:'SURAT KETERANGAN',metadata:'Nomor: {{nomor_surat}}',footer:'DOKUMEN RESMI – DESA Sukarami',paragraph:'Tuliskan redaksi surat di sini.',signature:'Sukarami, {{tanggal_surat}}'};
  return {id:id(),type,label:labels[type],text:text[type]??'',rows:[],alignment:['header','title'].includes(type)?'center':'left',enabled:true,...(type==='metadata'?{metadataRows:[{id:id(),label:'No.',key:'nomor_surat',enabled:true},{id:id(),label:'Perihal',key:'perihal',enabled:true},{id:id(),label:'Lampiran',key:'lampiran',enabled:true}],hideEmptyAttachment:true}:{}),...(type==='spacer'?{spaceMm:8}:{}),...(type==='recipient'?{recipient:{prefix:'Yth.',name:'Kepala Dinas Kabupaten',agency:'',address:''}}:{})};
}
export function createStudioDocument():StudioDocument {
  return {schemaVersion:2,name:'',code:'',classification:'',parties:[],blocks:['header','title','metadata','recipient','paragraph','identity','paragraph','signature','footer'].map(t=>createStudioBlock(t as StudioBlockType)),fields:[],signers:[{id:id(),label:'Kepala Desa Sukarami',nameKey:'nama_kepala_desa',role:'Pejabat desa'}]};
}
export function moveStudioBlock(doc:StudioDocument,blockId:string,offset:number):StudioDocument {
  const from=doc.blocks.findIndex(b=>b.id===blockId);if(from<0||!Number.isInteger(offset))return doc;
  const to=Math.max(0,Math.min(doc.blocks.length-1,from+offset));if(from===to)return doc;
  const blocks=[...doc.blocks];const [block]=blocks.splice(from,1);blocks.splice(to,0,block);return {...doc,blocks};
}
export function validateStudioDocument(doc:StudioDocument):StudioIssue[] {
  doc=synchronizeStudioPartyFields(doc);
  const issues:StudioIssue[]=[];const add=(message:string,severity:StudioIssue['severity']='error',detail:Partial<StudioIssue>={})=>issues.push({severity,message,...detail});
  if(!doc.name.trim())add('Nama template wajib diisi.');if(!doc.code.trim())add('Kode template wajib diisi.');if(!doc.classification.trim())add('Pilih klasifikasi surat.','warning');
  if(!doc.blocks.some(b=>b.enabled&&b.type==='title'))add('Dokumen belum mempunyai judul.');
  const fieldKeys=new Set<string>(), used=new Set<string>();
  for(const f of doc.fields){if(!keyPattern.test(f.key))add('Key field tidak valid: '+f.key,'error',{fieldKey:f.key});if(fieldKeys.has(f.key))add('Key field duplikat: '+f.key,'error',{fieldKey:f.key});fieldKeys.add(f.key);
    if(f.source==='custom'&&systemKeys.has(f.key))add('Key merupakan token sistem: '+f.key,'error',{fieldKey:f.key});if(f.source==='resident'&&!residentKeys.has(f.key))add('Key bukan field penduduk standar: '+f.key,'error',{fieldKey:f.key});if(f.label.length>100||f.category.length>60)add('Label maksimal 100 karakter; kategori maksimal 60 karakter.','error',{fieldKey:f.key});if(!f.label.trim())add('Label field wajib diisi.','error',{fieldKey:f.key});if(!types.has(f.type))add('Tipe field tidak didukung.','error',{fieldKey:f.key});if(!Number.isInteger(f.order)||f.order<0||f.order>9999)add('Urutan field harus 0–9999.','error',{fieldKey:f.key});if(f.required&&!f.enabled)add('Field wajib tidak boleh nonaktif.','error',{fieldKey:f.key});if(['scroll_select','checkbox_group','radio_check'].includes(f.type)&&(!f.options.length||f.options.some(o=>!o.trim())||new Set(f.options).size!==f.options.length))add('Pilihan harus diisi, unik, dan tidak kosong.','error',{fieldKey:f.key});}
  for(const f of doc.fields){
    if(f.type==='number'&&Number(f.validation?.min)>Number(f.validation?.max))add(f.label+': minimum melebihi maksimum.','error',{fieldKey:f.key});
    if(f.defaultValue!=null&&f.defaultValue!==""){
      if(['scroll_select','radio_check'].includes(f.type)&&!f.options.includes(String(f.defaultValue)))add(f.label+': nilai awal tidak ada dalam opsi.','error',{fieldKey:f.key});
      if(f.type==='number'&&(!Number.isFinite(Number(f.defaultValue))||Number(f.defaultValue)<Number(f.validation?.min)||Number(f.defaultValue)>Number(f.validation?.max)))add(f.label+': nilai awal di luar batas.','error',{fieldKey:f.key});
    }
  }
  const checkKey=(key:string,blockId?:string)=>{used.add(key);for(const dependency of tokenDependencies[key]??[])used.add(dependency);if(!keyPattern.test(key)||(!systemKeys.has(key)&&!doc.fields.some(f=>f.enabled&&f.key===key)))add('Token belum terdaftar atau tidak aktif: '+key,'error',{blockId,fieldKey:key});};
  const parties=doc.parties??[];const partyIds=new Set<string>();for(const party of parties){if(!party.id.trim()||partyIds.has(party.id))add('ID pihak kosong atau duplikat.');partyIds.add(party.id);if(!party.label.trim())add('Label peran pihak wajib diisi.');if(!['pemohon','penduduk_dipilih','isian_khusus'].includes(party.source))add('Sumber data pihak tidak valid.');if(party.source==='penduduk_dipilih'&&!party.fields.includes('nik'))add('Pihak penduduk pilihan khusus wajib menyertakan field NIK untuk resolusi server.');if(party.mustDifferFrom.some(id=>!parties.some(other=>other.id===id)))add('Aturan pihak berbeda menunjuk ID pihak yang tidak tersedia.');if(party.mustDifferFrom.includes(party.id))add('Pihak tidak dapat disyaratkan berbeda dari dirinya sendiri.');if(party.source==='isian_khusus'&&!party.fields.length)add('Pihak isian khusus harus memiliki minimal satu field.');}
  for(const f of doc.fields.filter(field=>field.enabled)){
    const owner=parties.find(party=>f.key.startsWith("party_"+party.id+"_") || f.key.startsWith(party.id+"_"));
    if(owner?.source==="pemohon"){
      add("Field pihak pemohon harus memakai key profil standar: "+f.key,"error",{fieldKey:f.key});
    }
    if(f.autoFrom&&f.source==="custom"){
      add("Sumber otomatis field tambahan belum diterapkan pada portal: "+f.label,"warning",{fieldKey:f.key});
    }
    if(f.type==="number"&&f.validation?.step!==undefined
      &&(!Number.isFinite(Number(f.validation.step))||Number(f.validation.step)<=0)){
      add(f.label+": step harus berupa angka positif.","error",{fieldKey:f.key});
    }
  }
  const blockIds=new Set<string>();for(const b of doc.blocks){if(blockIds.has(b.id))add('ID blok duplikat.','error',{blockId:b.id});blockIds.add(b.id);if(!b.enabled)continue;for(const m of b.text.matchAll(tokenPattern))checkKey(m[1],b.id);if(b.text.replace(tokenPattern,'').includes('{{')||b.text.replace(tokenPattern,'').includes('}}'))add('Sintaks token tidak valid.','error',{blockId:b.id});if(b.type==='identity'){const party=parties.find(item=>item.id===b.partyId);if(!party)add('Blok identitas wajib terhubung ke pihak yang terdaftar.','error',{blockId:b.id});else{const allowed=new Set(party.fields.flatMap(key=>party.source==='pemohon'?[key]:['party_'+party.id+'_'+key,party.id+'_'+key]));for(const row of b.rows)if(!allowed.has(row.key))add('Field '+row.key+' tidak berasal dari pihak '+party.label+'.','error',{blockId:b.id,fieldKey:row.key});}}if(['identity','table'].includes(b.type)){if(!b.rows.length)add('Tabel belum mempunyai baris.','warning',{blockId:b.id});for(const r of b.rows){if(!r.label.trim())add('Label baris kosong.','error',{blockId:b.id});checkKey(r.key,b.id);if(r.format==='date'&&!doc.fields.some(f=>f.key===r.key&&f.type==='date')&&!systemKeys.has(r.key))add('Format tanggal harus memakai field bertipe Tanggal.','error',{blockId:b.id,fieldKey:r.key});if(r.format==='time'&&!doc.fields.some(f=>f.key===r.key&&f.type==='time')&&!systemKeys.has(r.key))add('Format Waktu harus memakai field bertipe Waktu.','error',{blockId:b.id,fieldKey:r.key});}}if(b.type==='metadata'){for(const row of b.metadataRows??[]){if(!row.label.trim())add('Label metadata wajib diisi.','error',{blockId:b.id});if(!['nomor_surat','perihal','lampiran'].includes(row.key)&&!doc.fields.some(f=>f.key===row.key&&f.enabled))add('Sumber metadata tidak tersedia: '+row.key,'error',{blockId:b.id,fieldKey:row.key});}}if(b.type==='recipient'){const recipient=b.recipient;if(!recipient?.name.trim()&&!recipient?.agency.trim()&&!recipient?.nameKey&&!recipient?.agencyKey)add('Tujuan surat perlu nama penerima atau instansi.','error',{blockId:b.id});for(const key of [recipient?.nameKey,recipient?.agencyKey,recipient?.addressKey].filter((value):value is string=>Boolean(value)))checkKey(key,b.id);}}
  if(doc.blocks.some(b=>b.enabled&&b.type==='signature')){if(!doc.signers.length)add('Tambahkan penandatangan.');if(doc.signers.length>6)add('Maksimal enam penandatangan.');for(const s of doc.signers){if(!s.label.trim())add('Label penandatangan wajib diisi.');checkKey(s.nameKey);}}
  for(const note of doc.conversionNotes??[]){const match=note.match(/^(?:Definisi asli token |Token )([a-z0-9_]+) /);if(match&&!used.has(match[1])&&!doc.fields.some(f=>f.key===match[1]))continue;add(note,'warning',match?{fieldKey:match[1]}:{});}for(const f of doc.fields)if(f.enabled&&!used.has(f.key))add('Field tidak tercetak dalam dokumen: '+f.label,'warning',{fieldKey:f.key});return issues;
}
/** Existing database contract: these fields are projected only for draft review, never published here. */
export function projectLegacyFields(doc:StudioDocument){
  const sorted=[...doc.fields].sort((a,b)=>a.order-b.order||a.key.localeCompare(b.key));
  const customFields=sorted.filter(f=>f.source==='custom').map(({source:_,...field})=>({
    ...field,id:field.id.startsWith("custom-")?field.id:"custom-"+field.id,options:[...field.options],
  }));
  const standardResidentFields=sorted.filter(f=>f.source==='resident').map(({source:_,id:__,...f})=>({...f,options:[...f.options]}));
  return {customFields,recipientFields:customFields.map(f=>({...f,options:[...f.options]})),standardResidentFields};
}
const escapeHtml=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
function valueToString(value:unknown):string{
  if(Array.isArray(value))return value.map(valueToString).filter(Boolean).join(', ');
  if(value&&typeof value==='object'){const obj=value as Record<string,unknown>;return String(obj.alamat_lengkap??'');}
  return value===null||value===undefined?'':String(value);
}
function formatValue(value:unknown,format:StudioRow['format']):string{
  const str=valueToString(value);if(!str)return '';
  if(format==='currency'||format==='number'){const n=Number(str);if(Number.isFinite(n))return new Intl.NumberFormat('id-ID',format==='currency'?{style:'currency',currency:'IDR',maximumFractionDigits:0}:{maximumFractionDigits:10}).format(n);}
  if(format==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(str)){const [year,month,day]=str.split('-');const d=new Date(Date.UTC(Number(year),Number(month)-1,Number(day)));if(d.getUTCFullYear()===Number(year)&&d.getUTCMonth()===Number(month)-1&&d.getUTCDate()===Number(day))return day+'/'+month+'/'+year;}
  if(format==='time')return /^([01]\d|2[0-3]):[0-5]\d$/.test(str)?str:'';
  return str;
}
/** Keep the system office address in one dedicated line below the header text. */
export function studioHeaderLines(text:string):string[]{
  return text.split(/\r?\n/).map(line=>line.replace(/\{\{\s*alamat_kantor_desa\s*\}\}/gi,'')).filter(line=>line.trim());
}
/** Manual address takes precedence over the official profile fallback. */
export function studioOfficeAddress(block:StudioBlock,fallback:string=''):string{
  return (typeof block.officeAddress==='string'?block.officeAddress.trim():'')||fallback.trim();
}
/** Standalone preview with escaped content. Omit values to retain unresolved placeholders. */
export function renderStudioHtml(doc:StudioDocument,values?:Record<string,unknown>):string{
  const token=(key:string,format:StudioRow['format']='plain',fallback='-')=>{const field=doc.fields.find(item=>item.key===key);const effective=format==='plain'&&field?.type==='date'?'date':format==='plain'&&field?.type==='time'?'time':format;return escapeHtml(values===undefined?'{{'+key+'}}':formatValue(Object.prototype.hasOwnProperty.call(values,key)?values[key]:undefined,effective)||fallback);};
  const replace=(value:string)=>escapeHtml(value).replace(tokenPattern,(_,key:string)=>'<span data-field-key="'+escapeHtml(key)+'">'+token(key)+'</span>').replace(/\n/g,'<br>');
  const html=doc.blocks.filter(b=>b.enabled).map(b=>{
    const text=replace(b.text);const align=['left','center','right','justify'].includes(b.alignment)?b.alignment:'left';let body='';
    switch(b.type){case 'header':{const headerText=studioHeaderLines(b.text).map(line=>/^DESA\s/i.test(line.trim())?'<strong class="village-name">'+replace(line)+'</strong>':'<div class="header-line">'+replace(line)+'</div>').join('');const manual=studioOfficeAddress(b);const address=studioOfficeAddress(b,values===undefined?'{{alamat_kantor_desa}}':valueToString(values.alamat_kantor_desa));body='<header><img src="/logo/logo_warna.svg" alt="Logo desa"><div class="header-text">'+headerText+'<small '+(manual?'data-office-address-source="manual"':'data-field-key="alamat_kantor_desa"')+'>'+escapeHtml(address).replace(/\{/g,manual?'&#123;':'{').replace(/\}/g,manual?'&#125;':'}')+'</small></div></header>';break;}case 'title':body='<h1>'+text+'</h1>';break;case 'metadata':{const rows=b.metadataRows??[{id:'nomor',label:'No.',key:'nomor_surat',enabled:true},{id:'perihal',label:'Perihal',key:'perihal',enabled:true},{id:'lampiran',label:'Lampiran',key:'lampiran',enabled:true}];body='<div class="metadata">'+rows.filter(r=>r.enabled&&!(r.key==='lampiran'&&b.hideEmptyAttachment&&values&& !valueToString(values[r.key]))).map(r=>'<div data-metadata-key="'+escapeHtml(r.key)+'"'+(r.key==='lampiran'&&b.hideEmptyAttachment?' data-hide-empty="true"':'')+'><span>'+escapeHtml(r.label)+'</span><b>:</b><strong>'+token(r.key)+'</strong></div>').join('')+'</div>';break;}case 'recipient':{const r=b.recipient??{prefix:'Yth.',name:'',agency:'',address:''};const name=r.nameKey?token(r.nameKey):escapeHtml(r.name);const agency=r.agencyKey?token(r.agencyKey):escapeHtml(r.agency);const address=r.addressKey?token(r.addressKey):escapeHtml(r.address);body='<div class="recipient"><p>'+escapeHtml(r.prefix)+'</p><strong>'+name+'</strong>'+(r.agency||r.agencyKey?'<p>'+agency+'</p>':'')+(r.address||r.addressKey?'<p>'+address+'</p>':'')+'</div>';break;}
    case 'identity':case 'table':body=(b.label?'<strong>'+escapeHtml(b.label)+'</strong>':'')+'<table><tbody>'+b.rows.filter(r=>r.empty!=='hide'||!values||!!valueToString(Object.prototype.hasOwnProperty.call(values,r.key)?values[r.key]:undefined)).map(r=>'<tr data-field-key="'+escapeHtml(r.key)+'"'+(b.type==='identity'&&b.partyId?' data-party-address="true"':'')+'><th>'+escapeHtml(r.label)+'</th><td>:</td><td>'+token(r.key,r.format)+'</td></tr>').join('')+'</tbody></table>';break;
    case 'signature':body='<p style="text-align:right">'+text+'</p><div class="signers'+(doc.signers.length===1?' signers-single':'')+'">'+[...doc.signers].sort((a,b)=>Number(a.nameKey==='nama_kepala_desa')-Number(b.nameKey==='nama_kepala_desa')).map(s=>'<section class="signature"><div class="signature-party-label">'+escapeHtml(s.label)+'</div><div class="signature-title">'+escapeHtml(s.role)+'</div><div class="space"></div><strong>'+token(s.nameKey)+'</strong></section>').join('')+'</div>';break;
    case 'spacer':body='<div class="studio-spacer" aria-label="Ruang kosong" style="height:'+Math.max(4,Math.min(60,Number(b.spaceMm)||8))+'mm"></div>';break;
    case 'list':case 'copies':body=(b.type==='copies'?'<strong>Tembusan:</strong>':'')+'<ul>'+b.text.split('\n').filter(v=>v.trim()).map(v=>'<li>'+replace(v)+'</li>').join('')+'</ul>';break;case 'separator':body='<hr>';break;case 'footer':body='<footer>'+text+'</footer>';break;default:body='<p>'+text+'</p>';}
    return '<section data-block-id="'+escapeHtml(b.id)+'" style="text-align:'+align+'">'+body+'</section>';
  }).join('');
  const page=studioPageLayout(doc.pageLayout);
  return '<!doctype html><html lang="id"><head><meta charset="utf-8"><style>@font-face{font-family:\'Liberation Serif\';src:url(\'/fonts/liberation-serif/LiberationSerif-Regular.ttf\') format(\'truetype\');font-weight:400;font-style:normal;}@font-face{font-family:\'Liberation Serif\';src:url(\'/fonts/liberation-serif/LiberationSerif-Bold.ttf\') format(\'truetype\');font-weight:700;font-style:normal;}@font-face{font-family:\'Liberation Serif\';src:url(\'/fonts/liberation-serif/LiberationSerif-Italic.ttf\') format(\'truetype\');font-weight:400;font-style:italic;}@font-face{font-family:\'Liberation Serif\';src:url(\'/fonts/liberation-serif/LiberationSerif-BoldItalic.ttf\') format(\'truetype\');font-weight:700;font-style:italic;}@page{size:'+page.width+'mm '+page.height+'mm;margin:'+page.margin+'mm}*{box-sizing:border-box}body{margin:0;background:white;color:#111;font:12pt/1.2 Liberation Serif,Times New Roman,serif}article{width:100%;padding:'+page.margin+'mm;min-height:'+page.height+'mm}header{display:flex;align-items:center;gap:4mm;border-bottom:2px solid;padding-bottom:3mm;font-weight:bold}header img{width:20mm;flex-shrink:0}header .header-text{flex:1;min-width:0;text-align:center;overflow-wrap:anywhere}header .header-line{display:block}header .village-name{display:block;font-size:14pt}header small{display:block;font-size:9pt;line-height:1.15;font-weight:normal;white-space:pre-line;overflow-wrap:anywhere;max-width:100%;margin-top:1mm}header small:empty{display:none}h1{font-size:14pt;margin:3mm 0}p{margin:3pt 0}.metadata{display:inline-block;text-align:left;margin:2mm 0}.metadata>div{display:grid;grid-template-columns:28mm 4mm minmax(45mm,1fr);gap:1mm}.metadata strong{font-weight:normal;overflow-wrap:anywhere}.recipient{margin:3mm 0}.recipient p{margin:1mm 0}.recipient strong{display:block}table{width:100%;border-collapse:collapse;margin:2mm 0}th{text-align:left;width:42mm;font-weight:normal}td:nth-child(2){width:5mm}td,th{vertical-align:top;padding:.6mm}td:last-child{overflow-wrap:anywhere}.signers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8mm;break-inside:avoid;text-align:center}.signers section:last-child:nth-child(odd){grid-column:1/-1;justify-self:center}.signers-single{grid-template-columns:minmax(0,1fr);justify-items:end}.signers-single section{width:65mm;max-width:100%}.signers .signature-official{grid-column:1/-1;justify-self:end;width:65mm;max-width:100%}.space{height:27mm}.studio-spacer{min-height:4mm;break-inside:avoid}footer{font-size:8pt;border-top:1px solid;margin-top:4mm;padding-top:2mm}tr{break-inside:avoid}@media print{article{padding:0;min-height:0}}</style></head><body><article>'+html+'</article></body></html>';
}
export function stripEmptyStudioAttachmentRows(html:string,lampiran?:unknown):string{
  if(valueToString(lampiran).trim())return html;
  return html.replace(/<div\b(?=[^>]*data-metadata-key=["']lampiran["'])(?=[^>]*data-hide-empty=["']true["'])[^>]*>[\s\S]*?<\/div>/gi,row=>{
    const text=row.replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').trim().replace(/^lampiran\s*:\s*/i,'').trim();
    return !text||/^[-—]+$/.test(text)||/\[BELUM DIISI:\s*LAMPIRAN\]/i.test(text)?'':row;
  });
}
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const array=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==='string'?v:'';
/** Import legacy structured configuration into a NEW local draft. Never overwrite an issued version. */
export function importLegacyConfig(config:unknown):StudioDocument{
  const root=record(config),editor=record(root.editor),layout=record(editor.layout??root.layout??root),content=record(editor.content??root.content),meta=record(editor.meta??root.meta);
  const doc=createStudioDocument();doc.name=str(meta.nama_templat);doc.code=str(meta.kode_templat);doc.classification=str(meta.kode_klasifikasi);
  const fields:StudioField[]=[];const seen=new Set<string>();
  const ingest=(values:unknown[],source:StudioField['source'])=>{for(const raw of values){const f=record(raw),key=str(f.key),type=str(f.type) as StudioFieldType;if(!key||seen.has(key))continue;seen.add(key);fields.push({id:str(f.id)||id(),key,label:str(f.label)||key,category:str(f.category)||'Lainnya',type:types.has(type)?type:'text',required:f.required===true,enabled:f.enabled!==false,order:Number.isInteger(f.order)?Number(f.order):100,options:array(f.options).filter((o):o is string=>typeof o==='string'),...(f.defaultValue!==undefined?{defaultValue:f.defaultValue}:{}),...(f.validation?{validation:record(f.validation)}:{}),...(typeof f.help==='string'?{help:f.help}:{}),...(typeof f.autoFrom==='string'?{autoFrom:f.autoFrom}:{}),source});}};
  const locations=[layout,record(root.layout),root,editor,content];
  for(const location of locations)ingest(array(location.standardResidentFields),'resident');
  for(const location of locations)ingest([...array(location.customFields),...array(location.recipientFields)].filter(raw=>!systemKeys.has(str(record(raw).key))),'custom');
  doc.fields=fields;
  const blocks:StudioBlock[]=[];const add=(type:StudioBlockType,text='',label?:string,rows:StudioRow[]=[])=>blocks.push({...createStudioBlock(type),text,...(label===undefined?{}:{label}),rows});
  add('header',[layout.government,layout.district,layout.village,layout.address,layout.contact].map(str).filter(Boolean).join('\n'));add('title',str(content.heading));add('metadata','Nomor: {{nomor_surat}}');
  const paras=(v:unknown,legacy:unknown)=>{const list=array(v).filter((p):p is string=>typeof p==='string');for(const p of list.length?list:[str(legacy)])if(p.trim())add('paragraph',p);};
  paras(content.openingParagraphs,content.opening);
  const rows=(keys:unknown[],labelFor:(k:string)=>string=(k)=>k)=>keys.filter((k):k is string=>typeof k==='string').map(key=>({id:id(),key,label:fields.find(f=>f.key===key)?.label??labelFor(key),format:'plain' as const,empty:'dash' as const}));
  const legacyParties:(Record<string,unknown>&{_studioId:string})[]=array(content.partyIdentityBlocks).map(raw=>{const p=record(raw);return {...p,_studioId:str(p.id)||'party_'+id()};});if(legacyParties.length){doc.parties=legacyParties.map(p=>({id:p._studioId,label:str(p.label)||'Pihak',source:(p.source==='pemohon'?'pemohon':'isian_khusus') as StudioParty['source'],required:false,mustDifferFrom:[],fields:array(p.fields).filter((key):key is string=>typeof key==='string')}));for(const p of legacyParties){const partyId=p._studioId;const keys=array(p.fields).filter((key):key is string=>typeof key==='string').map(key=>p.source==='pemohon'?key:partyId+'_'+key);const block=createStudioBlock('identity');block.partyId=partyId;block.label=str(p.label)||'Pihak';block.rows=rows(keys,k=>k.replace(/^party_[a-z0-9]+_/,'').replace(/_/g,' '));blocks.push(block);if(str(p.connector))add('paragraph',str(p.connector));}}else if(content.showResidentData!==false&&array(content.residentFields).length){const block=createStudioBlock('identity');block.label='Identitas penduduk';block.rows=rows(array(content.residentFields),k=>k.replace(/_/g,' '));blocks.push(block);}
  paras(content.bodyParagraphs,content.bodyText);if(str(content.purpose))add('paragraph',str(content.purpose));paras(content.closingParagraphs,content.closing);
  if(layout.showSignature!==false){add('signature',str(layout.signatureLocation)+', {{tanggal_surat}}');const signers=array(layout.signatureBlocks);if(signers.length)doc.signers=signers.map(raw=>{const s=record(raw),p=legacyParties.find(x=>x.id===s.identityBlockId);return {id:str(s.id)||id(),label:str(s.label),role:str(s.jabatan),nameKey:p?(p.source==='pemohon'?'nama_penduduk':p.id+'_nama_penduduk'):str(s.nameToken)||(s.sumber==='pemohon'?'nama_penduduk':'nama_kepala_desa')};});}
  if(content.showCopies===true)add('copies',array(content.copyRecipients).map(str).join('\n'));add('footer','DOKUMEN RESMI – '+str(layout.village));doc.blocks=blocks;
  const notes:string[]=[];const referenced=new Set<string>();
  for(const block of blocks){for(const match of block.text.matchAll(tokenPattern))referenced.add(match[1]);for(const row of block.rows)referenced.add(row.key);}
  for(const signer of doc.signers)referenced.add(signer.nameKey);
  for(const key of referenced){
    if(systemKeys.has(key))continue;
    const existing=fields.find(f=>f.key===key);
    if(existing){if(!existing.enabled)notes.push('Token '+key+' memiliki definisi nonaktif; periksa sebelum mengaktifkan.');continue;}
    if(!keyPattern.test(key))continue;
    fields.push({id:'custom-'+id(),key,label:key.replace(/_/g,' '),category:'Perlu verifikasi konversi',source:'custom',type:'text',required:false,enabled:false,order:Math.min(9999,1000+fields.length),options:[]});
    notes.push('Definisi asli token '+key+' tidak ditemukan. Kandidat field dibuat nonaktif; verifikasi tipe, sumber, pilihan dan kewajiban sebelum mengaktifkan.');
  }
  doc.conversionNotes=notes;return doc;
}
