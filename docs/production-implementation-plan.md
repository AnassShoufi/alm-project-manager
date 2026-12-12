# ALM ERP — Production Implementation & Security Test Plan

**Status:** Draft for review — no production changes authorized by this document  
**Target branch:** `alm-erp-production`  
**Supabase project:** `wzgwpzzdurccghdudedi`

## 1. Implementation guardrails

- Keep the existing application and its modules; refactor incrementally.
- Treat Supabase as the only authoritative store for production business data and uploaded files.
- Do not use localStorage or IndexedDB as durable production persistence. Temporary UI preferences/cache may be considered separately and must never override server records.
- Never expose a Supabase service-role/secret key in browser code. Use the publishable/anon client key with authenticated sessions and database/storage RLS.
- Do not deploy to the live GitHub Pages branch during development.
- Do not apply database DDL, alter existing RLS policies, change Storage policies, or delete test data until the exact migration and rollback plan are reviewed and explicitly approved.
- Preserve existing business workflows and exports; test them after each module migration.

## 2. Work phases and acceptance gates

### Phase A — Baseline and dependency inventory

1. Freeze a known-good copy of the current application on this development branch.
2. Map every persistence function to its module, table, and file store.
3. Record each module's read, create, edit, delete, approval, upload, download, and export operations.
4. Identify data currently held only in browser storage and any cross-module dependencies.
5. Confirm how tenders are scoped (company-wide or linked to projects).
6. Confirm the reporting-period rule for weekly reports and the current uniqueness constraint.
7. Confirm the final employee roster and login email addresses; current database users are test accounts and must not be assumed to be production identities.

**Gate A:** inventory reviewed; no data migration begins until the source-of-truth mapping is complete.

### Phase B — Authorization and database design

1. Confirm the business role catalogue and delegation-of-authority matrix.
2. Confirm company-wide roles and which roles may access all projects.
3. Confirm project assignment lifecycle, including temporary access and removal.
4. Confirm whether per-user permission exceptions are required.
5. Define module keys and action keys consistently between UI and database.
6. Design RLS for every existing table, including tables without a direct `project_id`.
7. Design Storage object paths and policies matching the related record's project and module permissions.
8. Define audit events, retention, and who can read audit records.
9. Prepare forward migration and rollback scripts, plus test fixtures in a non-production environment where available.

**Gate B:** written approval of the exact schema, policies, Storage rules, and migration/rollback scripts. No Supabase mutation before this gate.

### Phase C — Authentication foundation

1. Add the Supabase client configuration using public client configuration only.
2. Implement sign-in, sign-out, session restoration, and expired-session handling.
3. Resolve the signed-in identity to `app_users.user_id = auth.uid()`.
4. Deny application access when no matching active employee profile exists.
5. Add a controlled administrator workflow for invitations and employee deactivation.
6. Ensure user profile, role, and assignment changes are fetched from trusted database records.

**Acceptance:** an unauthenticated user cannot read application data; an inactive or unregistered user cannot access protected modules or data.

### Phase D — Data access layer

1. Introduce a centralized service/repository layer without changing module UI behavior unnecessarily.
2. Separate server records from temporary UI state.
3. Standardize loading, empty, validation, permission-denied, network-error, and retry states.
4. Ensure writes report server success/failure and do not display false success.
5. Add safe pagination/filtering for large lists.
6. Add concurrency handling where multiple users may edit the same record.

**Acceptance:** module code no longer treats browser storage as the authoritative business database.

### Phase E — File storage

1. Inventory existing IndexedDB file references and accepted file types/size limits.
2. Define private Storage paths and metadata records.
3. Upload with authenticated access and enforce Storage RLS.
4. Download through authenticated requests or short-lived signed URLs.
5. Handle replacement, deletion, orphan cleanup, and failed uploads.
6. Confirm that a user cannot retrieve another project's files by guessing an object path.

**Acceptance:** authorized users can upload/download their files; unauthorized users receive denial even when they know the object path.

### Phase F — Incremental module migration

Migrate in dependency-aware order, not all at once:

