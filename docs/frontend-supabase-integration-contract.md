# ALM ERP — Frontend Supabase Integration Contract

**Branch:** `alm-erp-production`  
**Status:** Design contract only; no frontend source code changed.  
**Inspected frontend:** `index.html`, blob SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`.

## 1. Current state

The audited frontend is not a Supabase application yet:
- no Supabase client initialization or Supabase API/Storage calls were found;
- project and module state is persisted in browser localStorage;
- documents, drawings, reports, variations and tender binaries use five IndexedDB file stores;
- BOQ, payment and subcontractor invoice payloads include data URLs in browser state;
- the current browser identity is hard-coded in parts of the UI and is not an authenticated authorization source;
- the Phase 5 full backup/restore utility is a browser-profile recovery tool, not a cloud sync or relational importer.

Do not describe the existing frontend as centrally synchronized or protected by the new database policy design until the adapter is implemented and verified.

## 2. Authentication and profile contract

- Use the Supabase Auth session and JWT for all authenticated requests.
- Resolve the current employee through `app_users.user_id = auth.uid()`; require `is_active = true`.
- Read the role from the server-owned `app_users.role` value. Never accept role, user ID, tender allow-list membership or project access from localStorage or a browser form.
- Only Anass is `super_admin`.
- Wael, Karim and Shadi are `full_access`.
- Full Access does not permit user/account provisioning, role changes, project-access administration or security settings.
- The current live role CHECK constraint permits only `super_admin` and `full_access`. Do not create or assign `general_manager` until a separately reviewed schema change is approved.
- Sign out and clear in-memory sensitive state when the session expires, the profile is inactive, or access is revoked.

## 3. UI behavior (not a security boundary)

- Hide/disable module actions based on the server-derived permissions to improve usability.
- The database RLS and Storage policies remain authoritative; a hidden button is not authorization.
- Full Access users see operational/commercial project modules and their permitted create/edit/delete/upload actions.
- Project-master deletion is Super Admin-only in the current policy design.
- Management tasks/meetings/instructions remain Super Admin-only until management visibility is decided and identity relationships are available.
- Tenders are visible to Anass, Wael and Karim only after explicit grants. They may view/add only. Shadi has no tender access.
- The current Tender UI contains edit-information, rename and delete actions. These must be removed/disabled for all users before connecting the module to the database; the server must also reject UPDATE/DELETE.
- Do not display Tenders to a user based solely on the `full_access` role.

## 4. Data access architecture

Introduce a small persistence/auth adapter layer instead of rewriting the 69k-line application in one pass:
1. `authAdapter`: session, sign-in/out, active profile and role lookup.
2. `permissionAdapter`: server-derived action checks for navigation and buttons.
3. `projectRepository`: project list/detail and project CRUD operations.
4. Module repositories: Documents, Drawings, BOQ, Reports, Equipment, Manpower, Payments, Variations, Subcontractors, To-Dos and Progress Picture Links.
5. `fileRepository`: private Storage upload/download/delete using metadata-linked paths.
6. Tender repository: explicit tender allow-list; SELECT/INSERT only.
7. Management repository: keep disabled for non-Super Admin until the management scope decision is approved.

Preserve existing module functions and exports. Replace persistence boundaries incrementally; do not replace the entire `index.html` or remove the Phase 5 backup utility.

## 5. File lifecycle contract

For all file-backed modules:
- create the metadata row with a final unique `storage_path` first;
- upload the file to the private `alm-files` bucket using exactly that path;
- verify upload success and file metadata before presenting it as available;
- on failure, run a compensating cleanup and retain an exception record;
- download only through authenticated Storage access (or a short-lived signed URL created after authorization);
- delete the object before deleting its metadata row;
- for parent deletions that cascade to child metadata (project, subcontractor, variation), enumerate and delete every linked Storage object first; only then delete the parent row;
- keep the object path exactly equal to the metadata column value;
- do not use a path prefix or folder label as proof of project/tender ownership;
- never use the service-role key in browser code.

Supported metadata path columns are documented in the RLS migration: BOQ, Documents, Drawings, Reports, Payments, Variation payment stages, Subcontractor progress stages and Tender documents.

Weekly-report photo data URLs, company logo and flagship image require a separately approved metadata destination before being moved to Storage. Do not silently place them in an unrelated table.

## 6. Legacy data preservation

- Keep Phase 5 backup/restore as local disaster recovery during transition.
- Export every relevant staff browser profile; localStorage and IndexedDB are not shared across devices.
- Build an idempotent import process with dry-run, legacy-ID namespace, parent-first inserts, file checksums, exception quarantine and reconciliation.
- Preserve source backups unchanged until counts, financial totals, relationships and file hashes reconcile.
- Never use display names as Auth identity matches without explicit verification.

## 7. Incremental implementation order

1. Add Auth/profile loading without changing module persistence.
2. Add role-derived navigation and action gating.
3. Connect read-only project list and one pilot module in staging.
4. Add module repositories and test each CRUD operation against RLS.
5. Add metadata-first Storage lifecycle and test exact-path policies.
6. Migrate Tenders last, after explicit user grants and view/add-only UI controls are proven.
7. Add management visibility only after the owner approves its access model.
8. Run multi-user cross-device pilot and reconcile all legacy data before cutover.

No code changes are authorized by this contract; each implementation stage must preserve existing modules and browser backups.
