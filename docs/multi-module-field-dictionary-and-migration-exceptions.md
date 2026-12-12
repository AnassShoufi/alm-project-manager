# ALM ERP — Multi-Module Field Dictionary, File-Store Inventory & Migration Exceptions

**Date:** 12 December 2026  
**Branch:** `alm-erp-production`  
**Frontend inspected:** `index.html`, blob SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`  
**Database inspected:** Supabase project `wzgwpzzdurccghdudedi`, read-only `information_schema.columns` query  
**Execution:** no application, schema, data, Storage, Auth or deployment changes.

## 1. Scope and evidence standard

This document consolidates the next audit batch:
- Documents, Drawings, Reports, BOQ and Tenders.
- Management Tasks, Meetings and Instructions.
- Existing IndexedDB database names, versions and backup allowlist.
- Live PostgreSQL column names and nullability for corresponding tables.
- A first-pass migration field dictionary and exception register.

The frontend evidence is static source inspection. The database evidence is the live column catalog. A property is marked **confirmed** only where the frontend handler and a compatible database column are both visible. No inference from similarly named properties should be treated as an approved transform.

## 2. IndexedDB inventory — verified against source and backup allowlist

The source contains exactly five literal `indexedDB.open(name, 1)` calls, and the Phase 5 `KNOWN_DB_NAMES` allowlist contains the same five names:

| Database | Version | Object store | Key configuration |
|---|---:|---|---|
| `ALM_Documents_Files` | 1 | `files` | keyPath `id` |
| `ALM_Drawings_Files` | 1 | `files` | keyPath `id` |
| `ALM_Reports_Files` | 1 | `files` | keyPath `id` |
| `ALM_Variation_Files` | 1 | `files` | keyPath `id` |
| `ALM_Tenders_Files` | 1 | `files` | keyPath `id` |

The file store records are shaped as `{ id, name, type, blob }` in the inspected handlers. The exact object-store configuration is created with `keyPath: "id"`. This matches the backup tool's supported serialization of Blob values.

**Finding:** the current hard-coded backup allowlist is complete relative to the five literal database-open calls in the inspected `index.html`. This does not prove that every browser profile actually contains all five databases, or that no other application script outside this file creates additional stores.

The backup utility records database name, version, store name, keyPath, autoIncrement and records. It does not create a cryptographic digest manifest or prove that every source device has been exported.

## 3. Documents

Frontend collection: `project.documents[]`; folder collection: `project.documentsFolders[]`.

Observed document metadata:
- `id`, `title`, `fileName`, `fileType`, `uploadedBy`, `date`, `folderId`, `fileId`.
- Binary content is stored in `ALM_Documents_Files/files`, with `id`, `name`, `type`, `blob`.
- Upload replacement updates the document's `fileId`; cleanup may delete the old IndexedDB record after replacement.
- Folder delete logic walks descendant folders and moves/deletes document metadata depending on the handler path; this behavior must be preserved only after reviewing the exact user operation and database FK semantics.

Live database columns:
- `documents`: `id` text NOT NULL, `project_id` uuid NOT NULL, `folder_id` text NULL, `title` text NOT NULL, `file_name` text NULL, `file_type` text NULL, `uploaded_by` text NULL, `document_date` date NULL, `legacy_file_id` text NULL, `storage_path` text NULL, `created_by` uuid NULL, timestamps.
- `document_folders`: `id` text NOT NULL, `project_id` uuid NOT NULL, `name` text NOT NULL, `parent_id` text NULL, `created_at`.

Mapping:
- `projectId` is not trusted from browser payload; derive the project from the verified parent context.
- `document.id` → `documents.id` (text legacy key) after collision check.
- `title` → `title`; `fileName` → `file_name`; `fileType` → `file_type`; `uploadedBy` → `uploaded_by`; `date` → `document_date`; `folderId` → `folder_id`; `fileId` → `legacy_file_id`.
- File binary → private Storage; resulting object key → `storage_path`.
- `documentsFolders[].id/name/parentId` → `document_folders.id/name/parent_id`.

**Open:** verify whether any document handler adds additional metadata fields not listed above before writing the final importer.

## 4. Drawings

Frontend collection: `project.drawings[]`; folders: `project.drawingsFolders[]`.

Observed drawing metadata includes `id`, `drawingNo`, `title`, `discipline`, `revision`, `date`, `notes`, `folderId`, `fileId`, and upload/file metadata. The source also retains a `fileData` field in some drawing object construction paths; this should be treated as a legacy/temporary data-URL field and must not be sent as ordinary metadata.

Live database:
- `drawings`: `id` text NOT NULL, `project_id` uuid NOT NULL, `folder_id` text NULL, `drawing_no` text NOT NULL, `title` text NOT NULL, `discipline` text NOT NULL, `revision` text NULL, `drawing_date` date NULL, `notes` text NULL, `file_name` text NULL, `file_type` text NULL, `legacy_file_id` text NULL, `legacy_file_data` text NULL, `storage_path` text NULL, `created_by` uuid NULL, timestamps.
- `drawing_folders`: `id` text NOT NULL, `project_id` uuid NOT NULL, `name` text NOT NULL, `parent_id` text NULL.

Mapping:
- `drawingNo` → `drawing_no`; `date` → `drawing_date`; `folderId` → `folder_id`; `fileId` → `legacy_file_id`.
- Folder metadata → `drawing_folders`.
- Binary → private Storage and `storage_path`.
- Do not populate `legacy_file_data` with a data URL in the new production model unless a specifically approved temporary migration/rollback requirement demands it.

**Important:** the database requires non-null `drawing_no`, `title` and `discipline`. Legacy records missing any of these must be quarantined for correction, not silently inserted with invented values.

## 5. Reports

Frontend collection: `project.reports[]`; folders: `project.reportsFolders[]`.

Observed report metadata includes `id`, `title`, `fileName`, `fileType`, `uploadedBy`, `date`, `folderId`, `fileId`. File binary resides in `ALM_Reports_Files/files`.

Live database:
- `report_files`: `id` uuid NOT NULL, `legacy_id` text NULL, `project_id` uuid NOT NULL, `folder_id` text NULL, `title` text NOT NULL, `file_name` text NOT NULL, `file_type` text NULL, `uploaded_by` text NULL, `uploaded_date` date NULL, `legacy_file_id` text NULL, `storage_path` text NULL, `created_at`.
- `report_folders`: `id` text NOT NULL, `project_id` uuid NOT NULL, `name` text NOT NULL, `parent_id` text NULL.

Mapping:
- `report.id` → `report_files.legacy_id` (the database row `id` is UUID, so do not place a legacy string ID there).
- `title`, `fileName`, `fileType`, `uploadedBy`, `date`, `folderId`, `fileId` → `title`, `file_name`, `file_type`, `uploaded_by`, `uploaded_date`, `folder_id`, `legacy_file_id`.
- Binary → private Storage; object key → `storage_path`.
- Folder IDs are text legacy IDs and remain separate from generated row UUIDs elsewhere.

## 6. BOQ

Frontend BOQ metadata is nested in the project object, and binary data is embedded in `boq.fileData` as a data URL. Folder metadata is `project.boqFolders[]`. The inspected BOQ download path uses `fileData` directly.

Live database:
- `boq_files`: `id` uuid NOT NULL, `project_id` uuid NOT NULL, `folder_id` text NULL, `file_name` text NOT NULL, `file_type` text NULL, `uploaded_by` text NULL, `uploaded_date` date NULL, `legacy_file_data` text NULL, `storage_path` text NULL, `created_by` uuid NULL, `created_at`.
- `boq_folders`: `id` text NOT NULL, `project_id` uuid NOT NULL, `name` text NOT NULL, `parent_id` text NULL.

Mapping:
- Preserve the legacy BOQ object identifier in a dedicated import mapping/ledger; the current `boq_files` schema does not expose a `legacy_id` column.
- `fileName` → `file_name`; `fileType` → `file_type`; `uploadedBy` → `uploaded_by`; `date` → `uploaded_date`; `folderId` → `folder_id`.
- Extract `fileData` in a controlled migration workspace, validate data URL/MIME/size/hash, upload to private Storage, store the object key in `storage_path`.
- `legacy_file_data` is available but is not the desired long-term file source; avoid retaining large data URLs after verified upload unless rollback policy explicitly requires it.
- Folder metadata → `boq_folders`.

**Schema blocker:** the previously identified composite BOQ folder/file FK with `ON DELETE SET NULL` may null the NOT NULL `project_id`. This must be resolved in an approved schema change before relying on folder deletion semantics.

## 7. Tenders

Tender collection is separate from project payload: `localStorage["alm_tenders"]`, with `persistTenders()`. Tender files use `ALM_Tenders_Files/files`. Tender document metadata is nested in `tender.documents[]`; folders in `tender.folders[]`.

Observed tender fields include `id`, `name`, `reference`, `client`, `submissionDeadline`, `status`, `createdDate`, `clientDriveLink`, `technicalSubmissionLink`. Document fields include `id`, `folderId`, `name`, `revision`, `documentDate`, `uploadedBy`, `status`, `fileName`, `fileType`, `fileSize`, `fileId`. Verify remaining fields against complete handlers before importer implementation.

Live database:
- `tenders`: UUID `id`, `legacy_id` text, `name` NOT NULL, `reference`, `client`, `submission_deadline`, `status` NOT NULL, `created_date`, `technical_submission_link`, `client_drive_link`, `created_by`, timestamps.
- `tender_folders`: text `id`, UUID `tender_id`, `name` NOT NULL, text `parent_id`, `folder_type`.
- `tender_documents`: text `id`, UUID `tender_id`, text `folder_id` NOT NULL, `name` NOT NULL, `revision` integer NOT NULL, `document_date`, `uploaded_by`, `status` NOT NULL, `file_name` NOT NULL, `file_type`, `file_size`, `legacy_file_id`, `storage_path`, `created_at`.

Mapping:
- Tender legacy ID → `tenders.legacy_id`; `submissionDeadline` → `submission_deadline`; `createdDate` → `created_date`; `clientDriveLink` → `client_drive_link`; `technicalSubmissionLink` → `technical_submission_link`.
- Document legacy `id` → `tender_documents.id` text (check collision); document `folderId` → `folder_id`; `name`, `revision`, `documentDate`, `uploadedBy`, `status`, `fileName`, `fileType`, `fileSize`, `fileId` → matching snake_case columns.
- Insert tender parent, then folder hierarchy, then document rows; upload binaries to private Storage.
- Tenders are company-wide, but access remains explicitly restricted to the named users and view/create grants already confirmed. Do not derive authorization from a UI name list.

## 8. Management module field dictionary

The frontend stores three independent arrays in localStorage and writes them through `persistManagement()`.

### 8.1 Tasks
Observed form/model fields include `id`, `title`, `description`, `assignedTo`, `priority`, `status`, `startDate`, `dueDate`, `remarks`, `createdDate`, `completedDate`. The management task database table has corresponding columns plus UUID `id`, `legacy_id`, `created_by`, `created_at`, `updated_at`.
- `id` → `legacy_id`, never UUID primary key.
- `assignedTo` → `assigned_to` text. Identity UUID columns from the un-applied migration remain unpopulated pending verified Auth mapping.
- Date fields map to date columns; invalid/empty strings require explicit null normalization.

### 8.2 Meetings
Observed fields: `id`, `title`, `date`, `time`, `organizer`, `attendees[]`, `location`, `agenda`, `status`, `remarks`, and possible `createdDate`.
- `date` → `meeting_date`; `time` → `meeting_time`; `createdDate` → `created_date`.
- `attendees` remains JSONB array of original display names until identity normalization is approved.
- DB requires `title`, `meeting_date`, `meeting_time`, `organizer`, and `attendees` non-null. Missing required legacy fields must be exception records.
- Reminder selector `alm_management_notification_user` is a per-browser preference, not meeting business data. Do not migrate it into the shared meeting rows.
- Reminder watcher uses browser `setInterval` and local browser state; this is not a reliable multi-user notification service.

### 8.3 Instructions and recipients
Instruction-level fields observed: `id`, `sender`, `recipients[]` (or legacy recipient fields), `type`, `title`, `description`, `priority`, `dueDate`, `status`, `acknowledgement`. Recipient-level fields include `name`, `type`, `acknowledgement`, `status`, `completedBy`, `completedAt`, `completionType`, `completionReason`.
- Parent `id` → `management_instructions.legacy_id`; map sender/type/title/description/priority/dueDate/status/acknowledgement to matching columns.
- Child recipients → `management_instruction_recipients` with parent UUID `instruction_id`, `recipient_name`, `recipient_type`, `acknowledgement`, `status`, `completed_by`, `completed_at`, `completion_type`, `completion_reason`.
- Insert parent before recipients. Preserve original display-name text. Do not guess Auth UUIDs.
- Legacy instructions that store a single recipient instead of a recipients array need a deterministic normalization rule, documented in the import ledger.

## 9. Cross-module file and identity rules

1. Store binary data only in private Storage for the target architecture; keep file metadata in relational rows.
2. Preserve the original database/store name and `fileId` as a migration source reference in the import ledger.
3. Do not assume a file record exists just because metadata has a `fileId`; verify the matching IndexedDB record exists.
4. Do not delete local file records or source backups after upload. Retain them until checksums and record reconciliation are signed off.
5. Build deterministic object paths from verified parent UUIDs and sanitized file IDs; do not use display names as authorization keys.
6. Tender objects must use tender-scoped paths and tender permission checks, not project access checks.
7. Company branding, weekly photos, BOQ and any data-URL payloads must be extracted with bounded memory and checksummed.
8. Any missing or orphan file is an exception; do not silently create a blank placeholder or discard metadata.

## 10. Exception matrix

| ID | Exception / risk | Required handling | Status |
|---|---|---|---|
| EX-01 | Documents/drawings/reports metadata has a fileId but no matching IndexedDB record | Quarantine metadata row; report missing binary | Open |
| EX-02 | IndexedDB record exists without a metadata reference | Inventory as orphan; do not auto-delete | Open |
| EX-03 | Duplicate legacy IDs across separate browser profiles | Keep source-profile namespace in import ledger; resolve duplicate mapping | Open |
| EX-04 | BOQ data URL malformed or unsupported | Quarantine file; retain original backup | Open |
| EX-05 | Required drawing number/title/discipline missing | Manual correction before import | Open |
| EX-06 | Required tender document folder/name/revision/status/file name missing | Manual correction; no invented defaults | Open |
| EX-07 | Meeting missing required title/date/time/organizer/attendees | Manual correction before import | Open |
| EX-08 | Legacy management user display name cannot be resolved to verified Auth UUID | Preserve text field; leave UUID null | Open |
| EX-09 | Legacy folder parent missing or cyclic | Quarantine folder subtree; do not flatten silently | Open |
| EX-10 | BOQ composite FK deletion semantics | Approved schema review required | Open |
| EX-11 | Weekly report photo data URL or branding data URL too large | Stream/extract and hash in bounded batches | Open |
| EX-12 | Existing browser backup missing a known DB due to browser API support | Use verified browser or separately approved manual export; mark source incomplete | Open |

## 11. Migration readiness status

**Completed in this audit:** source/store inventory, live column inventory, first-pass field dictionary, required-column checks, backup allowlist comparison, exception categories.

**Not yet approved or executed:** final field transforms for every optional field, UUID provisioning, RLS/Storage policy replacement, object uploads, SQL data import, frontend persistence adapter, or production cutover.

## 12. Safety statement

All Supabase activity for this audit was read-only catalog inspection. No rows were inserted/updated/deleted. No migration was applied. No Auth user or Storage object was created or modified. Only documentation files on `alm-erp-production` are being updated.