1. Projects and employee/project access.
2. Documents, document folders, drawings, and drawing folders.
3. Weekly reports and progress pictures.
4. Manpower and equipment.
5. Subcontractors and progress stages.
6. Payments and variations, including approval and audit controls.
7. BOQ and reports.
8. Tenders and tender documents/folders after tender scope is confirmed.
9. Tasks, meetings, management instructions, and recipients.
10. Dashboard and cross-module summaries after source modules are stable.

For each module: migrate reads, then writes, then uploads, then exports/reports; run its regression tests before proceeding.

**Acceptance:** each migrated module passes its functional and authorization tests before the next module is migrated.

### Phase G — Production readiness

1. Verify final users, roles, project assignments, and account recovery process.
2. Verify backups and restore procedure.
3. Verify audit logging and monitoring.
4. Test performance with realistic record counts and concurrent users.
5. Test all exports and critical workflows.
6. Complete security review and obtain go-live approval.
7. Deploy only after explicit approval of the exact release and target.

## 3. Required security test matrix

Run each test with separate test identities representing the relevant roles and project assignments. Tests must be executed against the database/API, not only by hiding UI buttons.

| ID | Scenario | Expected result |
|---|---|---|
| SEC-01 | No authenticated session reads a protected table | Denied |
| SEC-02 | Authenticated identity has no active `app_users` row | Denied |
| SEC-03 | Inactive employee attempts read/write | Denied |
| SEC-04 | Project user reads an assigned project row | Allowed only with module view permission |
| SEC-05 | Project user reads an unassigned project's row | Denied |
| SEC-06 | Assigned user lacks create permission and inserts | Denied |
| SEC-07 | Assigned user lacks edit permission and updates | Denied |
| SEC-08 | User attempts to change `project_id` to an unassigned project | Denied |
| SEC-09 | User attempts to grant themselves role/project access | Denied |
| SEC-10 | User attempts to modify another employee's profile/role | Denied |
| SEC-11 | User without approval permission approves a payment/variation | Denied |
| SEC-12 | User accesses another project's Storage object by known path | Denied |
| SEC-13 | Authorized user uploads/downloads within permitted project/module | Allowed |
| SEC-14 | User attempts to read or modify audit records | Denied unless explicitly authorized |
| SEC-15 | User changes a record through a direct API call bypassing the UI | Same RLS result as normal UI |
| SEC-16 | User loses project assignment while signed in | Subsequent requests denied; session refresh/revalidation behavior verified |
| SEC-17 | Update policy checks both old-row visibility and new-row validity | Unauthorized row moves denied |
| SEC-18 | Company-wide role accesses company-wide records | Allowed only for explicitly approved role and module actions |

## 4. Functional regression checklist

For every migrated module, verify:

- Existing records load correctly from the server.
- Create, edit, delete, and approval behavior matches the approved permission matrix.
- Required fields and validation remain intact.
- Search, filters, sorting, pagination, and navigation work.
- Cross-module links and summaries remain correct.
- Upload, preview, download, and deletion work where applicable.
- Excel/PDF exports contain the expected server data.
- Refreshing or opening the app on another device shows the same saved records.
- Two users working concurrently do not silently overwrite each other's changes.
- Network interruption does not produce false success or silent data loss.

## 5. Decisions required before database implementation

These are business decisions, not safe assumptions:

1. **Role matrix:** approve or amend the proposed module/action permissions.
2. **Company-wide access:** confirm whether General Manager has unrestricted company-wide access, and whether any other role does.
3. **Project assignments:** confirm who grants/revokes access and whether temporary assignments are needed.
4. **Overrides:** decide whether individual permission overrides are needed in addition to roles.
5. **Tenders:** company-wide opportunity register or project-linked workflow?
6. **Weekly reports:** can week numbers repeat each year, and what uniquely identifies a reporting period?
7. **Approvals:** identify who may approve payments, variations, weekly reports, and other controlled actions.
8. **Production identities:** provide/confirm the real employee roster and email addresses; do not promote test users by assumption.
9. **File limits:** confirm allowed formats, maximum upload size, and retention expectations.

## 6. Current non-actions

This plan has not:
- changed the Supabase schema or data;
- changed any RLS or Storage policy;
- created or deleted Auth users;
- migrated browser data;
- modified the production branch or live deployment.

The next technical deliverable should be an exact, reviewable database migration proposal and a module-by-module persistence map. It must remain unapplied until explicitly approved.
