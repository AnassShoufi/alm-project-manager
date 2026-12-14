# Pass 21 – Permission hardening, money parser fix, and Auth account verification

## Completed
- Hardened `src/supabase-auth-gateway.mjs` to deny unknown modules and actions by default.
- Tender authorization now uses stable `app_users.user_id` UUIDs (Anass, Wael, Karim) and permits only `view` and `add`; Shadi remains excluded.
- `createAlmAuth` now accepts an initialized `uiClient` without requiring a redundant `createClient` factory.
- Executed the auth gateway tests: **6 passed, 0 failed**.
- Found and fixed an over-escaped digit pattern in `parseMoney` inside `migration-payload-preview.mjs`. Before the fix, valid numeric strings such as `100` and `1,000.50` were incorrectly rejected. Added regression tests.
- Executed money parser regression tests: **2 passed, 0 failed**.
- Executed strict financial audit tests against the supplied ALM backup: **5 passed, 0 failed**. Missing WHT values remain explicit blockers and are not converted to zero.
- Queried Supabase Auth and `public.app_users` read-only. All four Auth accounts exist, are not deleted, and match active app profiles with the expected UUIDs and roles:
  - Anass – `super_admin`
  - Wael, Karim, Shadi – `full_access`
- Inspected the current `index.html`: it still has a hard-coded `currentUser` object, name-based flagship authorization, a legacy `role === "Admin"` check, and localStorage persistence for tenders. No HTML integration was performed in this pass.

## Live schema checks
Read-only inspection confirmed required fields and foreign keys for subcontractors, work items, progress stages, weekly reports, project To-Dos, payments, variations, variation payment stages, manpower, and equipment. Weekly reports require report_date/start_date/end_date; work items and stages require confirmed parent UUIDs. These constraints must be satisfied before any live repository writes.

## Still not enabled
- No login overlay or live session gate in `index.html`.
- No repository adapter / live operational data reads or writes.
- No migration, RLS policy change, Storage upload, production data write, deployment, merge, or main-branch change.
- The existing Auth accounts are verified, but the application still must be connected safely to the session and repository layer before users should operate the ERP against Supabase.

## Test summary
**13 passed, 0 failed** across auth permissions, migration money parsing, and strict financial audit.
