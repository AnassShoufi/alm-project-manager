# ALM ERP — Production Migration Plan & Security Test Matrix

**Branch:** `alm-erp-production`  
**Status:** Review-ready implementation plan; not executed.  
**Database target:** `wzgwpzzdurccghdudedi`  
**No Supabase DDL, RLS, Storage, Auth, or production changes have been made.**

## 1. Confirmed business authorization rules

These rules are the source of truth for the first implementation:

1. **Anass Shoufi is the Super Admin.** The verified production Auth UUID for Anass must receive `super_admin`.
2. **Super Admin:** all projects, all modules, user/account administration, role and project-access administration, and system/security administration.
3. **General Manager:** all projects and all operational/commercial modules, including Payments and Variations, with applicable approval permissions. No user provisioning, role administration, project-access administration, or system/security administration.
4. **Tenders:** only Anass, Wael and Karim may view and add tender records/folders/documents. This is a user-specific allow-list, not a role grant. No edit or delete rights are included in the current approval.
5. Wael and Karim receive no additional project/module rights merely because they are in the tender allow-list. Their other access must be assigned separately.
6. All other employees are limited to explicitly assigned projects and role permissions.

Production identities must be confirmed from Auth. Do not reuse test account UUIDs merely because the display names match.

## 2. Migration design

Use ordered, versioned SQL migrations under `supabase/migrations/` on the development branch. Each migration must be small enough to review and test independently. Do not execute these scripts against the connected Supabase project until separately approved.

### Migration 001 — Authorization catalogue

Create:
- `app_roles(role_key primary key, role_name, description, is_system_role, created_at)`
- `app_permissions(permission_key primary key, module, action, description)`
- `role_permissions(role_key, permission_key, primary key(role_key, permission_key))`

Seed stable roles:
- `super_admin`
- `general_manager`
- `project_manager`
- `site_engineer`
- `qs_commercial`
- `procurement`
- `finance`
- `read_only`

The role list is a starting catalogue. Only the first two role semantics and the tender allow-list have been confirmed by the owner. Do not provision other employees into the remaining roles until the organization approves their assignments.

Seed permission keys from the security design document. Do not seed broad permissions for a role merely because the role name sounds senior.

### Migration 002 — Project assignments and user-specific grants

Create:
- `user_project_access(user_id uuid, project_id uuid, access_level text, granted_by uuid, granted_at timestamptz, expires_at timestamptz, is_active boolean, primary key(user_id, project_id))`
- `user_permission_grants(user_id uuid, permission_key text, granted_by uuid, reason text, expires_at timestamptz, created_at timestamptz, primary key(user_id, permission_key))`

The second table is for explicit user-specific grants such as `tenders.view` and `tenders.create`. It must not be writable by ordinary users. Only Super Admin can grant/revoke it. Do not implement general allow/deny overrides in the first release; a narrow allow-grant table is easier to reason about. Any future deny exception requires a separately designed precedence rule.

For Tenders, grant exactly:
- Anass verified production UUID → `tenders.view`, `tenders.create`
- Wael verified production UUID → `tenders.view`, `tenders.create`
- Karim verified production UUID → `tenders.view`, `tenders.create`

Anass also has Super Admin access. The explicit tender grants for all three users keep the tender rule visible and auditable.

### Migration 003 — Identity normalization for management

Add nullable UUID columns first; do not drop legacy text columns in the initial migration:
- `management_tasks.assigned_to_user_id uuid references app_users(user_id)`
- `management_instructions.sender_user_id uuid references app_users(user_id)`
- `management_instruction_recipients.recipient_user_id uuid references app_users(user_id)`

Create `management_meeting_participants(meeting_id uuid references management_meetings(id), user_id uuid references app_users(user_id), participant_role text, attendance_status text, primary key(meeting_id,user_id))`.

Backfill only when the old display-name value maps to exactly one verified employee. Ambiguous and unmatched values remain NULL and are reported for manual resolution. Preserve old display-name values as historical snapshots until the frontend migration is complete.

### Migration 004 — Audit log

Create `audit_log` with:
- `id bigint generated always as identity primary key`
- `occurred_at timestamptz not null default now()`
- `actor_user_id uuid null references app_users(user_id)`
- `action text not null`
- `entity_table text not null`
- `record_id text not null`
- `project_id uuid null references projects(id)`
- `before_data jsonb`, `after_data jsonb`
- `request_id text`, `source text`
- `metadata jsonb not null default '{}'`

Enable RLS. Application roles get no direct INSERT/UPDATE/DELETE. SELECT is restricted to `audit.view`. Trusted triggers write audit entries transactionally. Audit triggers must avoid recording secrets, tokens, signed URLs, and unnecessary personal data.

