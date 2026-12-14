# Pass 25 — ALM ERP authentication gate

## Implemented on supabase-integration
- Replaced the hard-coded `Anass Shoufi / GM` identity with a session-derived global user object.
- Added a sign-in gate backed by Supabase Auth and the existing runtime.
- The app remains hidden until an authenticated user is restored and validated against an active `app_users` row.
- Added sign-out control.
- Maps database roles to UI roles: `super_admin` → `Admin`; `full_access` → `Full Access`.
- Updated the drawing delete control to expose it to Full Access, matching the approved operational CRUD permission.
- Flagship image modification is now based on Super Admin role, not a display-name comparison.
- Uses only the Supabase publishable key in the existing auth gateway. No service-role key is used.

## Verified account identity
A read-only query confirmed all four Auth UUIDs match the approved ALM user profiles:
- Anass — Super Admin
- Wael — Full Access
- Karim — Full Access
- Shadi — Full Access

## Important deployment/runtime caveat
The sign-in bootstrap imports Supabase JS from esm.sh and the runtime module by a relative URL. The app must be served from a location where those module URLs resolve over HTTP(S); opening the HTML as a local file may block module imports. Browser login has not yet been end-to-end tested in a live browser session.

## Safety
- No database schema, RLS, Storage, project data, Auth users, or passwords were changed.
- No deployment, merge, or change to `main`.
