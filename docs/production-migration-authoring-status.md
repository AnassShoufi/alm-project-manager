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
5. `supabase/migrations/20261212000500_create_authorization_helpers.sql`
   - Adds active-user, role, permission, project-scope and tender-scope helper functions.
   - Tender permissions require explicit user grants and are not inherited from Super Admin or General Manager.
   - Does not replace any business-table or Storage RLS policies.

## Deliberately not authored yet

The following migrations are blocked until their complete policy logic can be reviewed against the verified schema and approved permission matrix:

- Role/permission seeding and reconciliation of the existing `app_users.role` CHECK constraint (`super_admin`, `full_access`) with the new role catalogue. No automatic mapping of `full_access` to General Manager has been assumed.
- Replacement of existing broad RLS policies on all business tables.
- Tender allow-list policies and Storage path authorization.
- Table/function grants, privilege revocations, and final integrity hardening.

The current database has broad `FOR ALL` policies on most business tables and one broad active-user Storage policy for `alm-files`. The new tables are created with RLS enabled and no policies in these draft scripts; this is default-deny at the RLS layer, subject to the existing database grants.

## Required before the next migration batch

1. Approve the exact role-to-permission matrix for roles other than the already defined Super Admin and General Manager semantics.
2. Verify production Auth UUIDs for Anass, Wael and Karim. Do not reuse test-account UUIDs based on display names.
3. Complete exact constraint, function dependency, grant and Storage policy inventory. Initial read-only inspection confirmed `is_alm_active_user()` and `is_alm_super_admin()` are SECURITY DEFINER with an empty search_path; `is_alm_super_admin()` grants still require a dependency-aware review.
4. Confirm the weekly-report annual uniqueness rule.
5. Design and test operation-specific policies for direct tables, child-table parent chains, folders/files and company-wide tenders.
6. Prepare negative RLS/Storage tests before any live application.

## Safety boundary

These commits change only the GitHub development branch. They do not change Supabase schema, RLS, Storage, Auth users, production data, the `main` branch, or the live GitHub Pages deployment. Applying any SQL requires separate explicit approval.

## Latest review work — 12 December 2026

6. `supabase/migrations/20261212000600_seed_confirmed_full_access_permissions.sql`
   - Seeds explicit Full Access CRUD/upload grants for approved operational/commercial modules.
   - Does not grant project-master deletion, management, system administration or Tenders.
   - Tenders remain explicit user grants only.
7. `supabase/migrations/20261212000700_replace_broad_rls_policies.sql`
   - Requires the audited baseline of exactly 27 public policies and one broad Storage policy; aborts if the baseline differs.
   - Replaces broad project policies with operation-specific RLS, resolves indirect parent chains, and limits Tenders to explicit SELECT/INSERT.
   - Restricts Management to Super Admin pending a separate visibility decision.
   - Replaces broad Storage access with exact metadata-path authorization, including project file CRUD and tender view/create only.
   - Contains preflight checks for unmatched and duplicate metadata paths.
   - Draft only; not applied to Supabase.
8. `docs/rls-parent-relationship-review.md`
   - Documents verified composite folder/file relationships and indirect project-parent chains.
   - Records management-table identity/scope gaps and the weekly-report unique constraint.
9. `docs/draft-rls-policy-matrix.md`
   - Maps tables to module permission namespaces and row ownership predicates.
   - Defines SELECT/INSERT/UPDATE/DELETE and approval gates separately.
   - Records confirmed Super Admin, General Manager, and restricted tender rules.
   - Explicitly leaves unapproved role grants unset and lists implementation blockers.

The policy matrix is a design blueprint, not executable SQL. No RLS policy migration has been authored or applied. The current broad permissive policies remain live and are a production security blocker. PostgreSQL permissive policies combine using OR, so narrower permissive policies cannot safely be added alongside the existing broad policies as a substitute for replacing them.

## Latest read-only readiness audit — 12 December 2026

