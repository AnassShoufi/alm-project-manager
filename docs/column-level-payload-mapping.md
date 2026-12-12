# ALM ERP — Column-Level Payload Mapping (Draft)

**Branch:** `alm-erp-production`  
**Database inspected:** Supabase project `wzgwpzzdurccghdudedi`  
**Status:** Draft based on current HTML source and live schema inspection. No DDL or data changes have been applied.

## 1. Mapping rules

- Database column names are snake_case; current JavaScript often uses camelCase. Convert explicitly in a repository/service layer.
- Use database UUID primary keys for new records. Keep old browser IDs in `legacy_id` / `legacy_file_id` fields only when needed for compatibility or one-time migration.
- Never send browser-only UI state, File objects, Blob objects, DOM values, or derived display strings as database columns.
- Binary files belong in private Supabase Storage. Database rows store the object path and metadata.
- Let the database set `created_by`, `created_at`, and `updated_at` where defaults/triggers exist; do not trust client-supplied actor IDs.
- Numeric financial values must be sent as numbers/decimal strings, not formatted currency text.
- Date-only fields must be ISO `YYYY-MM-DD`; do not convert them through UTC timestamps without care for timezone shifts.
- This mapping is a draft. Before coding each module, inspect all its form controls and save/update handlers and confirm every field.

## 2. Projects

### Current form payload observed in `saveProject(event)`

| JavaScript property / control | Database column | Conversion / notes |
|---|---|---|
| `name` / `projectName` | `projects.name` | Required text |
| `code` / `projectCode` | `projects.code` | Nullable text |
| `client` / `client` | `projects.client` | Nullable text |
| `manager` / `manager` | `projects.manager` | Text label today; consider later linking to an employee UUID |
| `location` / `location` | `projects.location` | Nullable text |
| `contractValue` / `contractValue` | `projects.contract_value` | Convert to numeric; validate currency/decimal precision |
| `startDate` / `startDate` | `projects.start_date` | ISO date or null |
| `completionDate` / `completionDate` | `projects.completion_date` | ISO date or null |
| `status` / `status` | `projects.status` | Must match DB check: Active, Delayed, On Hold, Completed |
| `progress` / `progress` | `projects.progress` | Numeric 0–100 |
| `description` / `description` | `projects.description` | Nullable text |
| `erpGoLiveDate` / `erpGoLiveDate` | `projects.erp_go_live_date` | ISO date or null |
| `previousWeeklyReportsArchive` / matching control | `projects.previous_weekly_reports_archive` | Nullable text |

**Important source finding:** `saveProject` currently repeats `erpGoLiveDate` and `previousWeeklyReportsArchive` in the object literal. JavaScript keeps the later duplicate property. Clean this up during the module refactor, without changing the intended values.

**ID strategy:** the browser currently creates new project IDs using `Date.now()`. The database `projects.id` is UUID with `gen_random_uuid()`. New records must use the UUID returned by Supabase after insert. Store an old numeric ID in `legacy_id` only if migrating a legacy record or preserving a necessary external reference.

## 3. Documents

Existing table: `documents`

| Application metadata | Database column | Notes |
|---|---|---|
| document record ID | `id` | Text PK; database default UUID cast to text |
| parent project UUID | `project_id` | Required |
| selected folder | `folder_id` | Nullable; composite FK with project |
| document title | `title` | Required |
| original file name | `file_name` | Nullable |
| MIME/file type | `file_type` | Nullable |
| uploader display label | `uploaded_by` | Current schema text; prefer authenticated actor in `created_by` for trusted audit |
| document date | `document_date` | Date |
| old IndexedDB key | `legacy_file_id` | Compatibility only |
| Storage object key | `storage_path` | Set after successful upload |
| authenticated creator | `created_by` | Database default `auth.uid()` |
| timestamps | `created_at`, `updated_at` | Database-managed |

Current file handler stores `{id, name, type, blob}` in IndexedDB. In production, upload the Blob/File to Storage first, then persist the returned object path and metadata. If metadata insert fails after upload, clean up the orphaned object safely.

## 4. Drawings

Existing table: `drawings`

| Application metadata | Database column | Notes |
|---|---|---|
| drawing record ID | `id` | Text PK |
| project UUID | `project_id` | Required |
| folder ID | `folder_id` | Nullable; composite FK with project |
| drawing number | `drawing_no` | Required |
| title | `title` | Required |
| discipline | `discipline` | Required |
| revision | `revision` | Nullable text |
| drawing date | `drawing_date` | Date |
| notes | `notes` | Nullable text |
| file name/type | `file_name`, `file_type` | Metadata |
| legacy file reference | `legacy_file_id` | Compatibility only |
| legacy embedded file data | `legacy_file_data` | Do not use for new binary uploads; Storage path is preferred |
| Storage key | `storage_path` | Private bucket object key |
| creator/timestamps | `created_by`, `created_at`, `updated_at` | Server-managed |

