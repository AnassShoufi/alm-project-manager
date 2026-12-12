# ALM ERP — Combined Frontend Payload, Local Backup and Import Readiness Audit

**Date:** 12 December 2026  
**Branch:** `alm-erp-production`  
**Frontend:** `index.html`, blob SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`  
**Database:** live schema inspected read-only; no writes performed  
**Scope:** Subcontractors, Equipment, Project To-Dos, Progress Picture Links, Management Tasks/Meetings/Instructions, existing browser backup/restore utility, and a proposed safe export/import sequence.

## 1. Executive result

A significant finding: the current frontend already contains a **Phase 5 Full Backup / Restore utility** near the end of `index.html`. It is not necessary to invent a second browser backup mechanism before understanding this one.

The existing utility:
- exports ALM-prefixed localStorage keys;
- enumerates a hard-coded allowlist of known ALM IndexedDB database names;
- reads object stores and serializes Blob/File values as base64;
- creates a JSON full-backup file;
- validates backup format/version and embedded binary payloads before restore;
- restores IndexedDB before replacing ALM localStorage;
- deliberately preserves known ALM IndexedDB databases omitted from a selected backup.

It is a **browser-profile backup/restore tool**, not a Supabase migration tool. It does not establish a complete cross-device inventory of all data sources, does not upload to Supabase, and does not provide a server-side source-of-truth or user identity mapping.

No source code, live database, Storage objects, Auth users, RLS policies, production branch or deployment was changed.

## 2. Handler-level frontend payload mapping

### 2.1 Subcontractors

The UI stores nested project-local objects:
`project.subcontractors[] → subcontractor.workItems[] → workItem.stages[]`.

Observed frontend properties:
- Subcontractor: `id`, `trade`, `name`, `contractNo`, `contactPerson`, `phone`, `contractAmount`, `startDate`, `completionDate`, `status`, `notes`, `workItems[]`.
- Work item: `id`, `name`, `expectedQty`, `unit`, `rate`, `stages[]`.
- Stage: `id`, `stageNo`, `date`, `executedQty`, `paid`, `invoiceNo`, `invoiceFileData`, `invoiceFileName`, `invoiceFileType`.

The stage handler reads the selected invoice with FileReader and stores the data URL on the stage object. This must become a private Storage object plus `invoice_storage_path`; do not send the data URL into normal relational payloads.

Verified database mapping:
- `project.subcontractors[]` → `subcontractors` rows with `project_id`; frontend camelCase properties map to `contract_no`, `contact_person`, `contract_amount`, `start_date`, `completion_date`.
- `workItems[]` → `subcontractor_work_items` rows using `subcontractor_id`, `expected_qty`, `unit`, `rate`.
- `stages[]` → `subcontractor_progress_stages` rows using `work_item_id`, `stage_no`, `stage_date`, `executed_qty`, `paid`, `invoice_no`, invoice file metadata and `invoice_storage_path`.

Keep all three legacy IDs in `legacy_id`. Parent-first insertion is mandatory. Authorization must resolve the linked stage → work item → subcontractor → project chain. Never accept a client-supplied project UUID as proof that a nested child belongs to that project.

### 2.2 Equipment

The Equipment module creates and updates `project.equipment[]` and persists the project object. The UI object fields observed from the create/edit form include:
- `id`, `name`, `type`, `brandModel`, `ownership`, `location`, `status`, `mobilizationDate`, `deploymentStatus`, `demobilizationDate`, `notes`.

Database mapping:
- `project_id` is required.
- `id` → `legacy_equipment_id`.
- `name`, `type`, `ownership`, `location`, `status`, `notes` map directly (snake_case where applicable).
- `brandModel` → `brand_model`.
- `mobilizationDate` → `mobilization_date`.
- `deploymentStatus` → `deployment_status`.
- `demobilizationDate` → `demobilization_date`.

Important: preserve both `status` and `deployment_status`. Weekly Report deployment matching uses the equipment name and deployment status. Do not collapse these independent fields.

### 2.3 Project To-Do List

The actual frontend collection is `project.todoList[]` (not `projectTodos`). Observed properties:
- `id`, `title`, `description`, `assignedTo`, `dueDate`, `status`, `notes`, `completedAt`.
- Create/update/complete/delete handlers mutate the local array and call `persist()`.
- Completion records an ISO timestamp in `completedAt`; reopening clears it.

Database mapping to `project_todos`:
- `project_id` required.
- `id` → `legacy_id`.
- `title`, `description`, `status`, `notes` map directly.
- `assignedTo` → `assigned_to`.
- `dueDate` → `due_date`.
- `completedAt` → `completed_at`.

Preserve the original ISO timestamp and convert/validate it as timestamptz. Do not convert an empty string into an invalid date.

### 2.4 Project Progress Pictures

The UI property is `project.progressPicturesDriveUrl`. It is a single Google Drive folder URL per project, with save and remove handlers. It is not a photo-upload gallery in this module.

Database target `project_progress_picture_links` has required `project_id` and `drive_url`, and the previously verified unique constraint allows one row per project. The current UI's one-link behavior matches that cardinality. Still confirm whether a historical revision log is required before migration; the current module does not preserve link history.

Validate URL scheme/host and ensure private access is controlled by Google Drive sharing, not by assuming that a stored URL is itself private.

### 2.5 Management Tasks, Meetings and Instructions

The management module uses separate localStorage keys:
- `alm_management_tasks`
- `alm_management_meetings`
- `alm_management_instructions`

A `persistManagement()` helper writes these three serialized arrays independently through the safe localStorage wrapper.

**Management Tasks**
- Database `management_tasks` requires `title` and `assigned_to`.
- The frontend management task payload uses display-name assignment and task dates/status/priority/remarks. The full create/edit handlers must be checked before finalizing each property mapping.
- Existing database `assigned_to` is text. Do not convert it to an Auth UUID by name matching alone. The drafted identity migration adds identity support but has not been applied.

**Management Meetings**
- Frontend uses `date`, `time`, `organizer`, `attendees`, `location`, `agenda`, `status`, and `remarks` (plus legacy record identity/timestamps where present).
- Database columns are `meeting_date`, `meeting_time`, `organizer`, `attendees` JSONB, `location`, `agenda`, `status`, `remarks`, and notification timestamps.
- Preserve attendees as an array/JSON structure. The UI uses display names from a fixed management user list; these are not verified Auth identities.
- The database schema includes `notification_24_sent_at` and `notification_2_sent_at`; only map them if actual persisted frontend fields exist. Do not invent notification history.

**Management Instructions**
- Frontend uses nested `recipients[]` records with acknowledgement/completion details in addition to instruction-level sender, recipient display names, type, title, description, priority, due date and status.
- Database splits instruction parent and `management_instruction_recipients` children.
- Insert instruction first, then recipient rows. Preserve display-name values in text columns. Link an Auth identity only after a verified account mapping.
- Keep the existing recipient-level acknowledgement, status, completed-by, completed-at, completion-type and completion-reason fields when present.

**Security:** management arrays are company-wide localStorage data today. Server-side authorization must be role/permission-based; a browser-side hidden menu or fixed name list is not an authorization control.

## 3. Existing Phase 5 browser backup/restore — detailed review

### 3.1 What it does

The utility appears after the main application script, in the `ALM DATA BACKUP / RESTORE (PHASE 5)` block.

Backup structure:
- `format: ALM_ERP_FULL_BACKUP`
- `formatVersion: 1`
- `createdAt`
- `appFile: ALM ERP`
- `localStorage`: ALM-prefixed key/value strings
- `indexedDB`: each discovered known ALM database, with store name, keyPath, autoIncrement and records.

Binary serialization:
- Blob/File values are converted to base64 with MIME type, filename and lastModified metadata.
- Cyclic object references are rejected by the packer.
- IndexedDB records are read from object stores and packed into the JSON backup.

Restore:
- validates format/version and ALM key prefix;
- validates embedded binary data;
- validates object-store keyPath compatibility;
- writes records into IndexedDB;
- removes existing ALM-prefixed localStorage keys and restores backup localStorage values last;
- downloads a current-state backup before the restore confirmation/action path;
- intentionally leaves existing ALM databases absent from the selected backup untouched.

### 3.2 Limitations / risks to address before relying on it for production migration

1. **Allowlisted database names:** only names in `KNOWN_DB_NAMES` that exist in the browser are included. A newly added file database can be omitted until the allowlist is updated.
2. **Browser support:** the tool requires `indexedDB.databases()`; it explicitly reports an error when unsupported. Browser/version support must be verified on every source machine.
3. **JSON/base64 size:** full binary payloads are embedded as base64 in one JSON file. Large file collections can create very large backups and memory pressure.
4. **No SHA-256 manifest:** validation checks structure and non-empty binary payloads but does not provide per-record/per-file cryptographic checksums or source/destination reconciliation.
5. **No Supabase import:** it does not map legacy numeric/string IDs to UUIDs, resolve project parents, upload files to Storage, or import relational rows.
6. **Restore is destructive for localStorage:** it removes all existing ALM-prefixed localStorage keys before applying the selected backup. A current-state backup is created, but this still requires explicit operator discipline.
7. **IndexedDB restore is not a single global transaction:** stores are restored through individual transactions; failure part-way through can leave a partially restored browser profile.
8. **Schema/version drift:** keyPath mismatch is checked, but application-level schema changes and required field compatibility are not comprehensively migrated.
9. **No multi-user provenance:** backup records are not authenticated, signed or associated with verified user/device identity.
10. **No completeness proof across devices:** a backup is complete only for the browser profile from which it was exported. Other staff devices may hold independent, newer or unique data.

### 3.3 Recommendation

Retain Phase 5 as a **local disaster-recovery backup/restore** facility after testing and hardening. Do not repurpose it directly as the production migration importer. Build a separate read-only export/manifest layer and a separately reviewed server-side import pipeline.

## 4. Recommended staged migration workflow

### Stage A — source capture (read-only)
- Export a full Phase 5 backup from every known staff browser profile that may contain ALM data.
- Record device/browser/profile label and export time.
- Keep each original backup immutable.
- Add an export manifest with backup filename, byte size, SHA-256 checksum, format version, localStorage key counts, database/store/record counts and extracted file counts.
- Do not use restore during collection.

### Stage B — normalize and map
- Parse backup copies in an isolated migration workspace.
- Extract `alm_projects` and module arrays; enumerate all ALM IndexedDB stores.
- Produce per-project legacy ID inventory and resolve each project to one verified Supabase project UUID.
- Normalize camelCase to snake_case using the mappings in this and the earlier audit.
- Keep raw legacy IDs in `legacy_id` columns.
- Produce exceptions for missing project matches, duplicate IDs, malformed dates, invalid numbers, missing attachments and unrecognized fields.

### Stage C — attachment staging
- Extract Blob/File/data URL content to files without mutating the source backup.
- Validate MIME type, filename, size and SHA-256.
- Upload only after private Storage policies, object-key convention and authorization checks are reviewed and approved.
- Verify uploaded object size/checksum before writing Storage paths to relational rows.
- Keep source backups and extracted files until reconciliation sign-off.

### Stage D — controlled import
- Use a reviewed idempotent importer with a dry-run mode.
- Insert parents before children.
- Never use user-facing display names as authorization identity.
- Import in bounded batches with an import ledger, deterministic legacy key and resumable checkpoints.
- Do not grant the browser a service-role key. Any privileged migration process must run in a controlled trusted environment.
- Stop the batch on unresolved parent references or constraint violations; do not silently skip records.

### Stage E — reconciliation and cutover
- Compare source/destination record counts by project/module.
- Compare payment totals, manpower totals, equipment counts, report periods and child-stage quantities.
- Compare attachment checksums and Storage metadata.
- Test cross-device reads/writes with multiple authorized accounts and negative access cases.
- Keep production read-only or old app intact until explicit cutover approval and rollback plan are signed off.

## 5. Consolidated open decisions / blockers

- Confirm all source devices/browser profiles that hold active ALM data.
- Confirm whether management display-name records can be resolved to verified Auth UUIDs; unresolved records retain text identity.
- Confirm whether progress picture Drive links require revision history.
- Confirm annual weekly-report numbering behavior before changing the unique constraint.
- Define authoritative server-side payment calculation for payable, balance and status.
- Approve private Storage object key conventions and upload/delete lifecycle.
- Review and replace broad active-user RLS/Storage policies before production cutover.
- Complete handler mapping for management task and instruction fields, including identity/recipient edge cases.

## 6. Explicit non-actions

No frontend code was edited. No Supabase DDL/DML, Auth, RLS, Storage policy or object upload was executed. No local backup was created from the user's browser (this audit inspected source code only). No deployment or merge to `main` occurred.
