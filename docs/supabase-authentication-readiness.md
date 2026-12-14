# Supabase Integration — Authentication Readiness

Branch: `supabase-integration`
Status: inspection only; no application or database changes made by this document.

## Findings from the current `index.html`

- The application has no implemented Supabase client initialization or Supabase Auth flow.
- The current user is hard-coded as:
  - name: `Anass Shoufi`
  - role: `GM`
- The current-user comment explicitly describes this as a temporary user system pending a real login/users system.
- At least one authorization decision is based on the hard-coded display name (`canChangeFlagshipImage`).
- Drawing deletion visibility checks `currentUser.role === "Admin"`, which does not match the hard-coded `GM` role and does not match the database roles.
- The live `app_users.role` constraint permits only `super_admin` and `full_access`. The UI's `GM` and `Admin` values must not be carried into the new authorization model.
- Project data is initialized from `localStorage` (`alm_projects`) and the fallback path seeds demo projects when no local value exists. This fallback must never be used to seed or overwrite production data.
- Other modules use additional `localStorage` keys and IndexedDB for file data. A full migration cannot be treated as a projects-only change.

## Required implementation sequence

1. Add Supabase Auth initialization and a real sign-in/sign-out/session-restoration flow.
2. Resolve the authenticated user against `public.app_users`; reject inactive or missing profiles.
3. Replace name/role checks with server-enforced permission checks and matching UI visibility checks. The UI is not the security boundary.
4. Introduce a data-access layer with explicit mapping between existing browser records and database columns (including UUID project IDs and legacy IDs).
5. Migrate one module at a time, beginning with projects only after backup/export and duplicate-safe reconciliation.
6. Migrate file metadata and IndexedDB blobs to the private `alm-files` bucket only after exact path mapping and Storage policy tests.
7. Test all four existing accounts, including Tenders restrictions, Management restrictions, CRUD boundaries, and file access.
8. Enable production writes only after verified backup, rollback plan, and explicit approval.

## Safety constraints

- Do not apply pending RLS migrations to production as part of frontend work.
- Do not remove or overwrite localStorage/IndexedDB data during migration.
- Do not use a service-role key in browser code.
- Do not treat a successful sign-in as proof that data access and Storage permissions are correct.
- Keep all implementation work on `supabase-integration`; do not merge to `main` or deploy without approval.
