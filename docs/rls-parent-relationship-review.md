# ALM ERP — RLS Parent-Relationship Review

**Status:** Read-only schema review completed; findings documented on `alm-erp-production` only. No Supabase DDL, RLS, Storage, Auth, or production changes were executed.

## 1. Project-owned file and folder chains

The live schema contains composite foreign keys that preserve project/folder consistency:

- `boq_files(project_id, folder_id) -> boq_folders(project_id, id)`
- `documents(project_id, folder_id) -> document_folders(project_id, id)`
- `drawings(project_id, folder_id) -> drawing_folders(project_id, id)`
- `report_files(project_id, folder_id) -> report_folders(project_id, id)`

The folder tables also constrain parent folders by the same `project_id`. This is a useful integrity control, but RLS must still check project authorization on both parent and child rows. A valid foreign key does not grant access.

## 2. Indirect project ownership

These tables do not carry `project_id` directly and must inherit authorization through their parent chain:

- `subcontractor_work_items` -> `subcontractors.project_id`
- `subcontractor_progress_stages` -> `subcontractor_work_items` -> `subcontractors.project_id`
- `variation_payment_stages` -> `variations.project_id`

Policies for these tables must use an EXISTS predicate that resolves the full chain and calls the project permission helper against the actual parent project. Do not trust a client-supplied project identifier for these rows.

## 3. Company-wide tender chain

Tenders have a separate company-wide authorization boundary. The schema confirms:

- `tender_documents(tender_id, folder_id) -> tender_folders(tender_id, id)`
- `tender_folders(tender_id, parent_id) -> tender_folders(tender_id, id)`
- Tender documents reference their tender parent.

Keep this chain outside project RLS. Apply the dedicated explicit-user tender view/create gate to the tender, folder, document, and matching Storage object operations. The confirmed policy remains SELECT/INSERT only; UPDATE/DELETE remain denied.

## 4. Management records are not project-scoped in the current schema

The inspected live schema shows:

- `management_tasks` has text `assigned_to`, but no project_id or canonical assigned-user UUID.
- `management_instructions` has text sender/recipient representations and no project_id.
- `management_instruction_recipients` references its instruction by `instruction_id`, while recipient identity remains `recipient_name` text.
- `management_meetings` stores attendees in JSONB and has no project_id or normalized attendee relation in the live schema.

The development migrations add proposed UUID identity columns/participant structures, but they do not establish a project scope for these records. Do not invent project-level predicates for them. Their access design needs a separate company-wide management permission and creator/assignee/sender/recipient/participant rules, using UUID identities once provisioned. Legacy display names must not authorize access.

## 5. Weekly report uniqueness issue

The live constraint is:

`UNIQUE (project_id, week_number)`

The table also stores `report_date`, `start_date`, and `end_date`, but no year component in the unique key. This means the same week number cannot recur for the same project in a later year. Whether that is a defect depends on the business rule and historical data. Do not alter the constraint until the owner confirms whether weekly reports are intended to recur annually and the existing records are checked for collisions under a proposed year-aware key.

## 6. Policy authoring implications

1. Keep direct project tables on project-scoped operation-specific policies.
2. Use parent-chain EXISTS checks for subcontractor work items/stages and variation payment stages.
3. Use same-project composite parent relationships for folders/files, while independently checking project permissions.
4. Keep tenders company-wide and governed only by explicit tender grants.
5. Treat management tasks, instructions, recipients, meetings, and participants as a separate authorization domain until scope and UUID-based visibility rules are finalized.
6. Do not seed role-permission grants until the role matrix is approved and the existing `app_users.role` CHECK constraint is reconciled. In particular, do not map `full_access` to `general_manager` without an explicit decision.
7. Do not replace broad live RLS policies until a complete operation-by-operation policy set and negative cross-project tests are ready.

## 7. Remaining blockers before RLS migration

- Final role-to-permission matrix for every role other than the explicitly confirmed Super Admin and General Manager scope.
- Resolution of the live `app_users.role` CHECK constraint and the meaning of existing `full_access`.
- Confirmation of management-record visibility and whether these records are company-wide or should gain project links.
- Confirmation of weekly report annual recurrence rule.
- Verification of exact live Storage object path conventions and metadata linkage for every file-bearing table.
- Disposable-environment tests for the proposed SECURITY DEFINER helpers and complete policy set.

## 8. Safety boundary

This review is documentation only. It does not authorize applying migrations, changing live policies or grants, provisioning users, altering Storage, or deploying the frontend. The production branch and live deployment remain untouched.
