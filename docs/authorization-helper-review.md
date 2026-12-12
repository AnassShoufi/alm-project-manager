# ALM ERP — Authorization Helper Review

**Status:** Drafted on `alm-erp-production`; not applied to Supabase.

## Migration under review

`supabase/migrations/20261212000500_create_authorization_helpers.sql`

It defines:

- `is_active_alm_user()`: checks the current Auth UUID against an active `app_users` profile.
- `has_role(text)`: checks the current active profile's role key.
- `has_permission(text)`: checks role permissions and explicit user grants.
- `has_project_access(uuid)`: allows Super Admin, Full ERP Access, and separately appointed General Manager all-project scope, otherwise requires an active, unexpired project assignment.
- `can_access_project_permission(uuid,text)`: combines active-account, project-scope and module/action checks.
- `can_access_tender_permission(text)`: permits only explicit user grants for `tenders.view` and `tenders.create`.

All helpers are SECURITY DEFINER with an empty search_path and schema-qualified references. Execute is revoked from PUBLIC and anon and granted to authenticated. This is a proposed privilege configuration and must be tested in a disposable Supabase environment before application.

## Important authorization behavior

Tender permissions are deliberately exceptional:
- Super Admin does not bypass the tender allow-list.
- Full ERP Access and General Manager do not receive tender access by role.
- Only an explicit, active, unexpired user grant for `tenders.view` or `tenders.create` passes.
- Tender edit/delete permissions are not accepted by the tender helper.

This implements the approved rule that Anass, Wael and Karim receive view/add only, once their production Auth UUIDs are verified and explicitly granted. Shadi receives no tender access.

## Live-schema compatibility blocker

Read-only inspection found the current `app_users_role_check` constraint accepts only:
- `super_admin`
- `full_access`

The owner has confirmed that `full_access` is the separate Full ERP Access role for Wael, Karim, and Shadi; it is not an alias for General Manager. Anass is the sole Super Admin. The live CHECK constraint already permits `super_admin` and `full_access`. The draft catalogue includes `full_access`, and `has_project_access()` recognizes it for all-project operational scope. The role's approved operational/commercial authority includes DELETE actions and associated file deletion; this must be represented by explicit `role_permissions` grants and operation-specific RLS/Storage policies. It does not grant system administration or tender access.

## Minimum disposable-environment tests

1. No Auth user / no profile → `is_active_alm_user()` false.
2. Inactive profile → all helper access false.
3. Active Super Admin → all-project access true; tender access still requires explicit tender grants.
4. Active Full ERP Access → all-project access true; operational/commercial view/create/edit/delete depends on the approved role-permission seed and module/action policies; no system administration and no tender access without explicit grants.
5. Active General Manager (if separately assigned) → all-project access true; no tender access without explicit grants.
6. Active employee with project assignment → project access true only for that project and while grant is active/unexpired.
7. Expired or inactive project assignment → project access false.
8. Role permission grant → `has_permission` true only for active account.
9. Explicit user grant → permission true only while unexpired.
10. Tender view/create → true only for explicit user grants.
11. Tender edit/delete → false even if an accidental role permission exists; helper restricts tender permissions to explicit grants but the public tender gate itself accepts only view/create.
12. Authenticated caller can execute intended helpers; anon/PUBLIC cannot.
13. RLS evaluation does not recurse and helper ownership does not expose arbitrary profile/project rows.

## Confirmed role grants and policy replacement drafts\n\n- Migration 006 seeds explicit CRUD/upload permissions for the approved Full ERP Access operational/commercial modules, including Project To-Dos and Progress Picture Links. It does not grant project-master DELETE, Management, system administration or Tenders.\n- Migration 007 replaces the 27 audited broad public policies with operation-specific project and tender policies, adds Super Admin-only management access pending a visibility decision, and applies exact metadata-path Storage authorization.\n- Tender access remains explicit-user-only for Anass, Wael and Karim, view/create only; Shadi receives no tender access.\n- Storage upload requires the metadata row and exact path to exist first. Storage deletion must occur before metadata deletion.\n- The current app frontend is not connected to Supabase; the policy migrations alone do not complete the ERP integration.\n\n## Not covered by this migration

- It does not replace existing broad RLS policies.
- It does not create role permission seed rows.
- It does not provision users or tender UUID grants.
- It does not change Storage policies or bucket access.
- It does not change SQL table grants.
- It does not apply any change to the connected Supabase project.

Migrations 006–007 now draft the role grants and policy replacement, but they must not be applied until an isolated clone passes the complete test matrix. The live role CHECK constraint still allows only `super_admin` and `full_access`; General Manager is not currently assignable. The frontend remains browser-local and must be integrated separately.