### Migration 005 — Authorization helpers

Implement narrowly scoped helper functions, with tests for every calling context:
- `is_active_alm_user()`
- `has_role(text)`
- `has_permission(text)`
- `has_project_access(uuid)`
- `can_access_project_permission(uuid,text)`
- `can_access_tender_permission(text)`

Prefer SQL functions where possible. Where SECURITY DEFINER is required to avoid recursive RLS, set a safe owner, schema-qualify referenced objects, set a fixed minimal search_path, avoid dynamic SQL, revoke EXECUTE from PUBLIC and anon, and grant only the minimum required execution role. Do not return arbitrary employee/project data from helper functions.

All-project scope:
- `super_admin`
- `general_manager`

The General Manager's broad scope does not imply the `users.manage`, `access.assign`, `audit policy administration`, or system configuration permissions.

Tender check:
- An active account AND
- `super_admin` OR explicit user grant for the requested tender permission.
- General Manager status alone does not satisfy this check.

### Migration 006 — Replace business-table RLS policies

For each exposed business table, drop/replace the existing broad “active user manages all” policy only after the new policies are installed and verified in a controlled transaction.

Use separate SELECT, INSERT, UPDATE and DELETE policies. Approval actions require separate permission keys and controlled state transitions. For UPDATE, enforce both the old-row USING condition and new-row WITH CHECK condition. Prevent changing project ownership or parent IDs to move rows across project boundaries.

Direct-project tables: scope by their own `project_id`.

Child tables: scope by a verified parent chain:
- `subcontractor_work_items` → `subcontractors` → project.
- `subcontractor_progress_stages` → `subcontractor_work_items` → `subcontractors` → project.
- `variation_payment_stages` → `variations` → project.
- Folder/file tables → referenced folder and owning project; verify that the file row's project matches the folder's project.
- `tender_documents` / `tender_folders` → `tenders` and the explicit tender permission.

**Important:** before writing each child-table policy, inspect the exact FK definitions and validate parent consistency. The initial catalog query did not return a usable constraint inventory for all selected tables; therefore this plan deliberately does not assume undocumented FK column order or composite constraints. A dedicated schema-only verification query is required before authoring final policy SQL.

### Migration 007 — Storage policies and paths

Keep bucket `alm-files` private. Replace its broad active-user policy with operation-specific policies on `storage.objects`.

Canonical paths:
- Project content: `projects/{project_uuid}/{module}/{record_uuid}/{safe_filename}`
- Tender content: `tenders/{tender_uuid}/{record_uuid}/{safe_filename}`

The Storage policy must validate:
- bucket ID is `alm-files`;
- path prefix and UUIDs are well formed;
- project path maps to an existing project and the authenticated user has the module permission for that project;
- tender path maps to a valid tender and the user has `tenders.view` or `tenders.create`, as appropriate;
- corresponding metadata row exists and its `storage_path` equals the object name.

Operation mapping:
- SELECT/download/list: view permission.
- INSERT/upload: create/upload permission.
- UPDATE/upsert: explicit edit permission; not granted for tenders in this release.
- DELETE: explicit delete permission; not granted for tenders in this release.

For uploads, Supabase Storage requires INSERT. Upsert/overwrite also requires SELECT and UPDATE. Avoid upsert for append-only document revisions unless the relevant edit permission is explicitly granted. Use short-lived signed URLs for temporary access only.

### Migration 008 — Grants, indexes and integrity hardening

- Review table grants and function EXECUTE grants; RLS does not replace SQL privilege grants.
- Revoke unnecessary `anon` access.
- Add indexes for RLS lookup paths: `user_project_access(user_id,project_id,is_active)`, `user_permission_grants(user_id,permission_key)`, and foreign keys used in parent-chain checks.
- Add constraints to prevent invalid role/permission references and duplicate grants.
- Confirm all exposed tables have RLS enabled.
- Confirm views use invoker security where they should respect caller RLS, or remain inaccessible to application roles.

## 3. Deployment sequencing and rollback strategy

1. Export a database schema snapshot and record current policy/function/grant definitions.
2. Apply additive tables/columns only in a non-production test project or isolated branch environment.
3. Seed roles/permissions and approved user mappings.
4. Validate the new authorization helpers with test identities.
5. Install new policies in a transaction-safe sequence; do not leave tables temporarily exposed or unintentionally inaccessible.
6. Run the complete test matrix below.
7. Integrate the frontend against the new Auth/database/storage contract on `alm-erp-production`.
8. Run regression tests for all existing ERP modules.
9. Obtain explicit production-change approval before applying migrations to the live Supabase project or merging to `main`.

