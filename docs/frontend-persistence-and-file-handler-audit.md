# ALM ERP — Frontend Persistence & File Handler Audit

**Repository:** `AnassShoufi/alm-project-manager`  
**Branch:** `alm-erp-production`  
**Inspected file:** `index.html`  
**Inspected blob SHA:** `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`  
**Audit date:** 12 December 2026  
**Scope:** Static source inspection only. No code was changed or executed in a browser.

## 1. Executive finding

The current frontend is still fundamentally browser-local. The inspected `index.html` is approximately 1.58 MB and contains:
- 51 occurrences of `localStorage`
- 27 occurrences of `indexedDB`
- 6 `FileReader` and 6 `readAsDataURL` occurrences
- No Supabase client initialization, Supabase Storage calls, signed-URL calls, or Supabase upload/download calls were found in this file.

This means the current persistence behavior cannot provide a shared, centrally persisted ERP across different users/devices. A user may see data and attachments on one browser that do not exist on another browser.

## 2. Main persistence stores

| Area | Browser store / key | Observed role | Production implication |
|---|---|---|---|
| Main project data | `localStorage["alm_projects"]` | Project portfolio and project module records | Must be migrated to PostgreSQL; local browser is currently authoritative for this dataset. |
| Tender data | Tender persistence functions; inspect exact key in implementation stage | Tender records and nested document metadata | Must be migrated to PostgreSQL under explicit tender grants. |
| Custom subcontractor trades | `localStorage["alm_subcontractor_trades"]` | User-created trade dropdown options | Decide whether this is company-wide reference data or user preference; do not silently keep it browser-local. |
| Company logo | `localStorage["alm_company_logo"]` | Data URL image | Move to Storage with controlled company branding metadata. |
| Flagship image | `FLAGSHIP_IMAGE_KEY` in localStorage | Compressed image data URL | Move to Storage; preserve the existing Anass-only UI rule but enforce authorization server-side. |
| Documents | IndexedDB database `ALM_Documents_Files`, object store `files` | Blob objects keyed by generated file ID | Move to private Storage; metadata belongs in `documents`. |
| Drawings | IndexedDB database `ALM_Drawings_Files`, object store `files` | Blob objects keyed by generated file ID | Move to private Storage; metadata belongs in `drawings`. |
| Reports | IndexedDB database `ALM_Reports_Files`, object store `files` | Blob objects keyed by file ID | Move to private Storage; metadata belongs in `report_files`. |
| Tenders | IndexedDB database `ALM_Tenders_Files`, object store `files` | Tender document blobs keyed by file ID | Move to private Storage; metadata belongs in `tender_documents`. |
| Variations | Variation file IndexedDB helper (database name defined in `getVariationFileDB`) | Stage PDF attachments | Move to private Storage; metadata belongs in `variation_payment_stages`. |
| BOQ | Nested `project.boqs[].fileData` data URL | BOQ file contents embedded in project JSON/localStorage | Separate binary file from project JSON; metadata belongs in `boq_files`. |
| Subcontractor invoices | Nested `stage.invoiceFileData` data URL | Invoice PDF embedded in project JSON/localStorage | Move binary to Storage; metadata belongs in `subcontractor_progress_stages`. |
| Payment invoices | Nested `project.payments[].fileData` / `invoiceFileData` data URL | Invoice PDF embedded in project JSON/localStorage | Move binary to Storage; metadata belongs in `payments`. |
| Weekly progress photos | Compressed JPEG data URLs in `weeklyProgressPhotosDraft` and report data | Photos are read and compressed in browser | Store objects in Storage and persist metadata/paths with the weekly report workflow. |

## 3. Handler-level findings

Line numbers refer to the inspected `index.html` blob above and may change after future edits.

### 3.1 Main project persistence
- Around line 9,473: `persist()` serializes `projects` and writes to `localStorage["alm_projects"]`.
- Initial project loading reads the same key and falls back to `defaultProjects` when no saved value exists.
- The `almSafeStorageSet` wrapper catches browser storage failures but does not provide cross-device persistence.
- **Gap:** no central database transaction, server-side actor identity, or synchronization mechanism is present in this persistence path.

