# ALM ERP — Persistence Inventory (Pass 3: Files, Folders, Remaining Modules)

Branch: `supabase-integration`  
Source inspected: `index.html` at SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`.  
Mode: GitHub source inspection only. No runtime, SQL, Storage, or production changes.

## 1. Verified file and folder mappings

### Documents
- Parent metadata array: `project.documents[]`.
- Folder array: `project.documentsFolders[]`; root folder uses literal ID `root`; children have IDs prefixed `document_folder_`, `name`, and `parentId`.
- Document metadata confirmed in upload handler: `id`, `folderId`, `title`, `fileName`, `fileType`, `uploadedBy`, `date`, `fileId`, `createdAt`.
- Blob database: `ALM_Documents_Files`, object store `files`, keyPath `id`.
- File replacement creates a new fileId, updates metadata, and then attempts cleanup of the old blob. Delete checks whether another project document still references the same fileId before deleting the blob.
- Folder deletion gathers descendant folders, removes documents in those folders, persists metadata, and then cleans up unreferenced files. This is a multi-step operation; cloud implementation needs transactional metadata handling plus safe orphan cleanup.

### Drawings
- Parent metadata array: `project.drawings[]`; folder array: `project.drawingsFolders[]`.
- Root folder uses literal ID `root`; drawing IDs are `drawing_<timestamp>`.
- Drawing metadata confirmed: `id`, `folderId`, `drawingNo`, `title`, `discipline`, `revision`, `date`, `notes`, `fileName`, `fileType`, `fileData`, `createdAt`; file replacement also assigns `fileId`.
- Dedicated legacy key: `localStorage.alm_drawings` (in addition to the project-side drawings collection observed in the module handlers). This duplicate persistence path must be reconciled before a cloud adapter is designed; do not assume both are independent canonical datasets.
- Blob database: `ALM_Drawings_Files`, object store `files`; record shape confirmed as `{id:fileId, name:file.name, type:file.type || application/octet-stream, blob:file}`.
- Drawing deletion checks whether another project's drawing still references the fileId before deleting the blob.

### Reports
- Metadata array: `project.reports[]`; folder array: `project.reportsFolders[]`.
- Root folder uses literal ID `root`, name `Reports`, `parentId:null`, and a legacy `files:[]` property.
- Blob database: `ALM_Reports_Files`, object store `files`, created without a keyPath.
- Save helper writes `store.put(file, fileId)`; therefore the IndexedDB primary key is the explicit second argument, not a property inside the stored File value.
- Get/delete helpers use that same external key. A generic adapter assuming `{id, blob}` records or keyPath `id` would be incorrect.
- Exact report metadata upload object and all report CRUD/file references still need extraction.

### Variation PDFs
- Blob database: `ALM_Variation_Files`, object store `files`, keyPath `id`.
- Saved record includes `id:fileId` and the PDF blob metadata/content; stage metadata stores `fileId` and related filename/type fields.
- Keep this separate from Documents/Drawings/Reports/Tenders file adapters; key configuration and record shape differ.

### BOQ
- Metadata array: `project.boqs[]`; folders: `project.boqFolders[]`.
- Folder root uses `id:"root"`, `name:"BOQ"`, `parentId:null`; child IDs are `boq_folder_<timestamp>`.
- BOQ upload uses FileReader and stores the file as a data URL directly in the project object: `fileName`, `fileType`, `fileData`, `uploadedBy:"Project Manager"`, `date`, `folderId`.
- No separate BOQ IndexedDB file store was found in the inspected handler. Moving BOQ to Supabase Storage requires extracting data URLs into binary blobs and verifying checksums before changing metadata references.

## 2. Other persistence and integrity observations

### Weekly reports
- `project.weeklyReports[]` is initialized by `ensureWeeklyReports`.
- Separate archive configuration object: `project.weeklyReportsArchive = {goLiveDate, googleDriveUrl}`.
- Save handler updates or appends a report object and calls `persist()`.
- The report record includes generated timestamps; its full JSON section shape is still to be validated against real saved examples.

### Equipment and manpower
- Equipment objects are nested under `project.equipment[]`; fields and DB mapping are detailed in Pass 2.
- Manpower deployment records are nested under `project.manpowerRecords[]`; fields and DB mapping are detailed in Pass 2.
- Weekly report manpower/equipment deployment snapshots are embedded in each weekly report and are not interchangeable with the live equipment/manpower registers.

### Project-wide persistence implications
- Document, drawing, report, BOQ, weekly report, payment, variation, equipment, manpower, and subcontractor actions mutate project objects and call global `persist()`.
- A cloud implementation must prevent stale whole-project snapshots from overwriting changes made by another module or user. Module-level relational repositories need a controlled hydration/serialization boundary, not a direct replacement of `persist()` with one database write.

## 3. Migration files: complete presence check on this branch

All seven authorization migration files were fetched successfully from `supabase-integration`:

1. `20261212000100_create_authorization_catalogue.sql`
2. `20261212000200_create_project_access_and_user_grants.sql`
3. `20261212000300_add_management_identity_columns.sql`
4. `20261212000400_create_audit_log.sql`
5. `20261212000500_create_authorization_helpers.sql`
6. `20261212000600_seed_confirmed_full_access_permissions.sql`
7. `20261212000700_replace_broad_rls_policies.sql`

The first five describe additive/schema/helper preparation; files 006 and 007 are explicitly marked draft/isolated testing only. File 007 replaces broad policies and must not be run on production without reviewed staging tests and explicit approval. Presence on GitHub is not evidence of execution; the live migration history was previously read as empty.

## 4. Remaining blockers — no code integration yet

- Extract complete project todos object schema and CRUD handlers.
- Extract all tender folder/document/file record shapes and exact IndexedDB `ALM_Tenders_Files` record schema; confirm tender data persistence and all `fileId` references.
- Extract all management task/meeting/instruction/recipient shapes and the exact notification preference key.
- Enumerate all `localStorage.setItem` / `removeItem` keys, all `persist()` call sites, and every fileId reference across the full source.
- Compare all 28 live public table columns, types, nullability, defaults, checks, unique constraints, and FKs against every object shape. Previous inventory established table names and major FK patterns but not a complete column-by-column matrix.
- Establish the no-cost isolated test plan and authoritative browser backup verification.

## 5. Safety boundary

No source application code was changed, no migration was executed, no live Supabase rows or policies were modified, and no Storage objects were uploaded/deleted. This pass documents confirmed source behavior and unresolved work only.
