# ALM ERP — Persistence Inventory (Pass 2: Operational Modules)

Branch: `supabase-integration`  
Source: `index.html`, blob SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`.  
Read-only source inspection. No runtime edits or database writes.

## 1. Confirmed module object shapes and save behavior

### Equipment
Browser location: `project.equipment[]`; create/update/delete handlers call project-wide `persist()`.
Fields created by `saveEquipment`:
- `id` (user-entered equipment code), `name`, `type`, `brandModel`, `ownership`, `location`
- `status`, `mobilizationDate`, `deploymentStatus`, `demobilizationDate`, `notes`, `createdAt`

Database target: `equipment` has UUID `id`, `legacy_equipment_id`, UUID `project_id`, `name`, `type`, `brand_model`, `ownership`, `location`, `status`, `mobilization_date`, `deployment_status`, `demobilization_date`, `notes`, `created_by`, timestamps.

Important mapping issue: the browser's `id` is a human-readable equipment identifier, not the database UUID. Preserve it in `legacy_equipment_id`; use generated UUID for database PK. The update handler inspected assigns mobilization date but does not visibly assign demobilization date in the inspected range; verify whether this is an existing UI defect before designing round-trip serialization.

### Manpower deployments
Browser location: `project.manpowerRecords[]`; `almEnsureManpower` initializes it and calls `persist()`. Add/update/delete handlers call `persist()`.
Fields created by `almAddManpowerDeployment`:
- `id` (generated string such as `MP-...`)
- `startDate`, `endDate`, `workStage`, `scope`, `type`, `trade`, `company`, `manpower`, `remarks`

Database target: `manpower_records` fields include `legacy_id`, `project_id`, `start_date`, `end_date`, `work_stage`, `scope`, `manpower_type`, `trade`, `company`, `manpower`, `remarks`. Browser `type` maps to `manpower_type`. Preserve browser ID in `legacy_id`.

### Subcontractors, work items, progress stages
All three levels are nested in `project.subcontractors[]` and persisted through the project array:
- Subcontractor: `id` string `SUB-...`, `trade`, `name`, `contractNo`, `contactPerson`, `phone`, `contractAmount`, `startDate`, `completionDate`, `status`, `notes`, `workItems[]`.
- Work item: child of subcontractor; create/edit handler uses generated/retained item ID, `name`, `expectedQty`, `unit`, `rate`, and nested `stages[]`.
- Stage: child of work item; handler records `executedQty`, `paid`, date and invoice metadata. Invoice file is stored in the subcontractor progress-stage record and its file blob/path lifecycle needs separate full extraction.

Database hierarchy:
- `subcontractors` -> `subcontractor_work_items` -> `subcontractor_progress_stages`
- FKs: `work_items.subcontractor_id`; `stages.work_item_id`.
- Stage schema has `legacy_id`, `stage_no`, `stage_date`, `executed_qty`, `paid`, `invoice_no`, `invoice_file_name`, `invoice_file_type`, `invoice_storage_path`.

Do not flatten these nested arrays into one table. A migration needs three explicit ID maps and parent-first inserts. Browser subcontractor and work-item identifiers must be retained in their respective `legacy_id` fields.

### Weekly reports
Browser location: `project.weeklyReports[]`; `saveWeeklyReport` constructs the report, appends/updates the array, then persists the project.
The inspected save flow builds sections for manpower and equipment as well as the broader weekly report form. The live table `weekly_reports` stores:
- Scalar dates/identifiers: `legacy_id`, `project_id`, `week_number`, `report_date`, `start_date`, `end_date`, `project_manager`, `project_start_date`, `rain_stoppage_hours`, `overall_weather`, `status`.
- JSONB sections: `weather`, `work_progress`, `manpower`, `equipment`, `materials`, `site_issues`, `hse`, `review_approval`, `progress_photos`.

These JSONB sections require sample-based shape validation against actual saved report objects before any insert. Do not infer JSON structures from column names.

### Payments
Browser location: `project.payments[]`; payment update handlers and add/delete actions call project-wide `persist()`.
New row handler creates payment fields including payment number/type, contractor, invoice value, WHT, received amount, payable amount, balance/status and invoice metadata. Invoice file upload/replace/view/download/delete handlers are separate.
Database target: `payments` includes `legacy_id`, `project_id`, `payment_number`, `payment_type`, `contractor`, `invoice_value`, `wht_amount`, `payment_received`, `payable_amount`, `balance`, `payment_status`, `payment_date`, `file_name`, `file_type`, `legacy_invoice_file_data`, `storage_path`.
Preserve existing financial semantics and verify derived fields on round-trip; do not recompute or overwrite historical values during an initial read-only migration comparison.

### Variations and payment stages
Browser location: `project.variations[]`; each variation can contain nested `paymentStages[]`. Add/update/delete handlers call `persist()`. Stage PDF blobs are stored in `ALM_Variation_Files` and referenced by `fileId`.
Database target:
- `variations`: `legacy_id`, `project_id`, `variation_number`, `variation_type`, `description`, `contractor`, `submitted_value`, `wht_amount`, `payable_amount`, `status`.
- `variation_payment_stages`: `legacy_stage_id`, `variation_id`, `invoice_value`, `wht_amount`, `payable_amount`, `payment_received`, `invoice_date`, `received_date`, `file_id`, `file_name`, `file_type`, `storage_path`.
Variation/stage IDs and the file-ID-to-Storage-path mapping must be resolved before migration. Stage deletion includes file deletion logic; cloud deletion must not be enabled until reference-count behavior is replicated safely.

### BOQ
Browser location: `project.boqFolders[]` and `project.boqs[]`; all folder/file actions use project `persist()`.
- Folder root is a special browser ID `root`; child IDs use `boq_folder_<timestamp>`; folder rows contain `id`, `name`, `parentId`.
- BOQ file upload handler appends file metadata to `project.boqs[]`; the exact complete file object and IndexedDB linkage require the remaining handler range to be inspected before final mapping.
Database target: `boq_folders` and `boq_files`, with project-scoped composite folder relationship. The synthetic browser root folder must be mapped deliberately; never assume `root` is a database UUID.

### Documents
Browser location: `project.documents[]`; upload stores the blob in `ALM_Documents_Files` then appends metadata and persists project state.
Confirmed metadata fields: `id`, `folderId`, `title`, `fileName`, `fileType`, `uploadedBy`, `date`, `fileId`, `createdAt`.
Database target: `documents` plus `document_folders`; browser `fileId` maps to `legacy_file_id`, while the file blob must later be uploaded to Storage and linked by `storage_path`. Folder IDs are project-scoped.

### Drawings and Reports
Drawings use standalone `localStorage.alm_drawings` plus `ALM_Drawings_Files`; this is not simply a nested `project.drawings[]` collection. Reports use project-associated report metadata plus `ALM_Reports_Files`. Their full metadata schemas and folder operations remain to be extracted in a later pass.

## 2. High-risk integration findings

1. Many modules call a single global `persist()` after mutating nested objects. This means module writes currently serialize the project state as a whole; replacing one module's save handler with a Supabase write without a repository-wide state strategy risks losing sibling module data.
2. Browser IDs are heterogeneous: human codes, timestamp strings, random-prefixed IDs, and synthetic `root` folder IDs. None should be cast to UUID.
3. Subcontractor data is three levels deep; variations are two levels deep; weekly report sections are JSONB. Each needs explicit serializers/deserializers and deterministic ID maps.
4. File metadata and file blobs are separate. A database row is not proof that its blob has been uploaded or verified.
5. The schema's folder FKs are parent-scoped composite keys. The same legacy folder ID may exist in different projects and cannot be mapped globally.
6. The app's legacy deletion routines may delete browser files after deleting metadata. A cloud adapter must preserve the order and rollback strategy for both metadata and object storage.

## 3. Still not cleared for runtime integration

- Full object schemas for BOQ files, report files/folders, drawing metadata/folders, tender documents/folders, and payment invoice metadata.
- Full list of project nested properties and all places `persist()` is called.
- Full IndexedDB record schemas for all five stores.
- Verified full backup from the authoritative browser profile.
- A free isolated integration test target and repeatable import/export comparison.
- Complete migration file sequence and authorization test coverage.

## 4. Safety boundary

No application code was modified. No SQL migration or production write was executed. This report documents source facts and unresolved items; it is not approval to migrate or cut over.
