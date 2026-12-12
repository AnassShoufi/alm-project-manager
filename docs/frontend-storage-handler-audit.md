# ALM ERP — Frontend Storage Handler Audit

**Branch:** `alm-erp-production`  
**Audited source:** `index.html`  
**Source blob SHA at audit:** `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`  
**Audit date:** 12 December 2026  
**Scope:** Static source inspection only. No application code was changed or executed.

## Executive finding

The current frontend is not connected to Supabase. The audited `index.html` contains no Supabase client reference, URL, SDK initialization, Storage API call, signed-URL operation, or database request. Application state and uploaded file payloads are persisted in browser-local `localStorage` and five module-specific IndexedDB databases.

Consequently, different users/devices do not share a single authoritative application dataset through this frontend. The existing Supabase tables and private `alm-files` bucket are not currently used by these handlers. This is a production-readiness blocker, not a minor path adjustment.

## Handler inventory

| Module / concern | Source locations | Current persistence and behavior | Production migration implication |
|---|---:|---|---|
| Projects and embedded BOQs | 9440–9479; 12075–12153 | Project records load from `alm_projects`. BOQ upload uses FileReader.readAsDataURL and stores the full data URL as `project.boqs[].fileData`, then calls `persist()` to write the entire projects array to localStorage. | BOQ binary must move to Storage; BOQ metadata must be persisted in `boq_files` with a verified project/folder relationship and a storage path. Convert legacy embedded payloads only through a controlled migration/import. |
| Drawings metadata and files | 25593–25614; 25628–25660; 30020–30153; related file retrieval/deletion at 303xx | Drawing metadata uses `alm_drawings` in localStorage. Binary files use IndexedDB database `ALM_Drawings_Files`, object store `files`, keyed by file ID. Flagship image separately uses localStorage key `alm_flagship_building_image` as a compressed JPEG data URL. | Move drawing binaries and flagship image to Storage; persist drawing metadata and object paths centrally. The current `currentUser` is hard-coded (Anass/GM), so its client-side image restriction is not authorization. |
| Documents | 26269–26413; retrieval/deletion in following helper block | Binary files use IndexedDB database `ALM_Documents_Files`, object store `files`, keyed by file ID. Project document/folder metadata is held on project objects and persisted through the project localStorage mechanism. | Move files to Storage and metadata to `documents` / `document_folders`; enforce project/folder parent authorization in RLS and Storage policies. |
| Reports | 38784–38895; retrieval/deletion at 38902 onward | Binary files use IndexedDB database `ALM_Reports_Files`, object store `files`. Report metadata is maintained in project report records and project localStorage state. | Move binaries to Storage and metadata to `weekly_reports`, `report_files`, and `report_folders` as applicable. Preserve the project/week/year business rule and link each object to an authorized record. |
| Variations and payment-stage PDFs | 50126–50257; retrieval/deletion at 50264 onward; payment-stage deletion near 50120 | Variation/payment-stage PDF binaries use IndexedDB database `ALM_Variation_Files`, object store `files`. The UI reports that metadata deletion can succeed even if local binary deletion fails, leaving a possible orphan. | Move PDFs to Storage and metadata to `variations` / `variation_payment_stages` (and payment records where applicable). Define compensating cleanup and audit behavior for partial failures. |
| Tenders | 64458–64576; retrieval/deletion at 64583 onward | Tender file binaries use IndexedDB database `ALM_Tenders_Files`, object store `files`. Tender records are loaded from `alm_tenders` in localStorage (around 63196). | Move metadata to `tenders`, `tender_folders`, `tender_documents`; use a company-wide tender authorization scope and explicit user grants. Do not grant tender access based merely on project access. |
| Management tasks, meetings, instructions and notification identity | 65840–65880 and other management handlers | The module initializes task, meeting and instruction arrays from separate localStorage keys; notification user selection is also browser-local. | Move records and identity references to the management tables and authenticated UUID relationships. Do not use the browser-selected display name as identity or authorization. |
| Backup / restore | 69058–69399 | Explicitly exports ALM-prefixed localStorage keys and the five IndexedDB file databases; restore rewrites local browser state. | Keep only as a legacy recovery/import tool during migration. It must not be treated as synchronization or as the production persistence layer. |

## Browser-local stores confirmed

### localStorage keys / state families

