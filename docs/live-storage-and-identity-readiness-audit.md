# ALM ERP — Live Storage and Identity Readiness Audit

**Status:** Read-only audit, 12 December 2026.  
**Branch:** `alm-erp-production` documentation only.  
**Supabase mutations:** None.  
**Production deployment:** None.

## 1. Current employee role distribution

The live `app_users` table currently contains four active profiles:
- One `super_admin` profile: Anass Shoufi.
- Three `full_access` profiles: Karim, Shadi, and Wael.

No production identity mapping was performed. These records were previously identified as test accounts. Do not provision production permissions or tender grants from these rows until each intended production Auth account is independently verified. The live schema still does not establish that `full_access` means General Manager.

## 2. Storage bucket inventory

The private bucket `alm-files` currently contains 9 objects:
- 4 BOQ file objects.
- 1 report file object.
- 3 folder placeholder objects.
- 1 ZIP package at the bucket root.

The observed object names use legacy human-readable paths such as:
- `MANHATTAN/BOQ/root/<filename>`
- `MANHATTAN/BOQ/<legacy-folder-id>/<filename>`
- `MANHATTAN/Reports/<legacy-folder-id>/<filename>`

No sampled object used the proposed UUID-first `projects/{project_uuid}/...` or `tenders/{tender_uuid}/...` convention. Therefore, the proposed canonical path design is not the current live convention and must not be used to write Storage RLS against existing objects without a migration/compatibility design.

## 3. Metadata-to-object observations

The live database currently contains:
- `boq_files`: 4 rows, all 4 have `storage_path`.
- `report_files`: 1 row, with `storage_path`.
- `documents`, `drawings`, `payments`, `subcontractor_progress_stages`, `variation_payment_stages`, and `tender_documents`: 0 rows in this audit.
- The 5 populated BOQ/report metadata paths use the same legacy `MANHATTAN/...` object naming scheme as the Storage inventory.

This is a small current dataset, not proof that all historical or future upload paths follow the same convention. Before Storage policy authoring, validate exact object-name equality against every metadata row and inspect frontend upload handlers for all modules.

## 4. Weekly report uniqueness data check

The existing unique constraint remains `UNIQUE(project_id, week_number)`. A read-only check found no current project/week combination with report dates spanning multiple ISO years. This does not settle the business rule for future annual recurrence. The constraint must remain unchanged until the owner confirms the intended behavior.

## 5. Security implications

1. Existing Storage policy remains broad: any active ALM user can manage any object in `alm-files`.
2. Legacy paths are project-name/folder-name based rather than UUID-first; path parsing alone cannot be considered a sufficient authorization proof.
3. Storage RLS must join the exact object path to a metadata row, resolve its real project/tender parent, and check the matching operation permission.
4. Root-level ZIP object has no evident project/tender prefix from its name. It must be classified and linked to an authorized metadata record or treated as inaccessible by ordinary users until resolved.
5. The existing test profile list must not be treated as production identity provisioning.

## 6. Required next technical work

- Inspect frontend upload/download/delete code paths for BOQ, reports, documents, drawings, payments, variation invoices, subcontractor invoices, tenders, and progress pictures.
- Build a module-by-module path compatibility table (current path, metadata table/column, owning parent, target canonical path).
- Identify and resolve the root-level ZIP package ownership.
- Design a controlled storage migration/dual-path transition before tightening Storage policies.
- Verify the production Auth UUIDs for Anass, Wael, and Karim through the approved production identity process; do not reuse test UUIDs.
- Obtain explicit business decisions for the meaning of `full_access`, management visibility, and weekly report annual recurrence.

## 7. Safety boundary

This audit only queried live metadata and object names. It did not read/download file contents, alter objects, update metadata, change RLS or Storage policies, provision Auth users, or modify production code.
