import {test} from "node:test";
import assert from "node:assert/strict";
import {kind,displayAnswer,normalizeService,validateAnswers} from "../src/lib/service-contract.ts";

function question(type) {
  return {nama_kolom:"q", label_kolom:"Pertanyaan",wajib_diisi:true,tipe_input:"teks",
    aturan_validasi:{template_type:type,min:1,max:10},pilihan:["A","B"]};
}
for (const [type,ok,invalid] of [
  ["date","2026-12-13",["ok","2026-02-29","2026-13-01","13/12/2026"]],
  ["time","08:00",["24:00","08:60","8:00","ok"]],
  ["number",5,["abc",-1,11]],
  ["radio_check","A",[["A"],"C"]],
  ["checkbox_group",["A","B"],[[],["C"],"A"]],
  ["scroll_select","B",["X"]],
  ["textarea","teks",[""]],
  ["address",{alamat_wilayah:{province_code:"1",regency_code:"2",district_code:"3",village_code:"4"}},["ok",{}]],
]) {
  test(type+" preserves catalog semantics",()=>{
    const raw=question(type);
    const normalized=normalizeService({kolom_formulir:[raw]}).kolom_formulir[0];
    assert.equal(kind(raw),kind(normalized));
    for(const f of [raw,normalized]){
      assert.equal(validateAnswers([f],{q:ok}),"");
      for(const val of invalid) assert.ok(validateAnswers([f],{q:val}));
    }
  });
}
test("display date and share one private requirement",()=>{
  assert.equal(displayAnswer("2026-12-13"),"13/12/2026");
  const f={...question("upload"),petunjuk:"{{q}}"};
  const service=normalizeService({kolom_formulir:[f],persyaratan:[{id:"r",nama_persyaratan:f.label_kolom,wajib:false}]});
  assert.equal(service.kolom_formulir[0].aturan_validasi.persyaratan_id,"r");
  assert.equal(service.kolom_formulir[0].petunjuk,null);
  assert.equal(service.persyaratan.length,1);
  assert.equal(service.persyaratan[0].wajib,true);
});