Rollback:
- Prefer forward-fix for data migrations once user data exists.
- For policy rollout, preserve the previous definitions in a reviewed rollback script. Rollback must not restore broad access unnoticed; if new policies fail, fail closed and pause rollout.
- Do not drop legacy text columns or legacy file metadata until frontend cutover and reconciliation are complete.

## 4. RLS and Storage test matrix

Use dedicated test accounts, not production employees' everyday credentials. Test both SQL/API access and UI behavior. “Denied” means the server rejects the request or returns no visible rows, not merely that the UI hides a button.

| Test identity | Resource / action | Expected result |
|---|---|---|
| anon | Any public business table SELECT/INSERT/UPDATE/DELETE | Denied |
| inactive employee | Any business table or Storage object | Denied |
| active employee with no project assignment | Project A rows/files | Denied |
| Project A user | Project A permitted module SELECT | Allowed |
| Project A user | Project B SELECT/INSERT/UPDATE/DELETE | Denied |
| Project A user | Insert row with Project B project_id | Denied |
| Project A user | Change existing row's project_id to Project B | Denied |
| Project A user | Child row through a parent in Project B | Denied |
| Project A user | Project A module without role permission | Denied |
| Project Manager | Payment approval without payments.approve | Denied |
| General Manager | All projects and Payments/Variations permitted actions | Allowed |
| General Manager | Create/deactivate users or change roles | Denied |
| Anass Super Admin | All projects/modules and user/access administration | Allowed |
| Anass | Tender SELECT and INSERT | Allowed |
| Wael approved tender UUID | Tender SELECT and INSERT | Allowed |
| Karim approved tender UUID | Tender SELECT and INSERT | Allowed |
| Other active employee, including General Manager | Tender SELECT/INSERT/UPDATE/DELETE and tender Storage download | Denied |
| Wael or Karim | Tender UPDATE/DELETE | Denied |
| Tender allow-list user | Unrelated project records/files | Only if separately assigned to that project |
| Any employee | Forged tender UUID/path or mismatched metadata storage_path | Denied |
| Authorized project user | Upload to matching project/module path | Allowed if upload permission exists |
| Authorized project user | Download object from unassigned project path | Denied |
| Any ordinary user | Direct audit_log INSERT/UPDATE/DELETE | Denied |
| User without audit.view | Audit log SELECT | Denied |
| Super Admin with audit.view | Audit log SELECT | Allowed |
| Any employee | Modify own role/is_active/project assignments | Denied |

Additional negative tests:
- malformed UUIDs in Storage object names;
- object name traversal/extra path segments;
- mismatched project UUID in path vs metadata row;
- mismatched folder ID vs project ID;
- stale Auth session after account deactivation;
- revoked project assignment with an existing signed URL (signed URL remains a bearer token until expiry; use short expiry and account for this in the risk model);
- concurrent upload and metadata insertion failures;
- duplicate weekly report week numbers across different years;
- attempted privilege escalation through client-supplied role, project_id, created_by, or assigned_to fields.

## 5. Schema verification blockers before final SQL

The following checks must be completed against the live schema (read-only) before final SQL is authored:
- exact PK/FK/UNIQUE/CHECK definitions for all folder and file tables, especially composite project/folder foreign keys;
- all columns and FK relationships in `management_instruction_recipients`;
- exact parent relationships for progress-picture links and project todos;
- role CHECK constraint values and function dependencies;
- table-level grants, sequence grants, and all function EXECUTE grants;
- all Storage policies and helper function definitions;
- weekly report unique constraint definition and whether reporting weeks recur annually;
- confirm no RLS bypass grants or exposed views permit a bypass.

The earlier constraint-inventory attempt returned no rows due to its catalog filter and is not treated as evidence that constraints are absent. Do not infer missing constraints from that failed inventory.

## 6. Official implementation references

- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Storage Access Control: https://supabase.com/docs/guides/storage/security/access-control
- Supabase Storage Ownership: https://supabase.com/docs/guides/storage/security/ownership
- Supabase production security guidance: https://supabase.com/docs/guides/security/product-security
- PostgreSQL row security: https://www.postgresql.org/docs/current/ddl-rowsecurity.html

## 7. Current execution status

- Documentation on development branch: allowed.
- Read-only schema inspection: allowed and performed selectively.
- SQL DDL / RLS / Storage policy / Auth user changes: **not performed**.
- Production deployment or main-branch changes: **not performed**.

This plan is ready for technical review. Applying any migration to Supabase requires a separate, explicit approval of the specific SQL change set.
