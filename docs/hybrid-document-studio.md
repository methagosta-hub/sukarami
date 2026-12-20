# BUDES Hybrid Document Studio — development preview

This branch adds an isolated, role-gated studio alongside the existing Master Template Surat editor. It is **not** a production migration or a replacement editor yet.

## Entry point

`/perangkat/templat-surat/studio` is accessible to the same three editor roles as the legacy page. The existing page links to Studio; all legacy behavior remains available. Drafts are browser-local, scoped by village and user. The official ClassificationPicker is reused with scoped favorite data; only its existing favorite toggle can write to Supabase, never a template or service. Do not enter real population data in simulation or shared workstations. Draft data is configuration, not a citizen application. Export JSON for recovery. The export carries a review-only version envelope and both legacy registry paths; it explicitly disallows persistence and publication. Five synthetic presets include sample values and no real citizen data.

## Integration contract

The published version remains authoritative. A future server-side compiler must emit compatible `isi_templat` HTML with simple `{{snake_case}}` tokens, and project the registry into `konfigurasi_tampilan.editor.layout.customFields`, `recipientFields` and `standardResidentFields`, including legacy top-level mirrors. Existing field objects require stable keys, `custom-` IDs for form-only custom fields, input types, enabled/required flags, order and choices. Field order must remain independent of block order.

The existing service RPCs and trigger chain consume this contract; no new public citizen lookup is authorized. Reuse `portal_katalog_layanan`, `portal_kirim_permohonan`, existing version pins and multi-template relations. Do not introduce arbitrary HTML, token expressions, or new privileged access. Renderer-only formatting must not add questions or overwrite raw answers; verify reserved tokens against database sync logic.

## Release gates (not completed by this preview)

- Atomic server-side save of unpublished V2 drafts under normal authenticated RLS; protect existing masters and lock version allocation. Reject legacy editing of V2 versions both server-side and client-side, including stale tabs. Do not change published master metadata during draft save.
- Test isolated Supabase database migrations and the trigger behavior on saves/publishes; compare form schema before/after. Preserve historical versions, submitted application answers, issued PDF and identifiers.
- Validate merged field definitions across all required and optional linked documents; fail on semantic/type/choice conflicts, and distinguish fields with same labels but different identities. Never silently deduplicate people by label.
- Reuse the implemented official classification picker, and integrate the existing template library and version history in the persisted workflow; maintain original access policies and signing mandates. Visual signature blocks do not constitute a signature approval or TTE.
- Ensure preview, server render, PDF, QR and official numbering use equivalent output; verify optional header/number/QR/footer rules for each document type before publication.
- Regress NIK Desa, Non-NIK, applicant vs subject/other party, missing NIK, two signers, delegated official, multi-template, address metadata, required field validation, archiving/restore and old templates.
- Use synthetic data only for five representative document fixtures: death certificate (subject/event/reporter), domicile (parent/child/school/distance), SKTM (parent/child/education/desil), income statement (optional official chrome, two signatures), business certificate.
- Production deployment and migration require a separate verified release. No migration or live publishing is included in this preview.

## Tests

Run `node --test tests/document-studio*.test.mjs` with Node 22+ and TypeScript stripping enabled. These deterministic tests cover block order, field projection, invalid tokens, escaped preview, legacy draft import, five presets, income signatures, and cross-template conflict detection. They do not exercise database triggers or final PDF rendering.
