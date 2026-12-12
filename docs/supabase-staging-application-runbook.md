# ALM ERP — Supabase Staging Application and Cutover Runbook

**Branch:** `alm-erp-production`  
**Status:** Preparation complete for staging setup; no Supabase changes have been made.  
**Target production project reference:** `wzgwpzzdurccghdudedi`  
**Production changes:** Not authorized by this runbook.

## 1. Scope and hard stop

This runbook describes the next work after repository preparation. It does not authorize applying SQL to the production Supabase project.

The next stage requires a separate isolated Supabase environment that reproduces the relevant production schema, RLS policies, Storage bucket/policies and sanitized representative data. The policy migration contains strict preflight checks against the audited baseline; it is not intended to run on an empty project.

## 2. Migration files and required order

Apply to a disposable clone only, after reviewing the exact file contents:

1. `20261212000100_create_authorization_catalogue.sql`
2. `20261212000200_create_project_access_and_user_grants.sql`
3. `20261212000300_add_management_identity_columns.sql`
4. `20261212000400_create_audit_log.sql`
5. `20261212000500_create_authorization_helpers.sql`
6. `20261212000600_seed_confirmed_full_access_permissions.sql`
7. `20261212000700_replace_broad_rls_policies.sql`

The last migration replaces the 27 audited broad public policies and the broad Storage policy. It checks that the audited policy baseline is unchanged, that required helper functions exist, that populated metadata paths match objects in `alm-files`, and that metadata object paths are not duplicated. It aborts rather than guessing if the baseline differs.

## 3. Before applying to staging

- Create a separate disposable Supabase project or a sanitized clone; do not use production as the test target.
- Preserve a restorable snapshot of the staging schema, policies, grants, functions and Storage metadata.
- Copy only sanitized representative rows needed for tests; use dedicated disposable Auth identities.
- Reproduce the audited broad policy names exactly if testing the strict preflight against a cloned baseline.
- Verify all referenced tables, columns, constraints, helper functions and bucket names against the clone.
- Record the clone's project reference and ensure all credentials/URLs point to staging.
- Never put a service-role key in `index.html`, browser storage, GitHub, or a client-side bundle.

## 4. Staging test sequence

1. Apply migrations 001–006 and inspect the created tables, grants, permission rows and helper definitions.
2. Confirm `full_access` has CRUD/upload grants for approved operational/commercial modules, but no `projects.delete`, management, system administration or tender grants.
3. Create dedicated test Auth users and profiles for Anass, Wael, Karim, Shadi, inactive, unassigned and assigned-project cases.
4. Insert explicit `tenders.view` and `tenders.create` user grants only for Anass, Wael and Karim's disposable test UUIDs.
5. Apply migration 007 only after its preflight conditions are satisfied.
6. Run the full positive/negative matrix in `authorization-test-matrix.md` through SQL and the Supabase API using authenticated JWTs.
7. Test Storage metadata-first upload and object-first rejection, exact-path matching, replacement, deletion ordering, cross-project denial and tender restrictions.
8. Test the existing legacy BOQ/report objects and confirm that folder placeholders and the root ZIP remain inaccessible to Full Access until classified.
9. Capture post-test policy/function/grant inventories and compare them with the expected matrix.
10. Reset or discard the disposable project after the tests; do not promote it to production automatically.

## 5. Production preconditions

Production application is a separate approval gate. Before it can be considered:
- all staging tests pass;
- production Auth UUIDs for Anass, Wael and Karim are verified by an approved identity process;
- no test Auth UUID is reused;
- the production Storage path inventory is reconciled and duplicate/unmatched metadata paths are resolved;
- the app's Supabase authentication and persistence adapter has been implemented and tested;
- all legacy browser profiles have been exported and reconciled using the migration plan;
- rollback/forward-recovery steps are rehearsed;
- a maintenance window, backup and owner sign-off are recorded;
- the exact migration SHAs and production action list are approved separately.

## 6. Rollback and recovery

- On staging, restore the pre-migration snapshot or recreate the disposable clone if any test fails.
- Do not restore the old broad active-user policies in production as a rollback; they are the known security defect.
- For a production failure after an approved cutover, use a rehearsed forward-fix or restore plan that preserves least privilege. Do not reopen all-row access to every active employee.
- Keep the current browser app and immutable Phase 5 exports available until data and attachment reconciliation is signed off.
- Never delete local backups, source files or old Storage objects as part of an unverified migration.

## 7. Explicit stop point

The repository preparation stage ends here. The next required action is to provision/prepare the isolated Supabase staging environment and run the migrations/tests there. No production Supabase SQL, Auth, RLS, Storage, data import, frontend deployment, `main` update or GitHub Pages deployment is included in this work.
