# ALM ERP — Authorization Migration Draft Review (Pass 6)

**Branch:** `supabase-integration`  
**Review scope:** Seven SQL migration drafts currently present on this branch.  
**Live database:** `wzgwpzzdurccghdudedi` (schema read-only).  
**No migration was executed.**

## 1. Migration inventory verified on this branch

All seven expected files are present:
1. `20261212000100_create_authorization_catalogue.sql`
2. `20261212000200_create_project_access_and_user_grants.sql`
3. `20261212000300_add_management_identity_columns.sql`
4. `20261212000400_create_audit_log.sql`
5. `20261212000500_create_authorization_helpers.sql`
6. `20261212000600_seed_confirmed_full_access_permissions.sql`
7. `20261212000700_replace_broad_rls_policies.sql`

These are source-control drafts, not applied migrations. The live database migration history was previously found empty.

## 2. Checks that passed in source review

- Migration 001 creates role/permission catalog tables additively and explicitly keeps tender access outside role inheritance.
- Migration 002 defines project assignments and user-specific grants; it does not seed Auth UUIDs or project/tender grants.
- Migration 003 adds canonical identity UUID columns while retaining display-name fields and intentionally performs no automatic name-to-user backfill.
- Migration 004 creates an audit table but does not claim to install trusted audit triggers.
- Migration 005 uses SECURITY DEFINER helpers with an empty search_path and revokes public/anon execution before granting authenticated execution.
- Migration 006 seeds Full Access operational permissions but excludes management, system administration, and tender grants.
- The permission keys referenced in migration 007 were compared against the keys seeded in migration 006: **no missing keys were found**.
- Migration 007 has preflight checks before dropping the audited broad policies and checks that populated metadata Storage paths resolve to objects in the private bucket.
- The intended policy design keeps Tenders as explicit user grants with SELECT/INSERT only, management temporarily Super Admin-only, and legacy/unclassified Storage objects restricted.

## 3. Blocking review findings

### Finding A — Storage upload requires a metadata-first workflow

Migration 007's Storage INSERT policy authorizes a new object only when a matching metadata row already exists with `storage_path = storage.objects.name` and the caller has the relevant upload permission.

That is not compatible with the common client sequence “upload file, then insert metadata row”. The first operation would fail the Storage policy.

**Required adapter contract:** generate a unique object path first; insert the metadata row containing that exact path; upload the object; if upload fails, safely remove the pending metadata row. On any partial failure, record and reconcile the orphan/pending state. This sequence must be tested with the final RLS policies before production.

This is not necessarily a SQL defect; it is a critical ordering requirement for the frontend/repository layer.

### Finding B — Storage path ownership must be immutable or verified on update

The Storage UPDATE policy checks the old and new object names against metadata rows. The frontend must not rename an object independently of its metadata row. A coordinated metadata/path change needs a controlled two-step or server-side operation and tests for failure recovery. Avoid client-side path changes that temporarily remove the authorization link.

### Finding C — Tender policy is intentionally narrower than the file metadata UI

The SQL draft grants tender table/folder/document SELECT and INSERT only. It does not create tender UPDATE or DELETE policies. Storage also has no tender-object UPDATE/DELETE grant. This matches the approved current permission rule (Anass/Wael/Karim view/add only; Shadi excluded), but means the frontend must not expose edit/delete actions for tender records or their uploaded files.

### Finding D — Verify project delete is truly Super Admin-only

Migration 007 expresses project deletion through `projects.delete`. Migration 005 makes Super Admin pass general permissions, while migration 006 excludes project-master delete from Full Access. Under the current confirmed role assignment (Anass is the only Super Admin), this yields the intended result. Keep the role constraint and Super Admin identity invariant enforced; do not add another Super Admin without revisiting this rule.

### Finding E — General Manager role branch is not supported by the live role CHECK

Migration 005's `has_project_access` contains a `general_manager` role branch. The live `app_users.role` CHECK currently permits only `super_admin` and `full_access`. The branch is currently unreachable. It should be removed from the draft or supported through a separately approved role migration; do not silently expand the live role CHECK.

### Finding F — Management identity columns are additive but not yet an authorization model

Migration 003 adds UUID identity references and a meeting participant table, but no identity backfill is performed. Migration 007 still makes management tables Super Admin-only. This is a safe temporary restriction, not a completed manager-level visibility implementation. Do not loosen those policies until verified Auth identities and recipient/participant rules are tested.

## 4. Preflight and production sequencing

The draft ordering is logically dependent:
- 001 must precede 002 and 005.
- 002 must precede 005 and 007.
- 003 is needed before any recipient/assignee identity-specific RLS.
- 004 creates audit storage only; trusted audit triggers/retention/redaction still need separate review.
- 005 helpers must exist before 007 references them.
- 006 permission catalogue entries/grants must exist before 007 policy evaluation.
- 007 is the policy cutover and should be last, after all data/path preconditions and tests.

The migration 007 preflight explicitly requires existing policy names and the expected single broad Storage policy. If live policies differ, it aborts. Do not weaken or bypass that preflight; refresh the live inventory instead.

## 5. Remaining items before any test execution

1. Obtain a zero-cost isolated test environment or an explicitly approved alternative. No Supabase development branch was created because that can incur hourly charges.
2. Prepare fixture users/projects/tenders in the isolated test database, using verified Auth UUIDs only.
3. Test all four CRUD operations for each project module, including negative cross-project attempts and child-row parent-chain checks.
4. Test Tender SELECT/INSERT for Anass, Wael and Karim; deny Shadi and deny tender UPDATE/DELETE for everyone.
5. Test Super Admin-only management and system administration.
6. Test Storage metadata-first upload, download, replacement/update, deletion, orphan cleanup, legacy MANHATTAN paths, and unclassified root ZIP denial.
7. Compare the live policy inventory immediately before any eventual policy replacement.

## 6. Safety boundary

This review only read GitHub files and live schema metadata. It did not apply SQL, alter RLS, change Storage policies/objects, modify Auth users, edit `index.html`, create a Supabase branch/project, merge branches, or deploy.
