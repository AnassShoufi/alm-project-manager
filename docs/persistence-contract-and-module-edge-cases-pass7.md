# ALM ERP — Persistence Contract & Module Edge-Case Audit (Pass 7)

**Branch:** `supabase-integration`  
**Frontend inspected:** `index.html` at the branch snapshot previously inventoried (69,434 lines).  
**Purpose:** Record source-confirmed save/update/delete behavior and adapter requirements before any frontend integration.  
**Safety:** Read-only inspection only. No application code, database, Storage, Auth, policy, or deployment changes.

## 1. Source-confirmed module behavior

### Weekly Reports
- Reports are stored under `project.weeklyReports[index]`; edit opens the existing report object in the weekly report form.
- The form reads equipment from `project.equipment`, selecting equipment whose `deploymentStatus` is `On Site`.
- Progress photos are staged as objects with `image` (or `src`), `activity`, `location`, `date`, and `remarks`.
- HSE payload supports `incidents[]`, `observations[]`, and `correctiveActions[]`; legacy scalar observation/action values are normalized into arrays for the form.
- Review/approval payload is nested in `reviewApproval`, with `preparedBy`, `reviewedBy`, and `approvedBy`.
- Database `weekly_reports` has JSONB fields for weather, work_progress, manpower, equipment, materials, site_issues, hse, review_approval, and progress_photos. Exact form-submit serialization for every nested field still needs a dedicated pass; do not flatten or discard these structures.

### Equipment
- Weekly Reports directly depend on the equipment module's `deploymentStatus` values; the weekly report equipment selector only includes `On Site`.
- Database equipment condition `status` and deployment `deployment_status` are separate columns and separate controlled vocabularies. The adapter must not merge them.
- Exact equipment create/edit/delete payloads and all optional source properties have not yet been fully field-verified in this pass.

### Manpower
- The source creates `project.manpowerRecords[]` objects with:
  `id` = `MP-<timestamp>-<random>`, `startDate`, `endDate`, `workStage`, `scope`, `type` (default `Direct`), `trade`, `company`, `manpower` (numeric, default 0), and `remarks`.
- `project.manpowerAsOfDate` is a separate project-level display/reporting setting and is not itself a manpower record.
- UI update logic clamps `manpower` to a non-negative number; other fields are assigned as entered.
- DB column is `manpower_type`, whereas UI source field is `type`. Explicit conversion is required. Preserve the legacy record ID in `legacy_id`.

### Payments
- Payment records are nested in `project.payments[]`.
- Generic field updates persist the supplied value; money updates pass through `parsePaymentMoney()` and persist a numeric value.
- UI calculation uses `payable = max(0, invoiceValue - whtAmount)` and `balance = payable - paymentReceived`. Status is derived separately by `getPaymentStatus(payment)`.
- Adapter must persist numeric values only, avoid currency-formatted display strings, and preserve the database's generated payable/balance/status derivation unless a deliberate, tested synchronization contract is adopted.
- The full payment creation payload and invoice attachment lifecycle remain to be inspected.

### Variations and payment-stage attachments
- Variations are nested in `project.variations[]`; each variation contains `paymentStages[]`.
- Payment-stage PDF records are stored in `ALM_Variation_Files` with keyPath `id`; the stage metadata stores `fileId`, `fileName`, and `fileType`.
- On stage deletion, the source first removes the stage from the project object and persists, then checks whether the file ID is still referenced elsewhere before deleting the IndexedDB object.
- On replacement, source saves the new PDF, updates stage metadata, persists, and then deletes the old PDF only if it is no longer referenced.
- The Supabase adapter must preserve the same reference-count/last-reference cleanup behavior. Never delete a shared object solely because one stage was removed.

