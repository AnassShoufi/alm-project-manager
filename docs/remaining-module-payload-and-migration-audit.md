# ALM ERP — Remaining Module Payload & Schema Audit

**Repository:** `AnassShoufi/alm-project-manager`  
**Branch:** `alm-erp-production`  
**Audit date:** 12 December 2026  
**Frontend source:** `index.html` at the audited development-branch revision  
**Database source:** read-only `information_schema.columns` inspection of project `wzgwpzzdurccghdudedi`  
**Scope:** Remaining module families after the frontend persistence and relationship audits. No application code or Supabase data/schema was changed.

## 1. Executive findings

The remaining modules are not all at the same migration-readiness level:

- **Payments:** the UI payload fields are identifiable and closely match the `payments` table. The invoice binary is currently a browser data URL; the table has both a legacy data column and a Storage path column.
- **Weekly Reports:** the UI stores a structured report object. The database already has JSONB columns for the report's variable-length sections and a separate `progress_photos` JSONB field. Photos are currently compressed to JPEG data URLs in the browser, not uploaded to Storage.
- **Manpower:** UI field names can be mapped to `manpower_records`, with one explicit normalization required: UI `type` versus DB `manpower_type`.
- **Subcontractors:** the database has a clear normalized parent chain and invoice metadata fields. The exact full UI object payload still needs a dedicated handler-level pass before an import mapping is approved.
- **Equipment, Project Todos, and Management modules:** live table columns are confirmed. Exact frontend payload-to-column mapping is not yet complete and must not be guessed.
- **Project Progress Picture Links:** the database allows only one row per project (verified previously); the UI's actual cardinality and edit workflow still require business confirmation.

No payload import, persistence adapter, schema migration, RLS change, Storage policy, Auth provisioning, or production deployment was performed.

## 2. Verified module mappings

### 2.1 Payments

**Frontend evidence**
- Payment row UI exposes `paymentNumber`, `paymentType`, `contractor`, `invoiceValue`, `whtAmount`, `paymentReceived`, and `paymentDate`.
- The UI derives payable amount as `max(0, invoiceValue - whtAmount)` and balance from payable amount less payment received.
- `updatePaymentField` and `updatePaymentAmount` mutate the project-local payment object and call `persist()`.
- `addPaymentRow` appends a payment object; invoice upload/replace handlers use FileReader and store `invoiceFileData`/file metadata in the project object.
- This is local project-object persistence, not a Supabase write.

**Database target: `payments`**
- Parent: required `project_id` UUID.
- Direct field mapping:
  - `paymentNumber` → `payment_number`
  - `paymentType` → `payment_type`
  - `contractor` → `contractor`
  - `invoiceValue` → `invoice_value`
  - `whtAmount` → `wht_amount`
  - `paymentReceived` → `payment_received`
  - `paymentDate` → `payment_date`
  - invoice filename/type → `file_name`, `file_type`
  - legacy browser file data → `legacy_invoice_file_data` only as a temporary migration/compatibility field, not as the desired long-term binary store
  - private Storage object key → `storage_path`
- Database also contains `payable_amount`, `balance`, and `payment_status`. The UI calculates payable/balance/status; a future implementation must define one authoritative calculation contract and prevent stale client-supplied derived values. Do not assume these are generated columns; they are nullable ordinary columns in the inspected schema.
- Numeric inputs must be parsed as numbers before writing numeric columns. Preserve decimal precision and avoid locale-formatted strings (commas) in database payloads.

**Open implementation point:** inspect the complete payment create/update/delete lifecycle and define invoice replacement cleanup semantics before wiring Storage. Never delete a Storage object based only on a browser-supplied path.

### 2.2 Weekly Reports

**Frontend evidence**
- Weekly report state includes `weekNumber`, `reportDate`, `startDate`, `endDate`, `projectManager`, and structured sections.
- Report UI contains weather, work progress, manpower, equipment deployment, materials, site issues, HSE, review/approval, and progress photographs.
- Reporting dates are normalized by the UI to Saturday–Friday.
- Weekly progress photos are compressed in-browser to JPEG data URLs (maximum 1400 × 1000 pixels, quality 0.78) and held in `weeklyProgressPhotosDraft`; this is not a Storage upload.
- The frontend chooses equipment/manpower information from project module data when constructing report sections; avoid duplicating or silently reinterpreting these snapshots.

**Database target: `weekly_reports`**
- Required: `project_id`, `week_number`, `report_date`, `start_date`, `end_date`.
- Scalar mapping:
  - `weekNumber` → `week_number`
  - `reportDate` → `report_date`
  - `startDate` → `start_date`
  - `endDate` → `end_date`
  - `projectManager` → `project_manager`
