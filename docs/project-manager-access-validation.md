# ALM ERP Project Manager access – validation plan

## Scope
This is a staged implementation proposal for branch `project-manager-access`. The migration is intentionally NOT applied to the live Supabase project. No Auth users are invited and no existing project or Storage object is changed.

## Confirmed live schema
- `app_users(user_id, display_name, role, is_active, created_at)`; live role check currently permits only `super_admin` and `full_access`.
- `projects.id` is UUID; `projects.name` exists.
- `user_project_access` and the authorization catalogue are not yet present in the live schema.
- Direct `project_id` tables: BOQ, document/drawing folders and records, equipment, manpower, payments, progress pictures, todos, reports, subcontractors, variations and weekly reports.
- Nested relations: subcontractor work items/stages and variation payment stages.
- Company-wide management records have no project_id and therefore remain unavailable to Project Managers.
- Storage bucket `alm-files` contains both `projects/<uuid>/...` and legacy `<project name>/...` keys.

## Role matrix to validate
| Action | Super Admin | Full Access | Project Manager |
|---|---:|---:|---:|
| Read all projects | Yes | Yes | No |
| Read assigned projects | Yes | Yes | Yes |
| Create project | Yes | Yes | No |
| Update project master data | Yes | Yes | Assigned only |
| Delete project | Yes | No | No |
| CRUD project operational records | Yes | Yes | Assigned only |
| Manage users and project assignments | Yes | No | No |
| Company-wide management records | Yes | Yes | No |
| Tenders | Explicit allow-list | Explicit allow-list only | No |

Tender allow-list is fixed to the verified current Auth UUIDs for Anass, Wael and Karim; Shadi and all future Project Managers are excluded.

## Required test identities
Use a temporary test account in a non-production Supabase branch or isolated test project. Do not create a fake profile in production.
- Super Admin: existing Anass account.
- Full Access: existing Wael, Karim and Shadi accounts.
- Project Manager A: temporary test account assigned to Manhattan only.
- Project Manager B: temporary test account assigned to Zilco only.

## Positive tests
1. Anass can list all projects, assign/reassign/remove memberships, create users via the secured server function, and create/update/delete projects.
2. Wael and Karim retain access to all operational projects and Tenders; neither can manage user accounts or project memberships.
3. Shadi retains all-project operational access but cannot read or write Tenders.
4. PM A sees only Manhattan and all permitted operational records whose project_id is Manhattan.
5. PM A can insert, update and delete operational rows in Manhattan, including nested subcontractor and variation payment records.
6. PM A can access both UUID-based and legacy-name Storage paths belonging to Manhattan.
7. Removing PM A's assignment immediately removes access after the next database request.
8. Changing a project's assigned PM from A to B transfers access without SQL edits.

## Negative tests (must all fail)
1. PM A cannot SELECT Zilco, BEVERLY, Atlantis or any unassigned project.
2. PM A cannot INSERT a project, DELETE any project, manage users, or modify `user_project_access`.
3. PM A cannot read another PM's memberships or any Tender.
4. PM A cannot read/write project records belonging to another project by forging project_id.
5. PM A cannot write child rows whose parent belongs to another project.
6. PM A cannot access root-level files or another project's legacy/UUID Storage paths.
7. Shadi cannot read or write Tenders.
8. Wael and Karim cannot add/remove users or change project assignments.

## Important deployment gates
- Inspect every current policy after applying to a disposable clone; verify no permissive policy remains that ORs around the new policy.
- Verify all foreign-key child tables and every additional project-related table not included in the current inventory.
- The Storage policy intentionally does not move or rename objects. It derives legacy project scope from the first path segment matching `projects.name`.
- A production invite function must verify the caller JWT and Super Admin role server-side before using the Auth Admin API. The service-role key must never be included in browser code.
- Add an audit trail for membership changes before production rollout.
- Validate the exact role-to-menu mapping in the UI; RLS remains the authoritative security boundary.
- Run this migration in a disposable Supabase project first. Review its SQL before any production apply.
