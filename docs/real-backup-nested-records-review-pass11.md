# ALM ERP Pass 11 – Nested records and schema compatibility

Source: `ALM_ERP_Full_Backup_2026-12-14T20-24-37-959Z.json` (read-only)

## Results

### Subcontractors
- 3 subcontractors in MANHATTAN.
- 3 work items total.
- 3 progress stages total.
- 1 stage contains an invoice PDF Data URL; 2 stages have no invoice binary.
- Source hierarchy matches DB hierarchy: subcontractors → subcontractor_work_items → subcontractor_progress_stages.
- Parent-child UUID maps are required at all three levels. Keep each legacy ID in `legacy_id`.

### Variations and payment stages
- 3 variation records and 7 payment stages.
- All three parent variation records lack a top-level `id`. Do not invent a source legacy ID; generate deterministic migration-only IDs in a separate manifest using project legacy ID, array index and stable content hash.
- Payment stage IDs exist as `stageId` and map to `legacy_stage_id`.
- Monetary values include formatted strings (e.g. `20,000,000.00`), blank strings and numeric values. Parse only strict comma-grouped decimals; blanks must not silently become zero.
- One stage has a non-empty `fileId` but empty `fileData`; preserve the legacy file ID and flag the missing binary.
- Do not assume `receivedValue`, `paymentReceived` and `payableAmount` are interchangeable. Preserve source values and reconcile before mapping.

### Weekly reports
- 3 weekly reports (weeks 1–3).
- Week 2 has `hse: null`, `reviewApproval: null` and `progressPhotos: null`; DB JSONB columns are NOT NULL. Controlled DB normalization is required: preserve source nulls in audit/source JSON, map hse/review_approval to `{}` and progress_photos to `[]`.
- Week 1 has 2 progress photos; week 3 has 1; week 2 has none.
- Preserve weather, manpower, equipment, materials, site issues, HSE, review/approval and photo object structures as JSONB. Validate week_number > 0, dates and rain_stoppage_hours >= 0.

### Documents, drawings, BOQ and reports
- Documents: 2 metadata records, both have fileId; no embedded fileData in these records.
- Drawings: 3 metadata records; 1 has file metadata and fileId, 2 have blank file fields.
- BOQ: 4 records; all have embedded Data URLs.
- Reports: 1 record with embedded Data URL and fileId.
- Preserve folder IDs and verify each folder exists in the corresponding project-scoped folder array before insert. Folder IDs must not be resolved globally across projects.

### Project To-Do
- 4 records; all have legacy IDs and titles. Blank completedAt maps to null.

## Blocking conditions before import
1. Verified project UUID mapping for all five projects.
2. Deterministic migration-only parent IDs for variations with no source ID.
3. Strict money parser and financial reconciliation report for payments and variation stages.
4. Explicit null-to-JSONB defaults while retaining source nulls in audit output.
5. Verified folder existence and parent-child integrity per module.
6. File manifest with MIME, byte size, SHA-256, original source path and proposed storage path; missing IndexedDB binaries remain unresolved.
7. No production writes until staging test or isolated transaction plan is approved.

## Safety
Read-only inspection only. No Supabase data, policies, Storage objects, application HTML or production resources were modified.
