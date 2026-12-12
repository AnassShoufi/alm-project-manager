# ALM ERP — Authorization and Storage Security Test Matrix

**Branch:** `alm-erp-production`  
**Status:** Test specification only; no tests have been executed against Supabase.  
**Applies to:** migrations `20261212000100` through `20261212000700`.

## 1. Test identities

Use dedicated disposable test accounts. Never use production users' everyday credentials as test accounts.

| Test identity | Expected role / grant |
|---|---|
| Anass test identity | `super_admin`; explicit `tenders.view` and `tenders.create` grants |
| Wael test identity | `full_access`; explicit tender view/create grants |
| Karim test identity | `full_access`; explicit tender view/create grants |
| Shadi test identity | `full_access`; no tender grants |
| Inactive employee | Existing profile with `is_active=false` |
| Assigned project employee | Approved project assignment plus only the test role permissions |
| Unassigned active employee | Active profile, no project assignment |
| Anonymous caller | No authenticated JWT |
| General Manager test | Do not create until the live role CHECK constraint and role grants are separately approved |

Do not map Auth UUIDs from display names. Verify each disposable test identity against its intended profile and grant rows.

## 2. Role and module matrix

| Resource/action | Anass | Wael | Karim | Shadi |
|---|---:|---:|---:|---:|
| Operational/commercial module SELECT | Allow | Allow | Allow | Allow |
| Operational/commercial module INSERT | Allow | Allow | Allow | Allow |
| Operational/commercial module UPDATE | Allow | Allow | Allow | Allow |
| Operational/commercial module DELETE | Allow | Allow | Allow | Allow |
| Upload/replace project module files | Allow | Allow | Allow | Allow |
| Delete project module files | Allow | Allow | Allow | Allow |
| Delete project master row | Allow | Deny | Deny | Deny |
| User/account/role administration | Allow | Deny | Deny | Deny |
| Project access and permission grant administration | Allow | Deny | Deny | Deny |
| Security catalogue administration | Allow | Deny | Deny | Deny |
| Management records | Allow | Deny temporarily | Deny temporarily | Deny temporarily |
| Tender SELECT | Allow with explicit grant | Allow with explicit grant | Allow with explicit grant | Deny |
| Tender INSERT | Allow with explicit grant | Allow with explicit grant | Allow with explicit grant | Deny |
| Tender UPDATE | Deny | Deny | Deny | Deny |
| Tender DELETE | Deny | Deny | Deny | Deny |
| Tender file download | Allow with explicit grant | Allow with explicit grant | Allow with explicit grant | Deny |
| Tender file upload | Allow with explicit grant | Allow with explicit grant | Allow with explicit grant | Deny |
| Tender file update/delete | Deny | Deny | Deny | Deny |

Management access is deliberately Super Admin-only in the draft policy migration until the owner approves company-wide visibility and identity rules. Project-master deletion is excluded from Full Access because it cascades across the project and its child records; it remains Super Admin-only unless separately approved.

## 3. Positive tests

- Each active Full Access identity can SELECT/INSERT/UPDATE/DELETE rows in every approved operational/commercial module across at least two different projects.
- Each Full Access identity can create, replace, download and delete a file when the corresponding metadata row is linked to an authorized project and its exact `storage_path`.
- Full Access can manage project To-Do records and progress-picture Drive links.
- Anass can administer users, roles, grants and project assignments.
- Anass, Wael and Karim can view and add tenders only after explicit, unexpired user grants exist.
- Anass, Wael and Karim can upload/download tender files only through a matching `tender_documents.storage_path` and explicit tender grant.
- Anass can read and clean up existing legacy folder-placeholder objects under `MANHATTAN/`; even Super Admin must use metadata-first authorization for new uploads.
- A project-scoped test employee can access only the project/module actions explicitly granted to that identity.

## 4. Negative tests

- Anonymous and inactive users are denied all business-table and Storage operations.
- Shadi is denied all tender rows, folders, documents and tender Storage objects.
- Wael and Karim are denied tender UPDATE/DELETE, even if an accidental role permission is inserted.
- Anass is denied tender UPDATE/DELETE, despite Super Admin status.
- Full Access users cannot read or mutate `app_users`, role catalogues, project access grants, permission grants or security settings.
- Full Access users cannot access management records while the temporary Super Admin-only rule is in force.
- Full Access users cannot delete a project master row.
- An active employee without a project assignment cannot access project rows by guessing UUIDs.
- Project A user cannot read/write/delete Project B records or files.
- A row cannot be moved to another project by changing `project_id`.
- A child row cannot be attached to a parent in another project.
- Subcontractor work items and stages must resolve through the actual subcontractor parent chain.
- Variation payment stages must resolve through the actual variation parent chain.
- A file with a forged path, mismatched metadata path, unrecognized object name or cross-project parent is denied.\n- Storage INSERT without a matching metadata row is denied, including for Super Admin.
- Legacy MANHATTAN folder-placeholder objects are Super Admin-only; the unclassified root-level ZIP is denied to everyone until its owner and metadata relationship are established.
- Storage UPDATE/DELETE is denied for tender objects, including for Anass.
- Ordinary users cannot INSERT/UPDATE/DELETE audit rows directly.
- Users cannot self-grant permissions, change their own role, activate their own account, or assign themselves projects.
- Parent deletion workflows must remove all linked Storage objects before deleting project/subcontractor/variation parents that cascade to child metadata; orphaned objects must be detected and reconciled.

## 5. Storage lifecycle tests

The approved adapter contract is metadata-first:

1. Insert the metadata row with its final unique `storage_path`.
2. Upload the object to the private `alm-files` bucket using exactly that path.
3. If upload fails, remove the incomplete metadata row through the authorized compensating workflow.
4. To replace a file, upload to a new path, verify it, update metadata, then delete the old object.
5. To delete a file, delete the Storage object while the metadata row still exists, then delete the metadata row.
6. Never use Storage upsert/rename to change a path unless the metadata path is updated through a controlled transaction/workflow.

Test all supported metadata sources:
- `boq_files.storage_path`
- `documents.storage_path`
- `drawings.storage_path`
- `report_files.storage_path`
- `payments.storage_path`
- `variation_payment_stages.storage_path`
- `subcontractor_progress_stages.invoice_storage_path`
- `tender_documents.storage_path`

The Storage policy uses exact path equality, not folder-name or project-name prefix parsing. Duplicate metadata paths must fail preflight.

## 6. Cutover acceptance criteria

- Every positive and negative case above passes through the Supabase API using real JWT sessions.
- The same cases pass through the UI; hiding a button alone is not a passing authorization test.
- No broad permissive policy remains on audited business tables or `storage.objects`.
- No unintended RLS bypass grants, service-role exposure, or unsafe function EXECUTE grants exist.
- Existing metadata paths reconcile to actual bucket objects; unclassified objects remain inaccessible to ordinary users.
- Record counts, financial totals, parent-child links and file checksums reconcile after any test import.
- Test logs and SQL/catalog snapshots are saved with the migration release.
- Production deployment remains blocked until a separate approval of the exact tested migration set and cutover plan.
