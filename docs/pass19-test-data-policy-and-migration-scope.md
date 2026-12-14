# ALM ERP Pass 19 – Test data policy and migration scope

## User-confirmed direction
The user confirmed that files and reports created in MANHATTAN were test artifacts used to verify application development. Exact restoration of these attachments is not required. File/report mismatches or missing test attachments are not blockers for the ERP-to-Supabase integration.

## Scope decision
- Treat MANHATTAN attachment content as disposable test data for migration planning only.
- Preserve the live Supabase records and objects already present; do not delete them.
- Do not spend further effort repairing test filenames, reconstructing missing IndexedDB binaries, or reconciling duplicate test attachments unless required to test a feature.
- Preserve the production data model, folder relationships, module functionality, authorization boundaries, and storage workflow.
- Do not infer that all MANHATTAN business records are disposable; the user specifically identified files and reports as test material. Confirm before discarding or overwriting other records.

## Pass 19 work plan
1. Complete strict, loss-aware payload handling for financial records; blank financial values remain explicit blockers and are never silently set to zero.
2. Implement offline mappings for subcontractor → work item → progress stage, weekly reports, and project To-Dos.
3. Keep weekly-report photos as separate Storage upload candidates; do not upload test photos.
4. Preserve duplicate equipment identifiers as separate source records; never merge on legacy ID alone.
5. Keep blank manpower placeholders visible in validation output without inventing values.
6. Produce a functional module coverage matrix and test results for all transformations.
7. Keep production Supabase read-only until an explicit, scoped import approval.

## Safety and cost
No Supabase writes, Storage uploads/deletes, DDL, RLS changes, production deployments, or paid resources. Work remains on `supabase-integration`.
