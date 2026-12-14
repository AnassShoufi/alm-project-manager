# Pass 20 – Unified dry run and authentication gateway

## Completed
- Added `tools/alm-mock-adapter/unified-preview.mjs` to combine the base payload preview, module mappings and strict financial audit in one offline report.
- Added `src/supabase-auth-gateway.mjs` using the project's publishable key only. It supports email/password sign-in, session user lookup, active `app_users` profile validation and sign-out.
- Implemented a deny-by-default permission matrix in `canAccess`, with tender access keyed to stable `app_users.user_id` UUIDs rather than editable display names:
  - Anass: super admin.
  - Wael and Karim: full access plus tender view/add only.
  - Shadi: full access, no tender access.
  - Full access cannot manage users, roles, system/security/project permissions, management records, or delete base projects.
- Executed the checked-in authentication gateway test file with Node's test runner: **6 passed, 0 failed**. The suite covers UUID-based tender access, unknown modules/actions, the full-access restrictions, initialized-client injection, and inactive-profile rejection.

## Not yet completed – important
The legacy `index.html` is still not wired to this gateway. It currently has a hard-coded `const currentUser` and the application data remains in localStorage/IndexedDB. The unified payload is a dry-run only; child FK maps and final insert-ready payload validation are still required.

It would be unsafe to add a login overlay and imply the ERP is connected: doing so would authenticate the user but leave operational data local, while existing broad production RLS policies have not been replaced. The correct next change is a controlled central auth/session gate and repository layer, followed by policy tests before enabling live writes.

## Safety
No production database writes, schema/RLS changes, Storage uploads/deletes, deployments, or main-branch changes.