### 3.2 Documents
- Around line 26,676: `window.addDocument`.
- Around line 27,249: `window.uploadDocument`.
- Around line 545,498: `getDocumentsFileDB()`.
- Around line 547,259: `saveDocumentFile()`; stores a Blob in IndexedDB with `id`, `name`, `type`, and `blob`.
- `getDocumentFile()` reads from the same browser database; `deleteDocumentFile()` deletes from it.
- **Metadata destination today:** project object arrays persisted through `alm_projects`; this is not the live `documents` table.
- **Production mapping:** `documents` row + private Storage object; preserve `project_id`, `folder_id`, document fields and creator identity.

### 3.3 Drawings
- Around line 28,732: `window.addDrawing`.
- Around line 629,839: `getDrawingsFileDB()`.
- Around line 631,560: `saveDrawingFile()`; stores Blob data in `ALM_Drawings_Files`.
- `getDrawingFile()` and `deleteDrawingFile()` use the same browser-local store.
- **Metadata destination today:** project object arrays/localStorage.
- **Production mapping:** `drawings` row + private Storage object; folder and project UUID must be validated together.

### 3.4 Reports
- Around line 39,777: `window.addReport`.
- Around line 40,252: `window.uploadReport`.
- Around line 869,130: `getReportsFileDB()`.
- Around line 870,054: `saveReportFile()`; saves the file Blob in `ALM_Reports_Files`.
- `getReportFile()` and `deleteReportFile()` use that IndexedDB store.
- **Production mapping:** `report_files` row + private Storage object; validate project/folder relationship.

### 3.5 BOQ
- Around line 35,000 region: `window.uploadBOQ` (confirm exact current line in future diffs; the function is located in the BOQ section after Reports).
- Uses `FileReader.readAsDataURL(file)`, then appends `fileName`, `fileType`, `fileData`, `uploadedBy`, date and `folderId` to `project.boqs`.
- `window.viewBOQ` opens the data URL in an iframe.
- **Gap:** binary data is embedded in the local project object; there is no Storage object path or central file record in this handler.
- **Production mapping:** `boq_files` row + private Storage object. Folder deletion behavior must be resolved against the verified composite FK before implementing delete.

### 3.6 Variations and payment-stage PDFs
- Around line 50,413: `window.uploadVariationStagePDF`.
- Around line 1,136,000: `deleteVariationPDF()`.
- Uses a dedicated IndexedDB file store through `getVariationFileDB()`; stage metadata contains a file ID/name and is persisted in the local project data.
- **Production mapping:** `variation_payment_stages` metadata + private Storage object, authorized by traversing `variation_id → variations.project_id`.

### 3.7 Tender documents
- Around line 64,683: `window.addTenderDocument`.
- Around line 1,433,367: `getTenderFileDB()`.
- Around line 1,437,208: `window.addTenderDocument` upload handler.
- Around line 1,403,201: `persistTenders()`.
- Uses `ALM_Tenders_Files` IndexedDB for file Blobs and separate tender persistence for metadata.
- **Production mapping:** `tender_documents` row + private Storage object; authorization must use explicit user grants, not project membership.
- **Important:** do not grant extra tender permissions to users simply because they can access a project.

### 3.8 Payment invoice PDFs
- Around line 44,838: `window.replacePaymentInvoice`.
- FileReader converts the selected PDF to a data URL and assigns it to `project.payments[index].fileData`; project persistence then stores it in localStorage.
- Viewing/export code decodes base64 back to bytes.
- **Production mapping:** `payments` metadata + private Storage object; ensure invoice access follows Payments permission and project scope.