The current file handler stores the binary in IndexedDB. Do not serialize drawing binaries as base64 into `legacy_file_data` for new records.

## 5. Reports, BOQ and tender documents

### Reports — `report_files`

Known schema fields: `id`, `legacy_id`, `project_id`, `folder_id`, `title`, `file_name`, `file_type`, `uploaded_by`, `uploaded_date`, `legacy_file_id`, `storage_path`, `created_at`.

Map report title, project, folder, filename, MIME type, uploader label, upload date, and Storage object path. The current `saveReportFile(fileId, file)` stores the binary in IndexedDB; it does not itself define the relational metadata payload.

### BOQ — `boq_files`

Known schema fields: `id`, `project_id`, `folder_id`, `file_name`, `file_type`, `uploaded_by`, `uploaded_date`, `legacy_file_data`, `storage_path`, `created_by`, `created_at`.

The table appears to represent uploaded BOQ files and folder organization. Do not assume it stores structured BOQ item rows; no separate BOQ line-item table was identified in the current public schema.

### Tender documents — `tender_documents`

Known schema fields: `id`, `tender_id`, `folder_id`, `name`, `revision`, `document_date`, `uploaded_by`, `status`, `file_name`, `file_type`, `file_size`, `legacy_file_id`, `storage_path`, `created_at`.

The current Tender file handler stores file bytes in IndexedDB. Store file metadata in this table and binary data in Storage. The parent tender is currently company/tender-scoped, not project-scoped.

## 6. Weekly Reports

Existing table: `weekly_reports`

| Report content | Database column | Type / note |
|---|---|---|
| report UUID | `id` | UUID |
| old app record ID | `legacy_id` | Text |
| project | `project_id` | UUID |
| week number | `week_number` | Integer > 0 |
| report date | `report_date` | Date |
| reporting period start/end | `start_date`, `end_date` | Dates |
| project manager label | `project_manager` | Text |
| project start date | `project_start_date` | Date |
| rain stoppage | `rain_stoppage_hours` | Numeric >= 0 |
| overall weather | `overall_weather` | Text |
| daily weather detail | `weather` | JSONB object |
| work progress rows | `work_progress` | JSONB array |
| manpower rows | `manpower` | JSONB array |
| equipment rows | `equipment` | JSONB array |
| material rows | `materials` | JSONB array |
| site issues | `site_issues` | JSONB array |
| HSE section | `hse` | JSONB object |
| review/approval section | `review_approval` | JSONB object |
| progress photo references | `progress_photos` | JSONB array; binary files must be in Storage |
| report status | `status` | Text; allowed values need explicit application validation |
| creator/timestamps | `created_by`, `created_at`, `updated_at` | Server-managed |

The schema stores several report sections as JSONB. Preserve their existing object/array shapes during migration; do not flatten them without a separately approved redesign.

**Constraint issue to resolve:** the existing unique constraint on `(project_id, week_number)` may prevent week numbers from recurring in a later year. Do not change it until the reporting-period business rule and current constraint definition are confirmed.

## 7. Payments and variations

### Payments — `payments`

Confirmed key columns include: `id`, `legacy_id`, `project_id`, `payment_number`, `payment_type`, `contractor`, `invoice_value`, `wht_amount`, `payment_received`, `payable_amount`, `balance`, `payment_status`, creator and timestamps. Fetch/confirm the remaining columns before coding the final mapper.

The application calculation previously established for payment values is:
- `payable_amount = max(0, invoice_value - wht_amount)`
- `balance = payable_amount - payment_received`

Treat these as business calculations to validate server-side as well as in the UI. Do not silently change the existing formula or status rules.

### Variations — `variations`

Known columns: `id`, `legacy_id`, `project_id`, `variation_number`, `variation_type`, `description`, `contractor`, `submitted_value`, `wht_amount`, `payable_amount`, `status`, `created_by`, `created_at`, `updated_at`.

### Variation payment stages — `variation_payment_stages`

Known columns: `id`, `legacy_stage_id`, `variation_id`, `invoice_value`, `wht_amount`, `payable_amount`, `payment_received`, `invoice_date`, `received_date`, `file_id`, `file_name`, `file_type`, `storage_path`, `created_at`, `updated_at`.

Variation PDF binaries must move to Storage. The stage row must remain scoped through its parent variation.

## 8. Manpower and equipment

### Manpower — `manpower_records`

Known fields: `id`, `legacy_id`, `project_id`, `start_date`, `end_date`, `work_stage`, `scope`, `manpower_type`, `trade`, `company`, `manpower`, `remarks`, `created_by`, `created_at`, `updated_at`.

