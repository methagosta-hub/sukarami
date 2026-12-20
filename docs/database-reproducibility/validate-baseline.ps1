param(
  [Parameter(Mandatory = $true)]
  [string] $ConnectionString
)

$ErrorActionPreference = 'Stop'

if ($ConnectionString -notmatch '^postgres(ql)?://') {
  throw 'ConnectionString must be a PostgreSQL URL.'
}
$uri = [Uri]$ConnectionString
if ($uri.Host -notin @('localhost', '127.0.0.1', '::1')) {
  throw "Refusing validation against non-local database host '$($uri.Host)'."
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) { throw 'psql is required for read-only baseline validation.' }

$sql = @'
select jsonb_build_object(
  'server_version', current_setting('server_version'),
  'schemas', (select jsonb_agg(nspname order by nspname) from pg_namespace where nspname in ('public','private')),
  'required_relations', (select jsonb_agg(required_name order by required_name) from (values
    ('public.desa'), ('public.jenis_layanan'), ('public.kolom_formulir_layanan'),
    ('public.persyaratan_layanan'), ('public.alur_penandatanganan_surat'),
    ('private.urutan_nomor_surat_bulanan')
  ) required(required_name) where to_regclass(required_name) is not null),
  'missing_relations', (select jsonb_agg(required_name order by required_name) from (values
    ('public.desa'), ('public.jenis_layanan'), ('public.kolom_formulir_layanan'),
    ('public.persyaratan_layanan'), ('public.alur_penandatanganan_surat'),
    ('private.urutan_nomor_surat_bulanan')
  ) required(required_name) where to_regclass(required_name) is null),
  'rls_disabled', (select jsonb_agg(n.nspname || '.' || c.relname order by n.nspname,c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('public','private') and c.relkind in ('r','p') and not c.relrowsecurity),
  'extensions', (select jsonb_agg(extname order by extname) from pg_extension)
);
'@

$result = & $psql.Source $ConnectionString -X -v ON_ERROR_STOP=1 -Atc $sql
if ($LASTEXITCODE -ne 0) { throw 'Read-only psql validation failed.' }
$report = $result | ConvertFrom-Json
if ($report.missing_relations.Count -gt 0) {
  throw "Baseline validation failed; required relations are missing: $($report.missing_relations -join ', ')"
}
if ($report.rls_disabled.Count -gt 0) {
  throw "Baseline validation failed; RLS is disabled on: $($report.rls_disabled -join ', ')"
}
$report | ConvertTo-Json -Depth 8