### 3.9 Subcontractor stage invoices
- The stage save workflow uses FileReader and `readAsDataURL`, then stores `invoiceFileData`, `invoiceFileName`, and `invoiceFileType` in the stage object.
- The stage belongs to a work item, which belongs to a subcontractor, which belongs to a project.
- **Production mapping:** `subcontractor_progress_stages` metadata + private Storage object; enforce the full parent chain to project access.

### 3.10 Weekly progress photographs
- Around line 32,179: `weeklyProgressPhotosDraft` workflow.
- `compressWeeklyProgressPhoto(file)` reads each image and converts it to a compressed JPEG data URL (maximum dimensions 1400 × 1000, JPEG quality 0.78).
- The draft image is held in browser memory and later becomes part of weekly report data.
- **Gap:** image content is not uploaded to a shared Storage service by the inspected handler.
- **Production mapping:** upload each image to private Storage, persist its path and descriptive metadata, and link it to the correct weekly report/project. Preserve the current compression behavior only if image-quality requirements accept it.

### 3.11 Company branding images and custom trade list
- `alm_company_logo` and `FLAGSHIP_IMAGE_KEY` store image data URLs in localStorage.
- `alm_subcontractor_trades` stores custom dropdown values in localStorage.
- These are not ordinary project attachments. They need a deliberate company-wide settings/reference-data design and separate permissions.

## 4. Cross-device and consistency risks

1. IndexedDB and localStorage are browser-profile scoped. They do not synchronize across users, devices, or browsers.
2. A metadata row can be saved while its binary object is missing, or a binary object can remain after metadata deletion. The current code has local cleanup logic, but it is not a distributed transaction.
3. Several modules store large data URLs inside project JSON. This increases localStorage size and risks quota failures.
4. Existing attachment IDs are browser-generated identifiers, not necessarily UUIDs or paths in Supabase Storage.
5. The frontend currently has no visible Supabase Storage authorization path in this file.
6. Existing legacy Storage objects under `MANHATTAN/...` must be reconciled with metadata before users can safely access them. Do not assume a new folder convention maps legacy objects automatically.
7. A project deletion routine attempts local attachment cleanup after metadata persistence. In a cloud architecture, use an explicit safe deletion workflow; never delete an object solely from an untrusted browser-supplied path.

## 5. Recommended migration contract (not implemented)

For each attachment:
1. Authenticate the user with Supabase Auth.
2. Resolve the target project/tender UUID and authorize the requested operation server-side/RLS.
3. Upload the Blob to the private `alm-files` bucket using a deterministic, collision-safe object path that includes the owning entity and record UUID.
4. Insert/update the metadata row with the exact `storage_path`, file name, MIME type, size, owner/parent UUID, and authenticated `created_by`.
5. If metadata persistence fails after upload, run a controlled compensating delete; log failure for reconciliation.
6. For reads, authorize metadata first, then issue a short-lived signed URL or stream through an authorized endpoint.
7. For deletion, authorize the metadata row first, delete/mark the metadata according to retention rules, and clean the object through a trusted workflow.
8. Keep all legacy local data readable/exportable during a controlled migration period; do not silently discard IndexedDB/localStorage files.

The final object path convention must be approved against the live legacy paths and the planned Storage RLS. This audit does not prescribe an unreviewed path as final.

## 6. Required next work

1. Complete the exact field-by-field mapping for the remaining modules: Payments, Subcontractors, Weekly Reports, Equipment, Manpower, Project Todos, Progress Picture Links, Management Tasks/Meetings/Instructions, and Tenders.
2. Inspect all IndexedDB helper functions and export/import logic for legacy file recovery.
3. Design a migration/import tool that can extract each browser's localStorage and IndexedDB data without overwriting newer server records.
4. Define metadata-first Storage authorization and cleanup behavior.
5. Test cross-device login, file upload/download, permission denial, deletion, interrupted upload, duplicate retry, and legacy import before production.

## 7. Explicit non-actions

- No frontend code was changed.
- No Supabase schema, RLS, Storage bucket, Auth user, or live data was changed.
- No migration was applied.
- No changes were made to `main`.
- No Production deployment was performed.