`manpower` is an integer count. Confirm whether the UI captures daily totals, date ranges, or both before writing the mapper.

### Equipment — `equipment`

Known fields: `id`, `legacy_equipment_id`, `project_id`, `name`, `type`, `brand_model`, `ownership`, `location`, `status`, `mobilization_date`, `deployment_status`, `demobilization_date`, `notes`, `created_by`, `created_at`, `updated_at`.

The DB check constraints currently recognize:
- `status`: Operational, Under Maintenance, Out of Service, Available.
- `deployment_status`: On Site, In Transit, Standby, Demobilized.

The UI's exact property names and all other equipment fields must be checked against its save/edit handlers before implementation.

## 9. Subcontractors and dependent records

### `subcontractors`

Known fields: `id`, `legacy_id`, `project_id`, `trade`, `name`, `contract_no`, `contact_person`, `phone`, `contract_amount`, `start_date`, `completion_date`, `status`, `notes`, `created_by`, `created_at`, `updated_at`.

### `subcontractor_work_items`

Known fields: `id`, `legacy_id`, `subcontractor_id`, `name`, `expected_qty`, `unit`, `rate`, `created_at`, `updated_at`.

### `subcontractor_progress_stages`

Known fields: `id`, `legacy_id`, `work_item_id`, `stage_no`, `stage_date`, `executed_qty`, `paid`, `invoice_no`, `invoice_file_name`, `invoice_file_type`, `invoice_storage_path`, `created_at`, `updated_at`.

Work items inherit scope through subcontractor; progress stages inherit scope through work item and subcontractor. RLS must enforce this parent chain. Consider adding direct project_id only if query performance or policy clarity requires it and the schema change is reviewed.

## 10. Management records

### Management tasks — `management_tasks`

Known fields: `id`, `legacy_id`, `title`, `description`, `assigned_to`, `priority`, `status`, `start_date`, `due_date`, `remarks`, `created_date`, `completed_date`, `created_by`, `created_at`, `updated_at`.

Current `assigned_to` is text, not a user UUID. Before production, decide whether it should reference `app_users.user_id` (recommended for secure assignment) while retaining a display label separately if needed.

### Management meetings — `management_meetings`

Known fields: `id`, `legacy_id`, `title`, `meeting_date`, `meeting_time`, `organizer`, `attendees` (JSONB array), `location`, `agenda`, `status`, `remarks`, `created_date`, `notification_24_sent_at`, `notification_2_sent_at`, `created_by`, `created_at`, `updated_at`.

Current browser reminders use a locally selected display-name user. That selector is not a secure identity. Production reminders must be associated with authenticated user IDs/recipient rows and delivered from a trusted server-side process if actual cross-device notifications are required.

### Management instructions — `management_instructions` and `management_instruction_recipients`

The current schema stores sender and recipient names as text, while recipient rows are also identified by `recipient_name` text. This is not sufficient as the only authorization key. Add/review UUID recipient references to `app_users.user_id` before enforcing recipient-specific RLS; preserve names only as historical/display snapshots if needed.

## 11. Proposed schema gaps / review items (not yet approved)

| Gap | Why it matters | Proposed review |
|---|---|---|
| Employee assignments use text in some modules | Cannot reliably enforce identity/recipient RLS | Add UUID user references while retaining display-name snapshots |
| Management tasks/meetings lack confirmed project scope | Company-wide vs project visibility is ambiguous | Decide whether to add `project_id` and participant mappings |
| Management instruction recipients are name-based | Name collision and identity changes undermine access checks | Add `recipient_user_id` FK to `app_users.user_id` |
| Company logo and custom trade configuration have no confirmed tables | Global settings need controlled persistence | Consider company settings and lookup tables |
| BOQ structured line items not found | Current BOQ table appears file-oriented | Confirm if file register alone is sufficient |
| Progress photo binary mapping not yet verified | JSONB references may not identify object ownership | Inspect upload path and define Storage metadata |
| Tender access has no project link | Need company-wide tender permission model | Keep tender-scoped access until owner decides |
| Some file tables contain legacy file columns | Risk of binary data continuing in DB | Use Storage path for new files; retain legacy fields only for migration compatibility |

## 12. Outstanding verification before implementation

- Inspect each module's actual form/save/update handler and map every property, not only the table's known columns.
- Confirm all DB column definitions and constraints for payments, BOQ, reports, tasks, and management tables.
- Confirm the exact weekly report unique constraint and status values.
- Confirm file upload size/type policy and revision retention behavior.
- Confirm user/project role matrix and final production employee identities.
- Prepare per-module tests and exact migration/rollback scripts.

**Safety:** This document is a design artifact only. It does not alter Supabase schema, RLS, Storage, Auth users, application code, main branch, or production deployment.
