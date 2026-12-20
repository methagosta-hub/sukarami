import { registerHooks } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

// Match Next's bundler resolution for this dependency-free TypeScript test.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './document-studio') return nextResolve(specifier + '.ts', context);
    return nextResolve(specifier, context);
  },
});
const { createStudioDocument, createStudioBlock } = await import('../src/lib/perangkat/document-studio.ts');
const { buildStudioDraftEnvelope, findStudioFieldConflicts } = await import('../src/lib/perangkat/document-studio-adapter.ts');
const field = {
  id:'custom-school', key:'school', label:'Sekolah', category:'Pendidikan',
  type:'scroll_select', required:true, enabled:true, order:100,
  options:['A','B'], source:'custom',
};
function document(code, fields) {
  return { ...createStudioDocument(), name:code, code, classification:'400', fields,
    blocks:[{...createStudioBlock('title'),text:'SURAT'}, {...createStudioBlock('paragraph'),text:'Sekolah {{school}}'}] };
}
test('compatible fields are deduplicated semantically; unrelated order and labels are ignored',()=>{
  const a=document('A',[field]);
  const b=document('B',[{...field,order:999,label:'Sekolah tujuan',category:'Lain'}]);
  assert.deepEqual(findStudioFieldConflicts([a,b]),[]);
});
test('same key with conflicting options, input type, required status or source is rejected',()=>{
  const a=document('A',[field]);
  const b=document('B',[{...field,type:'text',required:false,options:[],source:'resident'}]);
  const c=findStudioFieldConflicts([a,b]);
  assert.equal(c.length,1);
  assert.deepEqual(c[0].differences,['source','type','required','options']);
  assert.equal(buildStudioDraftEnvelope(a,[b]).eligibility.validStructure,false);
});
test('disabled conflicting fields are not considered',()=>{
  const a=document('A',[field]);
  const b=document('B',[{...field,enabled:false,type:'number'}]);
  assert.deepEqual(findStudioFieldConflicts([a,b]),[]);
});
test('export carries draft-only HTML, both registry paths, and no publish or persistence authority',()=>{
  const a=document('A',[field]);
  const envelope=buildStudioDraftEnvelope(a);
  assert.equal(envelope.schemaVersion,2);
  assert.equal(envelope.versionDraft.diterbitkan,false);
  assert.equal(envelope.eligibility.status,'DRAFT_REVIEW_ONLY');
  assert.equal(envelope.eligibility.mayPublish,false);
  assert.equal(envelope.eligibility.mayPersistToDatabase,false);
  assert.equal(envelope.versionDraft.konfigurasi_tampilan.schemaVersion,2);
  assert.deepEqual(envelope.versionDraft.konfigurasi_tampilan.editor.layout.recipientFields,envelope.legacyProjection.customFields);
  assert.match(envelope.versionDraft.isi_templat,/\{\{school\}\}/);
});
