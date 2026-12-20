export default function ServiceManagementLoading() {
  return (
    <main className="bj-page bj-page--service-studio" aria-busy="true" aria-label="Memuat studio pelayanan">
      <header className="bj-page-title"><div><span className="bj-eyebrow">STANDAR PELAYANAN &amp; SPM</span><h1>Service Management Studio</h1><p>Memuat konfigurasi pelayanan…</p></div></header>
      <section className="bj-service-studio bj-service-studio--loading">
        <aside className="bj-panel"><div className="bj-service-studio__skeleton bj-service-studio__skeleton--heading" /><div className="bj-service-studio__skeleton bj-service-studio__skeleton--search" />{Array.from({ length: 5 }, (_, index) => <div className="bj-service-studio__skeleton bj-service-studio__skeleton--row" key={index} />)}</aside>
        <article className="bj-panel"><div className="bj-service-studio__skeleton bj-service-studio__skeleton--title" /><div className="bj-service-studio__skeleton bj-service-studio__skeleton--tabs" /><div className="bj-service-studio__skeleton bj-service-studio__skeleton--block" /></article>
      </section>
    </main>
  );
}
