import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Silakan masuk untuk melanjutkan." }, { status: 401 });
  }
  const { data, error } = await supabase.rpc("portal_identitas_saya");
  if (error) {
    console.error("[portal-profil]", error.message);
    return NextResponse.json({ error: "Identitas akun belum dapat diperiksa." }, { status: 503 });
  }
  if(data?.penduduk){
    const serviceId=new URL(request.url).searchParams.get("serviceId");
    const catalog=serviceId?await supabase.rpc("portal_katalog_layanan"):null;
    const service=Array.isArray(catalog?.data)&&catalog.data.find((s:{id:string})=>s.id===serviceId);
    const enabled=new Set((service?.field_kependudukan??[]).filter((f:{enabled:boolean})=>f.enabled).map((f:{key:string})=>f.key));
    for(const key of ["nomor_telepon","email","tanggal_pindah","tanggal_meninggal"]){
      if(!enabled.has(key))delete data.penduduk[key];
    }
  }
  return NextResponse.json({ identitas: data },{headers:{"Cache-Control":"private, no-store"}});
}
