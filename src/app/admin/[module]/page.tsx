import Link from 'next/link'
import {notFound} from 'next/navigation'
import {sanityClient} from '@/lib/sanity'
import {cmsModules} from '@/lib/cms-fields'
import {CmsEditor} from './editor'
import {CmsList} from './cms-list'
export const dynamic='force-dynamic'
export default async function CmsModulePage({params,searchParams}:{params:Promise<{module:string}>;searchParams:Promise<{id?:string;new?:string}>}){
 const {module}=await params;const query=await searchParams;const config=cmsModules.find(m=>m.slug===module);if(!config)notFound()
 let docs:Record<string,unknown>[]=[];let initial:Record<string,unknown>|null=null;let error=''
 try{if(query.id){initial=await sanityClient.getDocument(query.id) as Record<string,unknown>|null}else if('single' in config&&config.single){initial=await sanityClient.fetch(`*[_type==$type] | order(_updatedAt desc)[0]`,{type:config.type}) as Record<string,unknown>|null}else{docs=await sanityClient.fetch(`*[_type==$type] | order(_updatedAt desc)[0...100]{_id,_updatedAt,...}`,{type:config.type})}}catch(e){error=e instanceof Error?e.message:'Data belum dapat dimuat.'}
 const editing=Boolean(query.id||query.new==='1'||('single' in config&&config.single))
 return <main className="cms-dashboard cms-module-page"><div className="cms-dashboard__topline"><div className="cms-dashboard__topline-inner"><span><span className="cms-dashboard__live-dot"/> CONTENT MANAGEMENT</span><Link href="/admin">← Dashboard utama</Link></div></div><div className="cms-dashboard__container cms-module-container"><div className="cms-module-heading"><div><span className="cms-dashboard__eyebrow">PENGELOLAAN KONTEN</span><h1>{config.title}</h1><p>{config.description}</p></div>{!editing&&<Link className="cms-dashboard__primary" href={`/admin/${module}?new=1`}>+ Tambah {config.singular}</Link>}</div>{error&&<div className="cms-module-alert">Gagal mengambil data: {error}</div>}{editing?<CmsEditor config={config as never} initial={initial} documentId={query.id||(typeof initial?._id==='string'?initial._id:null)}/>:<CmsList module={module} type={config.type} title={config.title} singular={config.singular} titleField={config.titleField} initialDocs={docs as never[]}/>}<div className="cms-module-bottom"><Link href="/admin">← Kembali ke dashboard</Link><a href="https://bandar-jaya-admin.sanity.studio/" target="_blank" rel="noreferrer">Buka Sanity Studio ↗</a></div></div></main>
}
