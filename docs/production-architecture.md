# ALM ERP — Production Architecture & Access-Control Design

**Status:** Design draft for review  
**Target branch:** `alm-erp-production`  
**Production database:** Supabase project `wzgwpzzdurccghdudedi`  
**Scope:** Architecture and authorization design only. This document does not apply database changes, alter the existing application, or deploy anything.

## 1. Production objective

Move ALM ERP from browser-local persistence to a centrally managed, multi-user application while preserving the existing modules and workflows.

The production system will use:

- **Supabase Auth** for user identity and sessions.
- **PostgreSQL** as the authoritative source for application records.
- **Supabase Storage** for uploaded documents and project files.
- **Row Level Security (RLS)** as the server-enforced authorization boundary.
- **The existing HTML application** as the starting point, refactored incrementally rather than rewritten.

The browser may cache data for performance, but browser storage must not be treated as the authoritative or permanent source of business records.

## 2. Existing-state findings

The current application file is a large single-page HTML application. The inspected version on this branch is still identical to the current `main` version.

The application currently uses `localStorage` and IndexedDB for persistence. No working Supabase client/authentication integration was found in the inspected file.

The existing Supabase project has 28 public tables. RLS is enabled, but the current general data policies allow any active application user broad access to the data. Project-level restrictions are not yet implemented.

Existing project-related tables generally carry a `project_id` foreign key. The `tenders` table currently has no `project_id`; it must not be silently treated as a project-owned table.

The current database includes test users and test data. They are not to be assumed to be the final production user roster or production business records.

## 3. Identity and user lifecycle

1. An administrator creates/invites an employee through the approved user-management process.
2. The employee authenticates through Supabase Auth.
3. The application loads the employee's profile from `public.app_users`, matched by `user_id = auth.uid()`.
4. The application loads role permissions and project assignments.
5. The interface hides unavailable actions for usability, but PostgreSQL RLS independently enforces every protected read/write.
6. Disabling an employee in `app_users.is_active` must revoke application data access even if the Auth identity still exists.
7. Role changes, project assignments, permission overrides, and deactivation must be restricted to authorized administrators and recorded in the audit trail.

Authorization must never trust role or permission values supplied by the browser or editable user metadata. The database is the authority.

## 4. Proposed role catalogue

Initial roles to support:

- **Super Admin** — user administration, system configuration, and unrestricted company-wide access.
- **General Manager** — company-wide operational visibility and approved management actions.
- **Project Manager** — authorized project-level management.
- **Site Engineer** — assigned project execution and reporting.
- **Accountant** — finance and payment workflows within the permitted company/project scope.
- **Procurement** — procurement and tender workflows within the permitted scope.
- **HR / Admin** — manpower and administration workflows within the permitted scope.

These are proposed business roles, not yet final assignments to named employees. A role must not automatically grant access to every project unless that is an explicit policy.

## 5. Authorization model

Use two independent dimensions:

- **Role permissions:** what actions a user may perform in a module.
- **Scope assignment:** which projects or company-wide records the user may access.

A user must pass both checks. For example, having permission to edit a weekly report does not grant access to every project's weekly reports.

### 5.1 Permission actions

The initial permission vocabulary should be:

- `view`
- `create`
- `edit`
- `delete`
- `approve` (only where a formal approval workflow exists)

Approval must be distinct from edit permission. Sensitive financial approvals and destructive actions should require explicit permission and audit logging.

### 5.2 Initial role/module matrix — proposal

This is a starting policy matrix for review, not an implemented access grant.