10. `docs/live-storage-and-identity-readiness-audit.md`
   - Records current active profile role distribution without treating test UUIDs as production identities.
   - Audits the 9 current `alm-files` objects and confirms that existing paths use legacy `MANHATTAN/...` naming, not the proposed UUID-first convention.
   - Confirms the 5 populated BOQ/report metadata paths align with the observed legacy path style.
   - Identifies an unclassified root-level ZIP object that must be linked to an authorized record or denied to ordinary users.
   - Finds no current weekly-report project/week pair spanning multiple ISO years; this does not settle the future annual recurrence rule.

**Next blocker:** Storage policy SQL must not be authored against the proposed canonical paths until the frontend upload handlers and all module-specific legacy paths are inventoried and a safe compatibility/migration plan is approved. The live broad Storage policy remains unchanged and remains a security blocker.


## Frontend persistence audit — 12 December 2026

11. `docs/frontend-storage-handler-audit.md`
   - Audits the current `index.html` frontend on `alm-erp-production`.
   - Finds no Supabase client/API/Storage integration in the audited frontend.
   - Confirms primary project and several module metadata families remain in browser localStorage, while documents, drawings, reports, variation/payment-stage PDFs and tender binaries use five separate IndexedDB databases.
   - Identifies BOQ data-URL embedding, browser-local identity checks, split metadata/file lifecycle, and orphan/partial-delete risks.
   - Recommends an adapter-based migration that preserves the UI, maps exact metadata relationships, and links private Storage objects to authorized metadata records.

**Next blocker:** Do not draft final Storage path policies or change frontend persistence until the exact module payload-to-column mapping, foreign-key chains, and legacy browser-file import/verification process have been reconciled. The current frontend is not yet a multi-user Supabase application. No frontend code or live Supabase configuration was changed by this audit.


## Live database relationship and constraint validation — 12 December 2026

12. `docs/database-relationship-and-constraint-validation.md`
   - Revalidates live foreign keys using PostgreSQL catalog definitions, including composite project/folder and tender/folder relationships and indirect subcontractor/variation parent chains.
   - Records current unique/check constraints relevant to application payload validation.
   - Flags a likely BOQ folder deletion defect: composite `ON DELETE SET NULL` includes the NOT NULL `project_id` column unless a column list narrows the action.
   - Records inconsistent folder deletion semantics across Documents, Drawings, Reports, BOQ and Tenders.
   - Flags the one-row-per-project progress-picture link constraint for business confirmation.
   - Confirms no schema changes were applied.

**Next blocker:** Complete handler-by-handler UI payload validation and obtain decisions on BOQ folder deletion behavior and progress-picture link cardinality before implementing the persistence adapter or final Storage policies.


## Frontend persistence and file-handler audit — 12 December 2026

