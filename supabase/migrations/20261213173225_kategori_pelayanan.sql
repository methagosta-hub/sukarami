begin;
create table public.kategori_pelayanan (
 id uuid primary key default gen_random_uuid(),
 desa_id uuid not null references public.desa(id),
 nama text not null check (nama=btrim(nama) and length(nama) between 1 and 80),
 prefix text not null check (prefix ~ '^[A-Z]{1,12}$'),
 ikon text not null default '◆' check (length(ikon) between 1 and 8),
 warna text not null default '#315f58' check (warna ~ '^#[0-9a-fA-F]{6}$'),
 urutan integer not null default 0 check (urutan>=0),
 aktif boolean not null default true,
 penampung_legacy boolean not null default false,
 nomor_terakhir bigint not null default 0,
 unique(desa_id,id), unique(desa_id,prefix)
);
create unique index kategori_pelayanan_nama on public.kategori_pelayanan(desa_id,lower(nama));
alter table public.kategori_pelayanan enable row level security;
revoke all on public.kategori_pelayanan from public, anon, authenticated;
grant select, insert(desa_id,nama,prefix,ikon,warna,urutan,aktif), update(nama,prefix,ikon,warna,urutan,aktif) on public.kategori_pelayanan to authenticated;
create policy kategori_baca on public.kategori_pelayanan for select to authenticated using
(private.has_active_village_role(desa_id,array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']));
create policy kategori_tambah on public.kategori_pelayanan for insert to authenticated with check
(private.has_active_village_role(desa_id,array['administrator_platform']));
create policy kategori_ubah on public.kategori_pelayanan for update to authenticated using
(private.has_active_village_role(desa_id,array['administrator_platform']));
create function private.seed_kategori_pelayanan(village uuid) returns void language sql security definer set search_path='' as $$
 insert into public.kategori_pelayanan(desa_id,nama,prefix,urutan,penampung_legacy)
 select village,nama,prefix,urutan,prefix='LNY' from (values
 ('Umum','UM',1),
 ('Kependudukan','KPD',2),
 ('Domisili dan Kepindahan','DOM',3),
 ('Kelahiran dan Kematian','KKM',4),
 ('Sosial dan Kesejahteraan','SOS',5),
 ('Pendidikan','PDK',6),
 ('Kesehatan','KES',7),
 ('Perkawinan dan Keluarga','PKK',8),
 ('Ekonomi dan Usaha','EKU',9),
 ('Pertanahan dan Bangunan','PTB',10),
 ('Pertanian dan Perkebunan','PTP',11),
 ('Peternakan dan Perikanan','PPI',12),
 ('Ketenagakerjaan','KTK',13),
 ('Keamanan dan Ketertiban','KAM',14),
 ('Keagamaan','AGM',15),
 ('Organisasi dan Kelembagaan','ORG',16),
 ('Infrastruktur dan Lingkungan','INF',17),
 ('Hukum dan Pernyataan','HKM',18),
 ('Pemerintahan dan Administrasi','PEM',19),
 ('Rekomendasi dan Perizinan','REK',20),
 ('Lainnya','LNY',21)
 ) defaults(nama,prefix,urutan);
$$;
revoke all on function private.seed_kategori_pelayanan(uuid) from public,anon,authenticated;
select private.seed_kategori_pelayanan(id) from public.desa;
create function private.seed_kategori_desa_baru() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.seed_kategori_pelayanan(new.id); return new; end $$;
create trigger seed_kategori after insert on public.desa for each row execute function private.seed_kategori_desa_baru();
create trigger audit_kategori_insert after insert on public.kategori_pelayanan for each row when (auth.uid() is not null) execute function private.audit_administrasi_row();
create trigger audit_kategori_update after update of nama,prefix,ikon,warna,urutan,aktif on public.kategori_pelayanan for each row execute function private.audit_administrasi_row();

alter table public.jenis_layanan add column kategori_id uuid, add column judul_singkat text,
 add constraint jenis_layanan_kategori_fk foreign key(desa_id,kategori_id) references public.kategori_pelayanan(desa_id,id);
update public.jenis_layanan j set kategori_id=k.id from public.kategori_pelayanan k
 where j.desa_id=k.desa_id and lower(trim(replace(j.kelompok_layanan,'_',' ')))=lower(k.nama);
-- Reserve historical suffixes already bearing a default prefix.
update public.kategori_pelayanan k set nomor_terakhir=coalesce((
 select max(substring(j.kode_layanan from '([0-9]+)$')::bigint) from public.jenis_layanan j
 where j.desa_id=k.desa_id and j.kode_layanan ~ ('^'||k.prefix||'-[A-Z0-9]+-[0-9]{1,18}$')
),0);
-- Trusted template RPCs retain their explicit-code insert path.
create function private.periksa_input_identitas() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user in ('authenticated','anon') and new.kategori_id is null then
   raise exception 'Pilih kategori pelayanan.';
 end if;
 return new;
end $$;
create trigger cek_input_identitas before insert on public.jenis_layanan for each row execute function private.periksa_input_identitas();
create function private.identitas_jenis_layanan() returns trigger language plpgsql security definer set search_path='' as $$
declare cat public.kategori_pelayanan; digits text;
begin
 if tg_op='UPDATE' then
   if new.kode_layanan is distinct from old.kode_layanan or new.judul_singkat is distinct from old.judul_singkat or new.desa_id<>old.desa_id then
     raise exception 'Identitas kode pelayanan telah dikunci.';
   end if;
   if new.kategori_id is not distinct from old.kategori_id then return new; end if;
   if new.kategori_id is null then raise exception 'Pilih kategori pelayanan.'; end if;
 end if;
 if new.kategori_id is null and tg_op='INSERT' and new.kode_layanan is not null then
   -- Compatibility with template publication which supplies its own identifier.
   select id into new.kategori_id from public.kategori_pelayanan where desa_id=new.desa_id and lower(nama)=lower(new.kelompok_layanan) and aktif;
   return new;
 end if;
 select * into strict cat from public.kategori_pelayanan where desa_id=new.desa_id and id=new.kategori_id and aktif for update;
 new.kelompok_layanan:=cat.nama;
 if tg_op='INSERT' then
   if new.judul_singkat is null or new.judul_singkat !~ '^[A-Z0-9]{1,24}$' then raise exception 'Judul singkat tidak valid.'; end if;
   loop
     update public.kategori_pelayanan set nomor_terakhir=nomor_terakhir+1 where id=cat.id returning nomor_terakhir::text into digits;
     new.kode_layanan:=cat.prefix||'-'||new.judul_singkat||'-'||lpad(digits,greatest(3,length(digits)),'0');
     exit when not exists(select from public.jenis_layanan where desa_id=new.desa_id and kode_layanan=new.kode_layanan);
   end loop;
 end if;
 return new;
end $$;
create trigger identitas_jenis_layanan before insert or update on public.jenis_layanan for each row execute function private.identitas_jenis_layanan();

alter function public.portal_katalog_layanan() set schema private;
revoke all on function private.portal_katalog_layanan() from public,anon,authenticated;
create function public.portal_katalog_layanan() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(item || jsonb_build_object('kelompok_layanan',k.nama,'kategori_ikon',k.ikon,'kategori_warna',k.warna)
 order by k.urutan,k.nama,j.nama_layanan,j.id),'[]'::jsonb)
 from jsonb_array_elements(private.portal_katalog_layanan()) item
 join public.jenis_layanan j on j.id=(item->>'id')::uuid
 join public.kategori_pelayanan k on k.desa_id=j.desa_id and (k.id=j.kategori_id or (j.kategori_id is null and k.penampung_legacy)) and k.aktif;
$$;
grant execute on function public.portal_katalog_layanan() to anon,authenticated;
notify pgrst,'reload schema';
commit;
