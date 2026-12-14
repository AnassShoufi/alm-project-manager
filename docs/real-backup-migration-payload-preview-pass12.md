# ALM ERP Pass 12 – Read-only migration payload preview

## Scope
Built from the uploaded backup `ALM_ERP_Full_Backup_2026-12-14T20-24-37-959Z.json` and the live schema snapshot in `docs/live-schema-and-frontend-mapping-pass5.md`.

The builder is a local/offline preview. It does not connect to Supabase, create UUIDs, upload files, or write database rows.

## Preview inventory
- Projects in source: 5; project UUID mappings supplied: 0.
- Document folders: 4; drawing folders: 8; BOQ folders: 5; report folders: 6.
- Subcontractors: 3; work items: 3; progress stages: 3.
- Variations: 3; variation payment stages: 7.
- Weekly reports: 3; project To-Dos: 4.
- Documents: 2; drawings: 3; BOQ files: 4; report files: 1; payments: 6.

The output retains `legacy_project_id` and leaves `project_id` null until an explicit verified mapping is supplied. This is intentionally NOT insert-ready.

## Blocking findings from the actual backup
1. All five projects lack a supplied verified UUID mapping.
2. One variation-stage WHT value is blank.
3. One variation approved value is blank.
4. No silent conversion of blank financial values to zero is permitted.
5. Parent-child legacy IDs remain unresolved pending a deterministic UUID allocation/mapping pass.
6. Binary files stored only in IndexedDB are absent from the backup; references are retained, but missing binaries cannot be reconstructed from metadata.

## Financial mapping rules
- Variation `submitted_value` is kept distinct from `source_approved_value`.
- DB `payable_amount` preview is calculated as max(0, submitted_value - WHT), per the live schema default.
- Source payable and payment-received values are retained separately for reconciliation.
- Strict comma-grouped decimal parsing is used. Blank or malformed values are blocking issues.
- Payment aliases `paymentNumber/paymentNo` and `paymentType/type` are retained through a precedence rule, but source conflicts must be reviewed.

## Weekly reports
The actual uploaded backup contains non-null HSE, review/approval and progress-photo values for the three weekly reports. Pass 11's statement that week 2 had nulls was incorrect; the raw backup was re-opened and verified. The builder preserves the original JSON structures and records any source-null fields if encountered.

## Important limitation
The preview is a staging artifact, not a final SQL import package. It still needs verified project UUIDs, parent UUID resolution for nested subcontractor/variation records, file-to-Storage mapping, and reconciliation of financial exceptions.

## Test execution
Six Node.js tests were executed locally against the actual uploaded backup: 6 passed, 0 failed. Tests cover strict money parsing, blank-money blocking, real record counts, submitted-versus-approved variation values, weekly report JSON preservation, and project-scoped folder references.

## Safety
No Supabase production data, SQL policies, Storage objects, application HTML, or user backup were modified.
