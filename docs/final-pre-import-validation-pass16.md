# ALM ERP Pass 16 – Final pre-import validation

Date: 2026-12-14
Branch: `supabase-integration`
Project: `wzgwpzzdurccghdudedi`
Target live project: MANHATTAN / `ce8b1b1c-2ea9-4880-93da-a9cff9f28661`

## Work performed
- Parsed the exact uploaded backup `ALM_ERP_Full_Backup_2026-12-14T20-24-37-959Z.json`.
- Inspected live PostgreSQL constraints (PK, FK, UNIQUE, CHECK) for the project and child tables.
- Queried live row counts for MANHATTAN.
- Ran the local Node test suite in `alm-mock-adapter`.

## Test result
`node --test`: **13 passed, 0 failed**.
Coverage includes backup parsing, explicit project UUID mapping, refusal to guess a missing UUID, project status validation, negative payment rejection, equipment enum validation, payment amount representation, variation parsing, and weekly report flagging.

This validates the currently implemented offline adapter/tests only. It does not prove every backup field is import-ready or that the live app is integrated.

## Critical live-vs-backup reconciliation
For MANHATTAN, live counts currently are:
| Table | Live rows | Backup rows |
|---|---:|---:|
| boq_folders | 5 | 5 |
| document_folders | 3 | 3 |
| drawing_folders | 8 | 8 |
| report_folders | 6 | 6 |
| boq_files | 4 | 4 |
| report_files | 1 | 1 |
| documents | 0 | 2 |
| drawings | 0 | 3 |
| weekly_reports | 0 | 3 |
| payments | 0 | 6 |
| variations | 0 | 3 |
| subcontractors | 0 | 3 |
| manpower_records | 0 | 11 |
| equipment | 0 | 12 |
| project_todos | 0 | 4 |

### Import implication
- Folder rows already exist in live DB with counts matching the backup. Do not reinsert them.
- BOQ and report metadata rows already exist with counts matching the backup. Do not reinsert them; next check must compare each row's legacy ID, filename, folder ID, and storage_path before treating them as reconciled.
- Documents, drawings, weekly reports, payments, variations, subcontractors, manpower, equipment and project To-Dos have zero live rows for MANHATTAN and are candidates for a controlled migration after payload validation.
- This is not an authorization to insert anything.

## Database constraint findings relevant to the payload
- Project status is restricted to `Active`, `Delayed`, `On Hold`, `Completed`; progress must be 0–100.
- Equipment status is restricted to `Operational`, `Under Maintenance`, `Out of Service`, `Available`; deployment status is restricted to `On Site`, `In Transit`, `Standby`, `Demobilized`.
- Weekly reports require positive week_number, non-negative rain_stoppage_hours, end_date >= start_date, and unique (project_id, week_number).
- Variation status is restricted to `Draft`, `Submitted`, `Under Review`, `Approved`, `Rejected`; variation_number is unique per project.
- Tender documents require non-negative revision and status `Submitted` or `Under Review`.
- Several metadata tables use composite project/folder foreign keys. Folders must exist before child metadata.
- Child subcontractor stages require valid parent work items and unique (work_item_id, stage_no).
- Numeric columns declared NOT NULL cannot receive blank strings or null values.

## Remaining blockers
1. Project `gjfgh` has no confirmed live UUID. Exclude it until explicitly resolved.
2. Some variation payment-stage financial fields are blank strings. Do not coerce blanks to zero. Obtain source clarification or preserve the record as a flagged non-importable item.
3. Document and drawing binaries are incomplete in the backup; file IDs alone do not establish that bytes exist in Storage.
4. The document/report/payment shared-file references and title/filename inconsistencies documented in Pass 15 remain unresolved.
5. The three JPEG progress photos are not present in the current live Storage object inventory; no upload performed.
6. Need exact row-level comparison of existing BOQ/report metadata against backup before final import plan.

## Recommended next step: Pass 17
Perform row-by-row comparison of existing live folders, BOQ files and report files against backup, including composite folder IDs and storage paths. Then generate a delta-only import manifest that explicitly separates:
- already-present records (skip),
- safe new metadata records,
- records requiring source clarification,
- binary objects requiring upload approval.

## Safety record
All live database operations in this pass were SELECT-only. No inserts, updates, deletes, Storage uploads, schema changes, migrations, RLS policy edits, or application HTML changes were performed.
