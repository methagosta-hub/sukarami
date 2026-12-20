import test from 'node:test';
import assert from 'node:assert/strict';
import {createStudioDocument,createStudioBlock,moveStudioBlock,validateStudioDocument,renderStudioHtml,projectLegacyFields,importLegacyConfig} from '../src/lib/perangkat/document-studio.ts';
const field={id:'test',key:'penghasilan',label:'Penghasilan',category:'Ekonomi',type:'number',required:true,enabled:true,order:10,options:[],source:'custom'};
function fixture(){const doc=createStudioDocument();doc.name='Penghasilan';doc.code='SKP';doc.classification='400';doc.fields=[field];doc.blocks=[{...createStudioBlock('title'),text:'PENGHASILAN'}, {...createStudioBlock('table'),rows:[{id:'r',label:'Nominal',key:'penghasilan',format:'currency',empty:'dash'}]}, {...createStudioBlock('paragraph'),text:'Nominal {{penghasilan}}'}];return doc;}
test('layout order does not change field order and legacy projection uses contract',()=>{const d=fixture();const moved=moveStudioBlock(d,d.blocks[2].id,-2);assert.equal(moved.blocks[0].id,d.blocks[2].id);assert.deepEqual(projectLegacyFields(moved),projectLegacyFields(d));assert.equal(projectLegacyFields(d).customFields[0].id,'custom-test');});
test('checks conflicting keys and unknown tokens',()=>{const d=fixture();assert.equal(validateStudioDocument(d).length,0);d.fields=[field,{...field,id:'other'}];d.blocks[2].text='{{unknown}}';const issues=validateStudioDocument(d);assert(issues.some(i=>i.message.includes('duplikat')));assert(issues.some(i=>i.fieldKey==='unknown'));});
test('preview escapes malicious content and renders currencies from one answer',()=>{const d=fixture();d.blocks[0].text='<script>alert(1)</script>';const html=renderStudioHtml(d,{penghasilan:2500000});assert(!html.includes('<script>'));assert(html.includes('&lt;script&gt;'));assert(html.includes('2.500.000'));assert(html.includes('2500000'));assert(renderStudioHtml(d).includes('{{penghasilan}}'));});
test('legacy import retains both field metadata and party identity positions',()=>{const d=importLegacyConfig({editor:{layout:{customFields:[field],recipientFields:[field],showSignature:false},content:{heading:'Contoh',partyIdentityBlocks:[{id:'party_test',label:'Pihak A',source:'pihak_lain',fields:['nama_penduduk'],connector:'Penghubung'}]}}});assert.equal(d.fields.length,2);assert.equal(d.fields.find(f=>f.key==="party_test_nama_penduduk").enabled,false);assert.equal(d.fields.find(f=>f.key==="penghasilan").type,"number");assert(d.blocks.find(b=>b.type==='identity').rows[0].key==='party_test_nama_penduduk');assert(!d.blocks.some(b=>b.type==='signature'));});

import { STUDIO_PRESETS } from '../src/lib/perangkat/document-studio-presets.ts';
test('five synthetic examples have no missing or conflicting field keys',()=>{
  assert.equal(STUDIO_PRESETS.length,5);
  for(const preset of STUDIO_PRESETS){const doc=preset.create();assert.deepEqual(validateStudioDocument(doc).filter(x=>x.severity==='error'),[],preset.key);}
});
test('death document can place event data between identities; form order remains independent',()=>{
  const death=STUDIO_PRESETS.find(p=>p.key==='death').create();
  const almarhum=death.blocks.findIndex(b=>b.label==='Identitas almarhum/almarhumah');
  const event=death.blocks.findIndex(b=>b.label==='Peristiwa kematian');
  const reporter=death.blocks.findIndex(b=>b.label==='Identitas pelapor');
  assert(almarhum<event&&event<reporter);
  assert(death.fields.find(f=>f.key==='nama_lengkap').order<death.fields.find(f=>f.key==='party_almarhum_nama_almarhum').order);
  assert.equal(death.fields.find(f=>f.key==='party_almarhum_nik_almarhum').required,false);
  assert.deepEqual(projectLegacyFields(moveStudioBlock(death,death.blocks[event].id,-1)),projectLegacyFields(death));
});
test('income statement has two signers, no header or official metadata, and currency preview',()=>{
  const preset=STUDIO_PRESETS.find(p=>p.key==='parent-income');const doc=preset.create();
  assert.equal(doc.signers.length,2);
  assert(!doc.blocks.some(b=>b.type==='header'||b.type==='metadata'));
  assert(renderStudioHtml(doc,preset.sampleValues).includes('2.500.000'));
});
