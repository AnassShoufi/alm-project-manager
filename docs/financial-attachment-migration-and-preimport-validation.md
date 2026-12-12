# ALM ERP — Financial Attachments, Import Dependency Graph & Pre-Import Validation Checklist

**Date:** 12 December 2026  
**Branch:** `alm-erp-production`  
**Frontend source SHA:** `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`  
**Database evidence:** live PostgreSQL column catalog read-only inspection, plus existing constraint/relationship audits.  
**Execution status:** documentation only; no frontend or database writes.

## 1. Payments — invoice attachment lifecycle

Frontend source:
- Payment records are nested in `project.payments[]`.
- Invoice file is currently held as a data URL on `payment.fileData` (view code also accepts legacy `invoiceFileData`).
- Upload accepts PDF, uses FileReader/readAsDataURL, and persists the data URL inside the project JSON/localStorage.
- Replace invoice uses the same upload path; no IndexedDB file database is used for payment invoices.
- UI fields include `paymentNumber`, `paymentType`, `contractor`, `invoiceValue`, `whtAmount`, `paymentReceived`, `paymentDate` and invoice file name/type/data.

Live `payments` table columns:
- `id` uuid NOT NULL; `legacy_id` text NULL; `project_id` uuid NOT NULL.
- `payment_number`, `payment_type`, `contractor`.
- `invoice_value` numeric NOT NULL; `wht_amount` numeric NOT NULL; `payment_received` numeric NOT NULL.
- `payable_amount`, `balance`, `payment_status`, `payment_date`.
- `file_name`, `file_type`, `legacy_invoice_file_data`, `storage_path`, `created_by`, timestamps.

Mapping:
- legacy payment ID → `legacy_id`; `project_id` derived from verified project.
- `paymentNumber` → `payment_number`; `paymentType` → `payment_type`; `contractor` → `contractor`; financial fields to matching snake_case columns; `paymentDate` → `payment_date`.
- `fileName` → `file_name`; `fileType` → `file_type`; data URL must be decoded and staged as a PDF, then uploaded to private Storage; object key → `storage_path`.
- Do not retain base64 in the production row as the normal file source. The legacy column exists but should only be populated if a specifically approved rollback/temporary retention plan requires it.

### Financial calculation rule — needs one authoritative implementation

The UI currently calculates:
`payableAmount = max(0, invoiceValue - whtAmount)`
`balance = payableAmount - paymentReceived`

The frontend status calculation is based on the payable/received/balance values. Treat these as existing application business logic, not a database-generated invariant: the inspected table has stored numeric columns for payable and balance and no computed-column evidence was established in this catalog query. The future server-side write path must calculate and validate these values consistently, rather than trusting client-supplied totals. Do not silently clamp or change historical values during migration; compare stored/derived results and log differences.

## 2. Variations and payment stages — PDF lifecycle

Frontend structure:
`project.variations[] → variation.paymentStages[]`.

Observed stage properties include:
- `id`, `invoiceValue`, `whtAmount`, `paymentReceived` (with legacy compatibility property `receivedValue`), `invoiceDate`, `receivedDate`, `fileId`, `fileName`, `fileType`.
- PDF is stored in `ALM_Variation_Files/files` as `{id,name,type,blob}`.
- Stage row stores file reference and metadata; replacement writes new binary first, persists the new reference, and then attempts to delete the old binary.
- Delete stage removes stage metadata before attempting file cleanup.
- The delete helper can log and swallow file deletion errors unless `throwOnError` is requested; replacement's old-file cleanup may therefore leave orphaned files.

Live database:
- `variations`: UUID `id`, `legacy_id` text, `project_id` UUID NOT NULL, `variation_number` text NOT NULL, `variation_type`, `description`, `contractor`, `submitted_value` numeric NOT NULL, `wht_amount` numeric NOT NULL, `payable_amount`, `status` NOT NULL, creator/timestamps.
- `variation_payment_stages`: UUID `id`, `legacy_stage_id` text, `variation_id` UUID NOT NULL, `invoice_value` numeric NOT NULL, `wht_amount` numeric NOT NULL, `payable_amount`, `payment_received` numeric NOT NULL, `invoice_date`, `received_date`, `file_id` text, `file_name`, `file_type`, `storage_path`, timestamps.

Mapping:
- Variation legacy ID → `variations.legacy_id`; project relation derived from verified parent.
- Stage legacy ID → `variation_payment_stages.legacy_stage_id`; stage parent → generated/known `variation_id`.
- `invoiceValue` → `invoice_value`; `whtAmount` → `wht_amount`; `paymentReceived` or legacy `receivedValue` → `payment_received` using an explicit precedence rule (if both exist and differ, quarantine for review); `invoiceDate` → `invoice_date`; `receivedDate` → `received_date`.
- `fileId`, `fileName`, `fileType` → `file_id`, `file_name`, `file_type`; extracted PDF → private Storage; object key → `storage_path`.
- Preserve original legacy file ID as source reference. Do not rely on IndexedDB key as a globally unique identifier across all browser profiles.

### Financial values

The current stage UI computes payable as `max(0, invoiceValue - whtAmount)`, balance as payable less received, and a financial status from these values. Main variation values are summarized from stages in parts of the UI. The target schema stores `submitted_value`, `wht_amount`, `payable_amount`, `invoice_value`, `payment_received`, etc.; no DB generated-column behavior was proven by this audit. Server-side validation must be defined before production write enablement.

## 3. Complete source file inventory and binary sources

