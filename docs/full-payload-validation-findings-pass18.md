# ALM ERP Pass 18 – Full payload validation findings

## Scope
Inspected the exact uploaded full backup for MANHATTAN (legacy project ID 1), ran the existing offline Node tests, and compared relevant payload fields against live Supabase column definitions and CHECK/UNIQUE/FK constraints. No live writes were performed.

## Test execution
Command: `node --test` in `/mnt/data/alm-mock-adapter`.
Result: **13 passed, 0 failed**.
Important limitation: passing tests only exercise the current adapter behavior; they do not establish lossless conversion or import readiness.

## Critical findings

### A. Current adapter is not lossless for finance
The current `adapter-real.mjs` numeric helper `n()` maps both missing and empty-string values to zero. That behavior is unsafe for ambiguous financial fields.
- Payment #4 has no `whtAmount` field in the backup. Adapter output becomes WHT = 0.
- Variation V-001 payment stage 2 has `whtAmount: ""`. Adapter output becomes WHT = 0.
- Blank values are not evidence that the commercial amount was zero. Keep these records blocked until confirmed or represent them as explicit validation exceptions.
- Payment #3 has no stable legacy `id`; adapter synthesizes `payment-number-3`. This is deterministic but must be recorded as a migration-only identifier.
- Payment source objects use `paymentNo` / `type` in older fields and `paymentNumber` / `paymentType` in newer entries. Adapter currently reads `paymentNumber` / `paymentType`; use explicit fallback mapping and retain source fields for audit.
- The payment schema requires `invoice_value`, `wht_amount`, `payment_received` NOT NULL. The payload must not silently default absent WHT to zero.

### B. Variation model has data not represented in live schema
- Source contains `approvedValue`, `payableAmount`, `paymentReceived`, and `whtAmount` at variation level.
- Live `variations` columns include `submitted_value`, `wht_amount`, `payable_amount`, but no `approved_value` and no top-level `payment_received`.
- Existing adapter omits `approvedValue` and top-level payable/paymentReceived from transformed variation rows.
- Variation V-001 stage 2 has blank WHT; stage invoice value and payment received are present.
- V-002 and V-003 stages have blank `payableAmount` values; the stage table allows payable_amount NULL, so preserve as NULL (not zero) unless recomputed by an approved business rule.
- V-001 has a stage invoice file reference but blank fileData; the source PDF reference exists elsewhere but was not proven to be the same intended invoice binary. Do not infer.
- Need an approved mapping decision for approvedValue and top-level paymentReceived (e.g. extend schema vs preserve in an archival JSON field); no schema change made.

### C. Weekly Reports are not transformed
- Backup contains 3 weekly reports.
- Existing adapter only adds warnings and does not create weekly_reports payload rows.
- Live table requires non-null week_number, report_date, start_date, end_date, rain_stoppage_hours, and non-null JSONB sections: weather, work_progress, manpower, equipment, materials, site_issues, hse, review_approval, progress_photos, status.
- Backup contains nested progress photo Data URLs. Do not put large image data URLs directly into JSONB without an explicit design; upload binaries to private Storage and replace image references with Storage paths/URLs.
- Empty date strings in report subfields must be preserved as null/empty according to field meaning; don't coerce unknowns into dates.

### D. Subcontractor hierarchy is not transformed by current adapter
- Backup contains 3 subcontractors, 3 work items, 3 progress stages.
- Current `adapter-real.mjs` has no transformation for subcontractors/work items/stages.
- Live schema requires non-null contract_amount, work-item expected_qty and rate, stage executed_qty and paid, and FK order subcontractor → work item → stage.
- At least one stage has `paid=0`, which is an explicit source value and can be retained.
- Do not infer executedWork from sum of stages without confirming business semantics.

### E. Equipment and manpower quality
- Equipment: 12 rows. Status/deployment values inspected are within live CHECK enum sets.
- Duplicate equipment legacy IDs exist in source: `Rol003` appears twice and `Rol005` appears twice. The current schema does not declare a unique constraint on `legacy_equipment_id`; preserve separate records with distinct generated UUIDs and retain duplicate legacy IDs as a warning, not a merge key.
- Equipment records have valid mobilization dates; one record has demobilization date earlier than a later record's context but no DB check currently rejects it. Preserve exact source dates.
- Manpower: 11 rows. Nine rows contain actual trade/manpower details; two rows are blank placeholders with manpower=0 and blank dates/trade/company. Since `manpower_type` and `manpower` are NOT NULL, they are technically representable only if type default is explicitly chosen; do not discard placeholders or fabricate dates. Flag them for business decision.
- Non-empty manpower counts are non-negative integers; source has separate `count` and `manpower` fields. Current adapter uses `manpower`; retain both in audit metadata if counts have different meanings.

### F. Project To-Dos are not transformed
- Backup contains 4 project To-Dos.
- Current adapter has no `project_todos` transformation.
- Live table requires title and status NOT NULL. Source has statuses Pending, In Progress, Completed, which should be checked against any application-level allowed values before import; database has no CHECK constraint shown for status.
- Empty completedAt strings should become NULL, not empty timestamp strings.

## Current status by module
| Module | Source count | Current adapter coverage | Result |
|---|---:|---|---|
| Payments | 6 | Partial | Blocked: missing/blank WHT and source-field aliases |
| Variations | 3 | Partial | Blocked: unmapped approvedValue/top-level paymentReceived; blank stage WHT |
| Variation payment stages | 7 | Partial | Blocked: blank WHT and missing binary association |
| Weekly Reports | 3 | Warning only | Not transformed |
| Subcontractors | 3 | None | Not transformed |
| Work items | 3 | None | Not transformed |
| Progress stages | 3 | None | Not transformed |
| Equipment | 12 | Partial | Enum values pass; duplicate legacy IDs |
| Manpower | 11 | Partial | 2 blank placeholder rows need decision |
| Project To-Dos | 4 | None | Not transformed |

## Decision
**No import payload is approved for production yet.** The existing adapter is an inspection prototype, not a complete migration transformer. Its blank-to-zero numeric conversion must be corrected before any financial payload is generated.

## Recommended Pass 19
Implement and test a strict, loss-aware offline transformer:
1. Missing/blank numeric values become explicit validation issues, never zero.
2. Payment source aliases are mapped with source snapshots retained.
3. Variation fields not represented by the current schema are reported as schema mapping blockers.
4. Add full subcontractor/work item/stage and To-Do transformations.
5. Add weekly report transformation with photo extraction and Storage manifest.
6. Flag duplicate equipment legacy IDs and blank manpower placeholders without dropping records.
7. Generate a row-level issue register and a lossless source-to-target mapping report.

## Safety
SELECT-only Supabase inspection. Local files/tests only. No inserts, updates, deletes, uploads, schema migrations, RLS changes, or app HTML edits.