| Module | Super Admin | General Manager | Project Manager | Site Engineer | Accountant | Procurement | HR / Admin |
|---|---|---|---|---|---|---|---|
| Dashboard | Full | View all | Assigned projects | Assigned projects | Finance view | Procurement view | HR/admin view |
| Projects | Full | View/edit all | Assigned projects | View assigned | View permitted | View permitted | View permitted |
| Tenders | Full | View/approve | View assigned if linked | No by default | Commercial view if granted | Manage | No by default |
| Tasks / To-Do | Full | Company-wide | Assigned projects | Assigned projects | No by default | Assigned projects if granted | Admin tasks |
| Documents | Full | Company-wide | Assigned projects | Assigned projects | Finance documents | Procurement documents | HR/admin documents |
| BOQ | Full | View all | Assigned projects | View assigned | View if granted | View if granted | No by default |
| Drawings | Full | View all | Assigned projects | View assigned | No by default | No by default | No by default |
| Reports | Full | View all | Assigned projects | Create/view assigned | Finance reports | Procurement reports | HR/admin reports |
| Weekly Reports | Full | View/approve all | Create/edit assigned | Create/update assigned | View if granted | View if granted | No by default |
| Subcontractors | Full | View/manage all | Manage assigned | Update site progress | Payment view if granted | Commercial view if granted | No by default |
| Payments | Full | View/approve | View assigned; approve only if granted | No by default | Create/edit; approve only if granted | View if granted | No by default |
| Variations | Full | View/approve | Create/edit assigned; approve only if granted | Raise/request only if granted | Commercial review | No by default | No by default |
| Manpower | Full | View all | Manage assigned | Update assigned | Cost view if granted | No by default | Manage |
| Equipment | Full | View/manage all | Manage assigned | Update assigned | Cost view if granted | Procurement view | No by default |
| Progress Pictures | Full | View all | Manage assigned | Upload assigned | No by default | No by default | No by default |
| Meetings / Instructions | Full | Company-wide | Assigned projects | Assigned recipients | As recipient | As recipient | Admin scope |

The matrix must be confirmed against ALM's actual delegation of authority before implementation. “Full” means subject to audit and protected administrative controls; it does not mean the application may bypass database security.

## 6. Proposed database design

Retain the existing `app_users` table as the employee profile and authorization anchor. Avoid a disruptive rewrite of existing business tables.

Proposed additions/changes, subject to schema review and approval:

### 6.1 `app_roles`

- `id` — primary key
- `role_key` — unique stable key (e.g. `project_manager`)
- `display_name`
- `description`
- `is_system_role`
- `created_at`

### 6.2 `role_permissions`

- `id`
- `role_id` — FK to `app_roles`
- `module_key` — stable module identifier
- `action_key` — one of the approved actions
- `allowed`
- Unique constraint on (`role_id`, `module_key`, `action_key`)

### 6.3 `user_project_access`

- `user_id` — FK to `app_users.user_id`
- `project_id` — FK to `projects.id`
- `access_level` or an explicitly defined assignment type
- `granted_by`
- `created_at`
- Unique constraint on (`user_id`, `project_id`)

This table controls project scope. A project assignment does not itself grant module permissions.

### 6.4 `user_permission_overrides` (optional, controlled)

Use only if ALM needs exceptions for individual employees. Store user, module, action, allow/deny, reason, granting administrator, and timestamps. Define precedence explicitly; a deny should not be accidentally overridden by a broad role grant. All changes must be audited.

### 6.5 `audit_log`

Record sensitive events with:

- actor user ID
- action key
- entity/table name
- record ID
- project ID where applicable
- before/after JSON snapshots where appropriate
- timestamp
- request/session metadata where safely available

Audit records should be append-only for normal application users. Retention and access to audit records must be defined.

### 6.6 Tenders

The existing `tenders` table has no `project_id`. Before adding a relationship, decide whether tenders are:
- company-wide opportunities visible to designated roles; or
- associated with one or more projects.

If tenders need individual access, use a separate tender-access mapping or a reviewed relationship model. Do not infer a project relationship from folder/document records.

### 6.7 Weekly report uniqueness

The existing unique constraint on (`project_id`, `week_number`) may prevent reuse of week numbers in later years. Review the business rule and existing date fields before changing it. A likely alternative is uniqueness based on project plus reporting period/date, but the exact key must be confirmed against ALM's reporting practice.

## 7. RLS design principles