- Structured JSONB sections:
  - weather → `weather`
  - work progress → `work_progress`
  - manpower → `manpower`
  - equipment → `equipment`
  - materials → `materials`
  - site issues → `site_issues`
  - HSE → `hse`
  - review/approval → `review_approval`
  - progress photos → `progress_photos`
- Additional scalar fields include `rain_stoppage_hours`, `overall_weather`, and `status`.
- JSONB values must be preserved structurally; do not flatten them into text or invent child tables without a separate design decision.

**Blocking uniqueness question:** live unique constraint is `UNIQUE(project_id, week_number)`, not `UNIQUE(project_id, year, week_number)`. The current audit did not find a duplicate project/week across ISO years, but this does not establish that week numbers are globally unique for the entire project lifetime. Confirm whether week 1 may recur in a later calendar/ISO year before retaining or changing this constraint. No change is proposed here.

**Photo migration:** extract each data URL to bytes, validate MIME/size, upload to private Storage, then replace the embedded image payload in the report JSON with safe metadata/path references under an approved versioned contract. Keep a recoverable source export until counts and checksums are reconciled.

### 2.3 Manpower

**Frontend evidence**
- Project-local array: `project.manpowerRecords`.
- UI fields observed: `startDate`, `endDate`, `workStage`, `scope`, `type`, `trade`, `company`, `manpower`, `remarks`.
- UI uses `type === "Subcontractor"` to distinguish subcontractor manpower in its summary logic.
- Updates call the project-local persistence routine.

**Database target: `manpower_records`**
- Required parent: `project_id`.
- Mapping:
  - `startDate` → `start_date`
  - `endDate` → `end_date`
  - `workStage` → `work_stage`
  - `scope` → `scope`
  - UI `type` → DB `manpower_type` (explicit field-name normalization)
  - `trade` → `trade`
  - `company` → `company`
  - `manpower` → `manpower` (integer)
  - `remarks` → `remarks`
- Existing database default for `manpower_type` is `Direct`; import should preserve an explicit UI value where present and use the default only when the source value is genuinely absent and the business rule permits it.
- Validate integer/non-negative headcount before insert/update.

### 2.4 Subcontractors and progress stages

**Verified database parent chain**
`subcontractors.project_id → projects.id`  
`subcontractor_work_items.subcontractor_id → subcontractors.id`  
`subcontractor_progress_stages.work_item_id → subcontractor_work_items.id`

**Verified target fields**
- `subcontractors`: `legacy_id`, `project_id`, `trade`, `name`, `contract_no`, `contact_person`, `phone`, `contract_amount`, `start_date`, `completion_date`, `status`, `notes`, `created_by`.
- `subcontractor_work_items`: `legacy_id`, `subcontractor_id`, `name`, `expected_qty`, `unit`, `rate`.
- `subcontractor_progress_stages`: `legacy_id`, `work_item_id`, `stage_no`, `stage_date`, `executed_qty`, `paid`, `invoice_no`, `invoice_file_name`, `invoice_file_type`, `invoice_storage_path`.

**Attachment rule**
- Stage invoice files must be migrated to private Storage; retain filename/type metadata and store the returned object key in `invoice_storage_path`.
- Authorization must resolve the entire parent chain to the project. Do not authorize a stage by accepting a client-supplied project ID without verifying the linked work item and subcontractor.
- Preserve legacy identifiers in `legacy_id` to support deterministic reconciliation, but do not treat legacy IDs as authorization credentials.

**Mapping status:** schema and parent chain are verified; complete UI handler/property mapping remains pending. Do not import or infer missing fields until the subcontractor create/edit/stage handlers are fully inspected.

### 2.5 Equipment

**Verified database target: `equipment`**
- Required: `project_id`, `name`.
- Optional fields: `legacy_equipment_id`, `type`, `brand_model`, `ownership`, `location`, `status`, `mobilization_date`, `deployment_status`, `demobilization_date`, `notes`, `created_by`.
- Existing schema distinguishes `status` from `deployment_status`; do not collapse them into one field. The UI and its status lifecycle must be checked against both before mapping.
- Weekly Report UI reads project equipment and references equipment `name` and `deploymentStatus` in its deployment matching logic. This is evidence of a project-local UI property, not proof that all equipment fields map one-to-one.
- **Mapping status:** database schema verified; full equipment create/edit/delete payload mapping pending.

### 2.6 Project Todos

