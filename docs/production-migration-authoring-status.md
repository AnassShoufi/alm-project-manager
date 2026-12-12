# ALM ERP — Migration Authoring Status

**Branch:** `alm-erp-production`  
**Target project (reference only):** `wzgwpzzdurccghdudedi`  
**Status:** SQL files drafted and committed for review only.  
**Execution status:** No SQL migration has been applied to Supabase.

## Files authored

1. `supabase/migrations/20261212000100_create_authorization_catalogue.sql`
   - Creates `app_roles`, `app_permissions`, and `role_permissions`.
   - Seeds the proposed role catalogue only.
   - Does not seed role-permission grants because the full role matrix is not approved.

2. `supabase/migrations/20261212000200_create_project_access_and_user_grants.sql`
   - Creates project assignment and user-specific permission grant tables.
   - Does not insert employee UUIDs or tender grants.

3. `supabase/migrations/20261212000300_add_management_identity_columns.sql`
   - Adds UUID identity columns for task assignees, instruction senders and recipients.
   - Creates normalized meeting participants.
   - Retains all legacy text/JSON fields and performs no guessed backfill.

4. `supabase/migrations/20261212000400_create_audit_log.sql`
   - Creates the audit log table and lookup indexes.
   - Does not yet add audit triggers or application read policies.

## Deliberately not authored yet

The following migrations are blocked until their complete policy logic can be reviewed against the verified schema and approved permission matrix:

- Authorization helper functions and role/permission seeding.
- Replacement of existing broad RLS policies on all business tables.
- Tender allow-list policies and Storage path authorization.
- Table/function grants, privilege revocations, and final integrity hardening.

The current database has broad `FOR ALL` policies on most business tables and one broad active-user Storage policy for `alm-files`. The new tables are created with RLS enabled and no policies in these draft scripts; this is default-deny at the RLS layer, subject to the existing database grants.

## Required before the next migration batch

1. Approve the exact role-to-permission matrix for roles other than the already defined Super Admin and General Manager semantics.
2. Verify production Auth UUIDs for Anass, Wael and Karim. Do not reuse test-account UUIDs based on display names.
3. Complete exact constraint, function dependency, grant and Storage policy inventory.
4. Confirm the weekly-report annual uniqueness rule.
5. Design and test operation-specific policies for direct tables, child-table parent chains, folders/files and company-wide tenders.
6. Prepare negative RLS/Storage tests before any live application.

## Safety boundary

These commits change only the GitHub development branch. They do not change Supabase schema, RLS, Storage, Auth users, production data, the `main` branch, or the live GitHub Pages deployment. Applying any SQL requires separate explicit approval.