RLS is the enforcement layer; frontend checks are not security controls.

- Every exposed business table must have deliberate SELECT/INSERT/UPDATE/DELETE policies.
- Project-owned rows must be visible only when the signed-in user has the required project assignment and module/action permission.
- Company-wide roles must be explicitly identified and handled by database-side checks.
- `app_users` must be readable only by the user and authorized administrators, with tightly controlled writes.
- Users must not be able to grant themselves roles, permissions, project access, or active status.
- UPDATE policies must include the required row visibility check as well as the new-row check.
- Tables without `project_id` need their own explicit scope model; they must not inherit project rules by assumption.
- Review SECURITY DEFINER functions, their ownership, grants, fixed search paths, and execution privileges. Grant only the minimum required execute access.
- Avoid relying on editable `user_metadata` for authorization.
- Storage policies must validate both the bucket and the file's project/ownership path against the same authorization model.

The existing broad active-user policies should only be replaced as part of a reviewed, tested migration plan. Do not remove the current policies until replacement policies and test cases are ready to prevent accidental lockout or unintended exposure.

## 8. File storage design

Keep the `alm-files` bucket private.

Adopt a predictable path convention, subject to checking current application file references, for example:

`projects/{project_id}/{module}/{record_id}/{filename}`

For company-wide records, use a separately defined company scope rather than a fake project ID.

The database record should store the Storage object path and metadata, not a permanent public URL. Downloads should use authenticated access or short-lived signed URLs. Storage RLS must enforce the same project/module permissions as the corresponding database record.

Before migration, inventory the current IndexedDB file stores:
- `ALM_Documents_Files`
- `ALM_Drawings_Files`
- `ALM_Reports_Files`
- `ALM_Variation_Files`
- `ALM_Tenders_Files`

## 9. Frontend migration strategy

Do not rewrite the entire `index.html`.

Introduce a small data/service layer and migrate one module at a time:

1. Configuration and Supabase client initialization.
2. Authentication screen, session restoration, logout, and inactive-user handling.
3. User profile, role permissions, and project assignments.
4. Projects module as the first end-to-end database-backed module.
5. Documents and Storage upload/download.
6. Remaining modules in controlled groups, preserving existing rendering and workflows.
7. Remove local persistence as the authoritative write path only after each module has passed migration and regression tests.

During development, use a clearly separated test environment or test accounts. Never expose a Supabase service-role/secret key in browser code; use only the publishable/anon client key with RLS.

## 10. Production acceptance tests

Before production release, verify at minimum:

- Unauthenticated users cannot read or write protected data.
- Inactive users lose access.
- Each role can perform only its approved module actions.
- A project user cannot read, edit, delete, or download another project's records/files.
- A user cannot self-promote or change their own project assignments.
- A user cannot bypass restrictions through direct REST requests or modified browser code.
- Storage upload, download, update, and delete permissions match database permissions.
- Approval actions are separated from ordinary edits.
- Critical changes produce audit records.
- Multi-user changes appear consistently across different devices/sessions.
- Existing module workflows, calculations, exports, and attachments pass regression tests.
- Backup/restore and recovery procedures are documented.

## 11. Decisions required before database implementation

The following decisions must be confirmed before any Supabase migration is applied:

1. Approve or revise the proposed role catalogue and module permission matrix.
2. Confirm whether General Manager has unrestricted company-wide access or selected approvals only.
3. Confirm project assignment rules for Project Managers, Site Engineers, Accountants, Procurement, and HR/Admin.
4. Confirm whether Tenders are company-wide or project-linked.
5. Confirm the weekly-report period uniqueness rule.
6. Confirm whether individual permission overrides are required.
7. Confirm the final production employee roster and invitation process.

## 12. Change-control boundary

This phase is documentation and design only.

No database schema, RLS policy, Storage policy, Auth user, production record, application source file, GitHub Pages setting, or deployment has been changed by this design document.

Any database migration or deployment must be presented as a specific change with its SQL/code, affected objects, expected impact, and rollback approach before execution.