**Verified database target: `project_todos`**
- Required: `project_id`, `title`, `status`.
- Optional: `legacy_id`, `description`, `assigned_to`, `due_date`, `notes`, `completed_at`, `created_by`.
- **Mapping status:** schema verified; frontend handlers and exact property names not yet audited. No guessed payload mapping is approved.

### 2.7 Project Progress Picture Links

**Verified database target: `project_progress_picture_links`**
- Required: `project_id`, `drive_url`; includes creator and timestamps.
- A previously verified unique constraint permits only one row per project.
- **Blocking business decision:** confirm whether the product requirement is one current Drive link per project or multiple historical links/revisions. Do not change the unique constraint or design import behavior until confirmed.

### 2.8 Management Tasks, Meetings, Instructions

These tables are company-level management records in the inspected schema; they do not carry `project_id`.

**management_tasks**
- Required: `title`, `assigned_to`.
- Optional: `description`, `priority`, `status`, `start_date`, `due_date`, `remarks`, `created_date`, `completed_date`, `created_by`.
- Existing `assigned_to` is text; a separate identity migration was drafted to add UUID identity support without discarding the legacy text value.

**management_meetings**
- Required: `title`, `meeting_date`, `meeting_time`, `organizer`, `attendees` (JSONB).
- Optional: `location`, `agenda`, `status`, `remarks`, `created_date`, notification timestamps, `created_by`.
- Attendee data is currently represented as JSONB in the live table; a normalized participant relation was included in a draft migration. That migration has not been applied. Decide the canonical read/write representation before frontend integration.

**management_instructions**
- Required: `sender`, `recipient_names`, `title`, `description`.
- Optional: `instruction_type`, `priority`, `due_date`, `status`, `acknowledgement`, `created_by`.
- Recipient rows are represented in `management_instruction_recipients` with `instruction_id`, `recipient_name`, `recipient_type`, acknowledgement/status and completion metadata.
- Existing text names must not be silently converted to Auth UUIDs. Resolve identities only against verified active Auth/profile identities; preserve legacy display text where no reliable match exists.
- The drafted identity migration adds identity columns but has not been applied.

**Mapping status:** schema confirmed; full frontend payload and lifecycle mapping still pending.

## 3. Data migration contract

1. Export each browser's `alm_projects` localStorage value and every relevant IndexedDB database from the browser profile that currently holds the data. Browser-local data on one machine is not assumed to exist on another.
2. Generate a manifest containing export timestamp, source browser/profile label, module, record count, legacy IDs, attachment count, byte size and SHA-256 checksum for every extracted file.
3. Preserve raw exports read-only. Never overwrite the only original local copy during migration.
4. Resolve every legacy project ID to exactly one Supabase `projects.id`; stop on ambiguous or missing matches.
5. Import parent records before children: projects → subcontractors → work items → progress stages; projects → weekly reports/payments/equipment/manpower/todos; tender → folders → documents.
6. Upload private file objects and verify byte size/checksum before writing final metadata paths. Use a staging prefix or approved deterministic key scheme; do not assume legacy `MANHATTAN/...` paths conform to a future UUID-based scheme.
7. Make imports idempotent using preserved legacy IDs and explicit source-system keys. Never use display names alone as deduplication keys.
8. Reconcile source and destination counts, numeric totals, parent links, and attachment checksums. Produce an exception report for every skipped/ambiguous record.
9. Keep browser exports and legacy Storage objects until formal sign-off after cross-device validation and backup/restore testing.

## 4. Unresolved decisions / blockers

- Weekly Reports: does `week_number` repeat annually for the same project? Current unique constraint omits year.
- Progress Picture Links: one active link per project or multiple historical links?
- Equipment: exact UI mapping for `status` versus `deployment_status`.
- Subcontractors: complete UI property/handler mapping and treatment of legacy invoice data.
- Management: canonical UUID identity handling and attendee/recipient normalization.
- Project Todos: exact UI handler/property mapping.
- Payments: authoritative calculation of `payable_amount`, `balance`, and `payment_status`; invoice binary migration lifecycle.
- Browser exports: source browser inventory and whether all staff-held local copies need collection.

## 5. Safety and implementation boundary

This document records read-only findings and a proposed migration contract. It does not authorize or perform:
- Supabase DDL/DML or migration application;
- RLS, Storage, grants, or Auth changes;
- production data imports or object uploads;
- frontend code changes;
- merging to `main`, GitHub Pages deployment, or production cutover.

The existing broad business-table and Storage policies remain a known production security blocker. A production cutover must wait for reviewed least-privilege policies and negative authorization tests.
