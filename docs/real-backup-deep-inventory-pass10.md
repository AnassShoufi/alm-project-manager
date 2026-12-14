# ALM ERP – Pass 10: Real Backup Deep Inventory

- Backup timestamp: `2026-12-14T20:24:37.937Z`
- File size: `4,988,874` bytes
- Projects: **5**
- Tenders: **1**
- IndexedDB databases exported: **0**

## 1. Project inventory

### MANHATTAN (legacy ID `1`)
- `drawings`: 3
- `documents`: 2
- `boqs`: 4
- `reports`: 1
- `tasks`: 1
- `payments`: 6
- `manpowerRecords`: 11
- `variations`: 3
- `weeklyReports`: 3
- `equipment`: 12
- `todoList`: 4
- `subcontractors`: 3
### BEVERLY (legacy ID `2`)
- `drawings`: 0
- `documents`: 0
- `boqs`: 0
- `reports`: 0
- `tasks`: 0
- `payments`: 0
- `manpowerRecords`: 0
- `variations`: 0
- `weeklyReports`: 0
- `equipment`: 0
- `todoList`: 0
- `subcontractors`: 0
### ZILCO (legacy ID `3`)
- `drawings`: 0
- `documents`: 0
- `boqs`: 0
- `reports`: 0
- `tasks`: 0
- `payments`: 0
- `manpowerRecords`: 0
- `variations`: 0
- `weeklyReports`: 0
- `equipment`: 0
- `todoList`: 0
- `subcontractors`: 0
### ATLANTIS TOWER (legacy ID `1787655886538`)
- `drawings`: 0
- `documents`: 0
- `boqs`: 0
- `reports`: 0
- `tasks`: 0
- `payments`: 0
- `manpowerRecords`: 0
- `variations`: 0
- `weeklyReports`: 0
- `equipment`: 0
- `todoList`: 0
- `subcontractors`: 0
### gjfgh (legacy ID `1797109773192`)
- `drawings`: 0
- `documents`: 0
- `boqs`: 0
- `reports`: 0
- `tasks`: 0
- `payments`: 0
- `manpowerRecords`: 0
- `variations`: 0
- `weeklyReports`: 0
- `equipment`: 0
- `todoList`: 0
- `subcontractors`: 0

## 2. Nested records and conversion notes

- Embedded Data URL assets across project objects: **11**.
- Subcontractor stage invoice Data URLs: **1**.
- Weekly report photo Data URLs: **3**.
- Subcontractor hierarchy is present: `subcontractors → workItems → stages`; stage invoice binaries must be extracted, validated and stored separately from metadata.
- Variation hierarchy is present: `variations → paymentStages`; variation records do not consistently contain a top-level `id`, while stage identifiers may exist as `stageId`.
- Payment records use both `paymentNo`/`type` and `paymentNumber`/`paymentType`; both naming forms are present and should be normalized without dropping source fields.
- Manpower records contain both `count` and `manpower`. Precedence must be explicit and disagreements flagged.
- Weekly reports contain structured weather, progress photos, manpower, equipment, materials, site issues, HSE and review/approval objects.
- Folder arrays include root folder ID `root`; parent-child folder relationships must be preserved within each project.
- Tender contains 3 folders and 1 document. The document references a file ID, but no tender IndexedDB file payload was exported.
- Management instruction backup key is a second, older snapshot (`alm_management_instructions_backup_20261010`); do not merge it automatically with active instructions.

## 3. Backup completeness
- `indexedDB` is empty. Binary objects stored in the five known IndexedDB databases are absent from this export.
- Embedded Data URLs are present in project objects and can be extracted locally, but require MIME/base64 validation, byte-size checks and SHA-256 deduplication.
- Document/drawing metadata can exist without embedded `fileData`; file IDs alone do not restore original binaries.

## 4. Required adapter work before any database import
1. Add explicit project legacy-ID → verified database UUID mapping.
2. Generate deterministic internal migration IDs for id-less variations/stages only in a separate manifest; preserve source unchanged.
3. Strictly normalize currency strings with thousands separators and reject ambiguous values.
4. Resolve `count` vs `manpower` conflicts and report mismatches.
5. Transform subcontractor, work-item and progress-stage hierarchy with parent UUID mapping.
6. Transform variation payment stages as separate child records.
7. Preserve weekly-report JSONB shapes and extract photo Data URLs into a file manifest.
8. Transform folder/document/drawing/report/BOQ metadata and retain legacy file IDs.
9. Extract and validate Data URLs locally; record SHA-256, MIME type, byte size, source path and proposed storage path.
10. Keep active and backup management instructions separate until the user confirms whether the older snapshot is needed.

## 5. Safety status
- No Supabase writes, migrations, Storage uploads, production changes, or application HTML changes were performed during this pass.
- This is an inventory/readiness report, not an import approval.