- `alm_projects` — primary project array, including embedded BOQ data and project-associated metadata.
- `alm_drawings` — drawings metadata.
- `alm_flagship_building_image` — compressed image data URL.
- `alm_company_logo` — company logo data URL (references around lines 34885–34889, 38079–38193).
- `alm_tenders` — tender metadata.
- `alm_management_tasks`, `alm_management_meetings`, `alm_management_instructions` — management module arrays.
- Additional ALM-prefixed localStorage values are included by the backup routine.

### IndexedDB databases confirmed

| Database | Object store | Purpose |
|---|---|---|
| `ALM_Documents_Files` | `files` | Document binary blobs |
| `ALM_Drawings_Files` | `files` | Drawing binary blobs |
| `ALM_Reports_Files` | `files` | Report binary blobs |
| `ALM_Variation_Files` | `files` | Variation and payment-stage PDF blobs |
| `ALM_Tenders_Files` | `files` | Tender file blobs |

The backup routine's `KNOWN_DB_NAMES` list at lines 69087–69093 independently confirms these five databases.

## Storage lifecycle and consistency risks

1. **No central synchronization:** localStorage and IndexedDB are isolated to each browser profile/device. They cannot provide the required multi-user shared state.
2. **Split metadata and binary storage:** some modules store metadata in localStorage while storing binaries in IndexedDB. A metadata save and file save are not one atomic transaction.
3. **BOQ payload inflation:** BOQ files are encoded as data URLs and embedded in the projects JSON, increasing localStorage usage and creating quota/failure risk.
4. **Legacy paths are not represented in frontend:** no Supabase Storage path construction or `storage_path` usage was found in the audited frontend. The existing bucket objects audited separately use legacy `MANHATTAN/...` paths.
5. **Orphan and partial-delete risk:** module-specific IndexedDB deletion is independent from metadata deletion. At least one payment-stage path explicitly warns that the record can be deleted while its PDF remains in local storage.
6. **Client-only identity checks:** the drawings module's `currentUser` object is hard-coded and its Flagship image check compares a display name. Such checks cannot enforce production permissions.
7. **No signed URL / download authorization:** the frontend has no Supabase signed URL creation or authenticated Storage download flow.
8. **Backup is browser-scoped:** a backup exports only the current browser's ALM-prefixed localStorage and known IndexedDB databases. It is not a central backup of all users' data.

## Recommended migration sequence (design recommendation; not implemented)

1. Build a module-by-module adapter around the existing UI, preserving current screens and business workflows. Replace persistence functions behind the UI rather than rewriting the application.
2. Establish Supabase Auth session and resolve the authenticated `app_users` UUID before enabling data operations. Remove hard-coded user identity from authorization decisions.
3. Migrate structured metadata to the existing PostgreSQL tables, preserving IDs/relationships where safe and adding UUID ownership/project references only through verified mappings.
4. Upload binaries to the private `alm-files` bucket using a versioned, UUID-based path convention after the path and parent-record authorization design is approved. The canonical convention is not yet finalized.
5. Store the exact Storage object path in the relevant metadata row; never reconstruct object paths from display names or folder labels at download/delete time.
6. Use authenticated downloads or short-lived signed URLs only after server-side RLS and Storage authorization are in place.
7. Make upload/delete workflows compensating and auditable: upload object, persist metadata, verify both; on failure, clean up or queue reconciliation. For deletion, authorize and remove metadata/object in a controlled order with recoverable failure handling.
8. Provide a one-time, validated browser export/import migration for existing local data. Do not silently delete local data after import; verify record counts and file hashes first.
9. Keep legacy `MANHATTAN/...` objects readable only through explicit metadata-linked compatibility mappings. Do not create broad path-prefix access as a shortcut.
10. Add multi-user, cross-device, permission-negative, orphan-file, interrupted-upload, and restore tests before enabling production users.

## Audit limits

- This was a static source audit of the `index.html` file on the named development branch, not a runtime browser test.
- The audit identified the five file databases and major module persistence families, but does not claim every individual event handler or every data field has been fully mapped.
- The precise metadata field names and relationships must be checked against the current SQL schema and the earlier column-level payload mapping before implementation.
- No application code, Supabase schema, RLS policy, Storage object, Auth user, production deployment, or `main` branch was changed.

## Conclusion

The frontend storage layer must be migrated before RLS/Storage policy implementation can be considered complete. The next safe step is to map each handler's metadata payload and file ID to the exact existing table columns and foreign-key chain, then design the compatibility/import process for browser-local files and legacy `MANHATTAN/...` objects.