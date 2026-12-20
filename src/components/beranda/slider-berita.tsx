'use client'

import {useRef} from 'react'
import Link from 'next/link'
import {ArrowLeft,ArrowRight,ArrowUpRight,CalendarDays,Newspaper} from 'lucide-react'
import type {NewsItem} from '@/types/sanity'
import {sanityImage} from '@/lib/sanity'

function dateLabel(value?:string){if(!value)return 'Berita Desa';const date=new Date(value);if(Number.isNaN(date.getTime()))return 'Berita Desa';return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'}).format(date)}

export function SliderBerita({items}:{items:NewsItem[]}){
 const track=useRef<HTMLDivElement>(null)
 const move=(direction:number)=>{const el=track.current;if(!el)return;const card=el.querySelector<HTMLElement>('.news-slider__card');const gap=parseFloat(getComputedStyle(el).columnGap);el.scrollBy({left:direction*((card?.offsetWidth||340)+gap),behavior:'auto'})}
 return <div className="news-slider">
  <div className="news-slider__toolbar"><div className="news-slider__count"><span className="news-slider__live"/> {items.length} BERITA TERBARU</div><div className="news-slider__controls"><button type="button" onClick={()=>move(-1)} aria-label="Berita sebelumnya"><ArrowLeft size={18}/></button><button type="button" onClick={()=>move(1)} aria-label="Berita berikutnya"><ArrowRight size={18}/></button></div></div>
  <div className="news-slider__track" ref={track} role="region" aria-label="Cerita desa" tabIndex={0} onKeyDown={event=>{
    if(event.key==="ArrowRight" || event.key==="ArrowLeft"){
      event.preventDefault()
      move(event.key==="ArrowRight"?1:-1)
    }
  }}>
   {items.map((item,index)=>{const image=item.coverImage?sanityImage(item.coverImage,760):'';const href=item.slug?.current?`/berita/${item.slug.current}`:'#informasi';return <article className="news-slider__card" key={item._id}>
    <Link className="news-slider__media" href={href} aria-label={`Baca berita ${item.headline}`}>
     {image?<img src={image} alt={item.coverAlt||item.headline} loading={index===0?'eager':'lazy'}/>:<span className="news-slider__placeholder"><Newspaper size={38}/><small>BERITA DESA Sukarami</small></span>}
     <span className="news-slider__category">{item.category||'BERITA DESA'}</span>
    </Link>
    <div className="news-slider__body"><div className="news-slider__date"><CalendarDays size={13}/>{dateLabel(item.publishedAt)}</div><h3><Link href={href}>{item.headline}</Link></h3><p>{item.summary||'Ikuti informasi dan perkembangan terbaru dari Pemerintah Desa Sukarami.'}</p><div className="news-slider__footer"><span>{item.authorName||'Redaksi Desa'}</span><Link href={href} aria-label={`Selengkapnya: ${item.headline}`}>Baca berita <ArrowUpRight size={16}/></Link></div></div>
   </article>})}
  </div>
  <div className="news-slider__hint">Geser untuk melihat berita lainnya <span>⟶</span></div>
 </div>
}