### Reports
- Report upload creates a `report_file_<timestamp>_<random>` legacy record ID and a separate `report_file_<timestamp>_<random>` file ID.
- The binary is written to `ALM_Reports_Files` before report metadata is appended to `project.reports[]`.
- Metadata includes `id`, `folderId`, `title`, `fileName`, `fileType`, `uploadedBy`, `date`, and `fileId`.
- The database `report_files` table has `legacy_id`, `legacy_file_id`, and `storage_path`; retain the two legacy identifiers separately. The adapter must not assume metadata ID and binary file ID are identical.

### Tenders
- Tender metadata is persisted separately through `persistTenders()`; tender binary files are in `ALM_Tenders_Files` using out-of-line IndexedDB keys.
- This remains a separate authorization domain. Only the explicit allow-list users may view/create; no tender edit/delete should be surfaced under the currently approved rules.

### Management
- Task IDs use `mtask-<timestamp>-<random>`; meeting IDs use `meeting-<timestamp>-<random>`.
- Task fields confirmed in source: `title`, `description`, `assignedTo`, `priority`, `status`, `startDate`, `dueDate`, `remarks`, `createdDate`, `completedDate`.
- Meeting fields confirmed in source: `title`, `date`, `time`, `organizer`, `attendees[]`, `location`, `agenda`, `status`, `remarks`, `createdDate`, `notification24SentAt`, `notification2SentAt`.
- Editing a meeting resets notification markers when date/time changes or when a non-scheduled meeting becomes Scheduled.
- `alm_management_notification_user` is a local notification preference, not meeting/task business data.
- Management task assignee, meeting organizer, and attendees are currently display-name/text oriented. Do not infer Auth UUIDs from names.

## 2. Important adapter requirements

1. **Legacy ID mapping:** all browser-generated IDs must be retained in legacy columns or an explicit mapping table; they are not PostgreSQL UUIDs.
2. **Nested records:** create/update/delete operations must be parent-aware and transactional where possible. Parent project UUID must be resolved before child writes.
3. **Files:** keep separate business-record IDs and file IDs; write private Storage objects using deterministic, unique paths and persist the exact path in metadata.
4. **File deletion:** delete the Storage object only after all references are checked and the metadata transaction has succeeded. Prefer deferred cleanup/outbox semantics for partial failures.
5. **Dates and times:** normalize date-only values to SQL `date`; meeting time to `time`; notification markers to `timestamptz`. Avoid timezone conversion of date-only fields.
6. **JSONB:** preserve weekly report nested structures and arrays. Validate JSON shape before sending.
7. **No stale project snapshot writes:** current global `persist()` serializes browser project objects. A cloud adapter must write only the changed record/collection and must not replace a newer project snapshot with stale local state.

## 3. Remaining unresolved items (do not assume)

- Exact Weekly Report save handler and complete JSONB serialization map.
- Equipment create/edit/delete payload and all status option values as rendered by the module.
- Payment create/edit/delete payload, invoice file data shape, and exact attachment DB lifecycle.
- Full Variation parent create/edit payload and stage create/update payload.
- BOQ file Data URL conversion and all BOQ metadata fields.
- Documents and Drawings folder/file mutation rollback paths, including the dual drawing persistence path previously observed.
- Exact storage path naming convention for every module and a safe migration map from existing IndexedDB IDs.
- Whether any module permits multiple records to reference the same binary file outside the explicitly inspected Variation cleanup path.

These are marked unresolved because the current source extracts do not yet establish them end-to-end.

## 4. Recommended next phase

Before touching `index.html`, prepare a formal repository contract for each module with:
- browser payload → database column mapping;
- insert/update/delete ordering;
- legacy-ID resolution;
- Storage upload/replace/delete lifecycle;
- error rollback and retry rules;
- concurrency/version handling;
- authorization check and negative test cases.

Then build a zero-cost local/mock adapter test harness using exported backup fixtures. Do not create a paid Supabase branch, and do not run any production migration as part of this work.

## 5. Non-actions

No `index.html` edits, SQL execution, database writes, RLS/Storage changes, Auth changes, file uploads/deletions, branch merges, or deployment occurred.