| Source | Metadata source | Binary source | Target table |
|---|---|---|---|
| Documents | `project.documents[]` | `ALM_Documents_Files/files` | `documents` |
| Drawings | `project.drawings[]` | `ALM_Drawings_Files/files` | `drawings` |
| Reports | `project.reports[]` | `ALM_Reports_Files/files` | `report_files` |
| BOQ | `project.boqs[]` | `fileData` data URL in project JSON | `boq_files` |
| Payments | `project.payments[]` | `fileData` data URL in project JSON | `payments` |
| Variation stages | `project.variations[].paymentStages[]` | `ALM_Variation_Files/files` | `variation_payment_stages` |
| Subcontractor stages | nested stage object | `invoiceFileData` data URL | `subcontractor_progress_stages` |
| Tender documents | `localStorage["alm_tenders"]` nested docs | `ALM_Tenders_Files/files` | `tender_documents` |
| Weekly progress photos | `project.weeklyReports[]` JSON payload | image data URL in report photo object | `weekly_reports.progress_photos` JSONB |
| Company logo / flagship | ALM localStorage keys | data URL | branding destination not yet identified in schema |
| Progress Pictures | `project.progressPicturesDriveUrl` | external Google Drive folder; no local binary in this module | `project_progress_picture_links` |

**Consequence:** a file migration must cover both IndexedDB Blob records and data URLs nested inside localStorage/project JSON. Exporting only IndexedDB is incomplete.

## 4. Parent-first import dependency graph

```text
Verified Auth identities / role grants (after approval)
                    |
                    v
             Projects (existing UUIDs)
                    |
        +-----------+----------------------------+
        |           |             |              |
        v           v             v              v
   Folder trees  Subcontractors  Variations   Other project rows
        |           |             |              |
        v           v             v              v
 Documents /     Work Items    Payment Stages  Equipment / Todos /
 Drawings /         |             |            Payments / Weekly Reports
 Reports / BOQ      v             v              |
        |          Stage       PDF objects       |
        v          invoices      |               |
   File objects      |            |               |
        +------------+------------+---------------+
                             |
                      Reconciliation

Tenders (company-wide parent)
        |
        v
 Tender folders
        |
        v
 Tender document metadata + private file objects

Management Instructions
        |
        v
 Management Instruction Recipients

Management Tasks and Meetings are independent company-wide records.
```

Notes:
- Existing project UUIDs must be confirmed before importing child rows.
- Folder parents must be imported in hierarchy order; root folders map to NULL only if that is how the target FK is defined.
- Files may be uploaded before or after metadata rows depending on the chosen importer design, but metadata must not point to a Storage object until upload and checksum verification succeed.
- Tender authorization is separate from project authorization.
- Management recipient children require the generated instruction UUID.

## 5. Pre-import validation checklist (must be executable in dry-run mode)

### A. Source completeness
- [ ] Export every known staff browser profile that may contain unique ALM data.
- [ ] Record browser/profile/device label and UTC export timestamp.
- [ ] Verify backup `format`, `formatVersion`, file size and JSON parse.
- [ ] Verify expected ALM localStorage keys exist; list absent optional keys explicitly.
- [ ] Verify each IndexedDB database and `files` object store is present where expected.
- [ ] Confirm backup database names exactly match the five source databases.
- [ ] Create SHA-256 for each original backup and keep originals immutable.

### B. Record integrity
- [ ] Count project records and nested records per project/module.
- [ ] Detect duplicate legacy IDs within each source profile and across profiles.
- [ ] Build a source-profile namespace for legacy file IDs and metadata IDs.
- [ ] Validate required fields, date formats, numeric values and enum/status domains.
- [ ] Detect orphan metadata references and unreferenced file blobs.
- [ ] Detect missing/cyclic folder parents and duplicate folder IDs.
- [ ] Confirm all project-owned records resolve to one verified project UUID.
- [ ] Confirm all tender-owned records resolve to one verified tender UUID.

### C. Financial validation
- [ ] Compare `payable = max(0, invoice - WHT)` for each payment and stage.
- [ ] Compare `balance = payable - received`; preserve negative balance/overpayment if source semantics allow.
- [ ] Compare variation submitted values and stage totals; do not assume equality unless business rules confirm.
- [ ] Flag negative/invalid monetary values and nonnumeric strings.
- [ ] Record all calculated-vs-stored differences; never overwrite source values silently.

### D. File validation
- [ ] Decode every data URL and reject malformed base64.
- [ ] Compare declared MIME/type with file signature where practical.
- [ ] Check extension, file name, byte size and zero-byte files.
- [ ] Compute SHA-256 for every extracted binary.
- [ ] Verify one-to-one metadata/file references or explicitly document shared references.
- [ ] Verify Storage upload object size and checksum before saving `storage_path`.
- [ ] Confirm private bucket access through negative tests for unauthorized users.

### E. Import/reconciliation
- [ ] Run dry-run with no writes and produce an exception report.
- [ ] Confirm idempotency key strategy and resumable batch ledger.
- [ ] Import parent records before children.
- [ ] Stop on unresolved FK, required-field or unique-constraint errors.
- [ ] Reconcile row counts and financial aggregates by project/module.
- [ ] Reconcile attachment counts and checksums.
- [ ] Test role, project, tender and Storage authorization for positive and negative cases.
- [ ] Obtain explicit approval before first non-production write test.

## 6. Outstanding design decisions

1. Should the production system calculate financial values only on the server, and should the database enforce payable/balance consistency with constraints or triggers?
2. How should duplicate legacy IDs from different browser profiles be namespaced and resolved?
3. Where should company logo and flagship image metadata live? No matching branding table was established in the inspected schema.
4. Should tender Drive links remain external links or be replaced with managed private Storage uploads?
5. Which browser profiles are authoritative for conflicting records, and who signs off conflicts?

## 7. Explicit safety boundary

No live records were modified. No migrations were applied. No files were uploaded or deleted. No Auth provisioning, RLS/Storage policy change, frontend code change, merge or deployment occurred. All work remains documentation on `alm-erp-production`.