13. `docs/frontend-persistence-and-file-handler-audit.md`
   - Inspected `index.html` on `alm-erp-production` (blob SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`).
   - Found browser-local persistence: 51 `localStorage` occurrences and 27 `indexedDB` occurrences.
   - No Supabase client or Storage upload/download/signed-URL calls were found in this file.
   - Mapped Documents, Drawings, Reports, BOQ, Variation PDFs, Tender documents, Payment invoices, Subcontractor stage invoices, Weekly Report photos, and company branding assets to their current local storage mechanisms and intended metadata tables.
   - Identified the key cross-device limitation: IndexedDB/localStorage do not synchronize between user devices/browsers.
   - No application code or live Supabase configuration/data was changed.

**Next stage:** Complete the remaining module payload mapping and define the legacy browser-data extraction/import plan. Preserve local backups until imported data and attachment checksums/counts are reconciled. No production cutover should occur before this is tested on a separate test environment.


## Remaining module payload and migration audit — 12 December 2026

14. `docs/remaining-module-payload-and-migration-audit.md`
   - Maps Payments, Weekly Reports and Manpower UI fields to verified database columns.
   - Records the Subcontractor parent chain and invoice Storage destination; marks full UI payload mapping as pending.
   - Confirms Equipment, Project Todos, Progress Picture Links and Management table schemas while explicitly preserving unverified frontend mappings as open work.
   - Defines a non-destructive browser export/import, parent-first loading, checksum verification and reconciliation contract.
   - Flags the weekly-report annual uniqueness rule, one-link-per-project constraint, equipment status semantics and management identity normalization as unresolved.
   - No frontend code or live Supabase configuration/data was changed.

**Next stage:** finish handler-level inspection for Subcontractors, Equipment, Project Todos, Progress Picture Links and Management modules; then design a browser export utility that reads localStorage and each IndexedDB store without deleting or modifying source data. Do not implement cloud persistence or production cutover until the security policies and migration tests are approved.


## Combined module and browser migration readiness audit — 12 December 2026

15. `docs/combined-module-and-browser-migration-readiness-audit.md`
   - Completed handler-level mapping for nested Subcontractor → Work Item → Progress Stage payloads and invoice file data.
   - Completed Equipment mapping, explicitly preserving separate `status` and `deployment_status`.
   - Identified the actual project To-Do collection as `project.todoList[]` and mapped its fields.
   - Confirmed Progress Pictures is a single Google Drive folder URL per project in the current UI.
   - Documented Management Tasks/Meetings/Instructions localStorage collections and parent/recipient normalization constraints.
   - Discovered and reviewed the existing Phase 5 full browser backup/restore utility. It exports ALM-prefixed localStorage and allowlisted IndexedDB stores, packs Blob/File values as base64, validates backup format and supports local restore.
   - Documented why the existing utility is local disaster recovery rather than a Supabase migration tool: no UUID mapping, relational import, Storage upload, cryptographic file manifest, or multi-device completeness proof.
   - Proposed staged source capture, normalization, attachment staging, idempotent import and reconciliation workflow.
   - No frontend code or live Supabase configuration/data was changed.

**Next combined stage:** audit the remaining project-level Tasks/Meetings modules and tender/BOQ/document/drawing/report file metadata handlers against the live schema; inspect all known IndexedDB database names and store key schemas against the Phase 5 allowlist; then prepare a migration field dictionary and exception matrix. Keep all work on `alm-erp-production` and do not apply DDL/DML or deploy.


## Multi-module field dictionary and migration exception audit — 12 December 2026

16. `docs/multi-module-field-dictionary-and-migration-exceptions.md`
   - Inspected Documents, Drawings, Reports, BOQ and Tenders handlers and compared their fields with live PostgreSQL column names/nullability.
   - Verified exactly five literal IndexedDB database opens in the inspected frontend, all version 1; each uses one `files` object store with keyPath `id`. The Phase 5 backup allowlist matches these five names.
   - Mapped file metadata to documents/drawings/report_files/boq_files/tender_documents and their folder tables; identified where legacy IDs need a ledger because a target table lacks a legacy ID column.
   - Audited management task, meeting and instruction payloads against live schema, including required fields and recipient child rows.
   - Recorded reminder selector as browser-local preference, not shared meeting data.
   - Added a 12-item exception matrix covering missing/orphan files, cross-profile duplicate IDs, missing required fields, folder hierarchy defects, identity mapping and backup completeness.
   - Ran only a read-only `information_schema.columns` query against Supabase. No data/schema/policy/storage/auth changes.
   - No frontend code changed.

**Next combined stage:** inspect the exact remaining source handlers for Payment invoice and Variation stage file lifecycle and compare every payload against the database constraints; produce the complete migration dependency/ordering graph and an executable-but-not-run validation checklist. Then pause for review before any application-code or database changes.


## Financial attachment and pre-import validation audit — 12 December 2026

17. `docs/financial-attachment-migration-and-preimport-validation.md`
   - Inspected Payments invoice data-URL upload/replace/view/download lifecycle and mapped payment fields to live `payments` columns.
   - Inspected Variation payment-stage PDF lifecycle and mapped nested stage fields to `variation_payment_stages`.
   - Recorded current payable/balance calculations as frontend behavior requiring an authoritative server-side implementation; no database-generated invariant was assumed.
   - Consolidated binary sources across IndexedDB, project JSON data URLs and weekly photo JSONB payloads.
   - Added a parent-first migration dependency graph and dry-run validation checklist covering source completeness, duplicate IDs, financial checks, binary hashes, Storage verification, idempotency and reconciliation.
   - Identified open design decisions for cross-profile ID collisions and branding asset ownership.
   - No live data/schema/policy/Auth/Storage changes and no frontend code changes.

**Next stage:** prepare a formal pre-production test plan and migration runbook with rollback, cutover gates, role-based negative tests, and a staged pilot on a separate test environment. Do not perform any import, policy replacement, or frontend integration until explicitly approved.


## Latest authorization implementation preparation — 12 December 2026

18. `docs/authorization-test-matrix.md`
   - Defines positive/negative tests for all four named users, anonymous/inactive users, project scope, management, tender and Storage paths.
19. `docs/supabase-staging-application-runbook.md`
   - Defines the isolated-clone migration order, staging test sequence, production preconditions and rollback boundary.
20. `docs/frontend-supabase-integration-contract.md`
   - Records the current browser-local persistence blocker and the incremental Auth/repository/Storage integration contract.

**Current stop point:** repository preparation is complete enough to begin a dedicated Supabase staging setup. No SQL has been executed, no Auth users/grants were changed, and no production deployment or frontend changes were made.



## Current consolidated status — 12 December 2026 (supersedes earlier "not yet authored" notes)

The earlier status entries above are historical snapshots. The following two migrations have since been authored and committed on `alm-erp-production`:

- `supabase/migrations/20261212000600_seed_confirmed_full_access_permissions.sql`
   - Seeds explicit CRUD/upload permissions for Full Access across the approved operational/commercial modules, including To-Dos and Progress Picture Links.
   - Does not grant project-master DELETE, Management, system/security administration or Tenders.
   - Tenders are not role-seeded; explicit user grants are still required for Anass, Wael and Karim.

- `supabase/migrations/20261212000700_replace_broad_rls_policies.sql`
   - Preflights the exact audited baseline: 27 public policies and one broad `alm-files` Storage policy.
   - Replaces broad active-user access with operation-specific RLS for direct project tables and indirect subcontractor/variation parent chains.
   - Tenders are explicit-user SELECT/INSERT only; UPDATE/DELETE are denied even for Super Admin.
   - Management records are temporarily Super Admin-only until their visibility model is approved.
   - Project-master DELETE is Super Admin-only; Full Access can delete operational/commercial records within projects.
   - Storage authorization requires exact metadata-path equality, derives ownership from real parent records, and separates tender files from project files.
   - Preflight aborts on unmatched or duplicate populated metadata paths. The unclassified root-level ZIP is denied to all until classified.
   - Draft only; not applied to Supabase.

Additional completed handoff documents:
- `docs/authorization-test-matrix.md`
- `docs/supabase-staging-application-runbook.md`
- `docs/frontend-supabase-integration-contract.md`

**Current repository stop point:** ready to prepare an isolated Supabase staging clone and execute the migration/test sequence there. No SQL has been executed against Supabase; no Auth users, live RLS/Storage policies, production data, frontend source, `main`, or deployment were changed. The current frontend is still browser-local, so database security preparation is not equivalent to completing the multi-user ERP integration.


## Static consistency review — repository only

- Migration 006 defines 57 permission keys; all 57 keys referenced by migration 007 are present.
- Migration 006 seeds 54 explicit `full_access` grants. The only defined but ungranted keys are `projects.delete` and the two tender permissions; Tenders require per-user grants.
- Migration 007 contains 101 policy definitions, including 4 Storage operation policies. The three tender tables have SELECT/INSERT policies only; no tender UPDATE/DELETE policy is created.
- The migration preflight requires the audited 27-policy public baseline and the single broad `alm-files` policy, then checks populated metadata path matches and duplicate paths.
- The SQL received static text/consistency checks only. It has not been parsed or executed by a PostgreSQL engine, and it has not been tested against a database. Disposable-clone execution remains mandatory.
