# ALM ERP — First Data-Mapping Pass

Branch: `supabase-integration`
Scope: source inspection and mapping design only. No runtime code or database writes.

## 1. Current browser-side sources confirmed

| Area | Current browser persistence | Database target | Mapping status |
|---|---|---|---|
| Projects | `localStorage: alm_projects` | `public.projects` | Partial mapping known; requires legacy-ID reconciliation |
| Tenders | `localStorage: alm_tenders` | `public.tenders` | Partial mapping known; tender folders/documents require separate mapping |
| Drawings | `localStorage: alm_drawings` plus IndexedDB file store | `public.drawings`, `public.drawing_folders`, Storage bucket | Not ready; file and folder IDs need mapping |
| Management tasks/meetings/instructions | `localStorage: alm_management_*` | `management_tasks`, `management_meetings`, `management_instructions`, recipients | Not ready; visibility model is Super Admin-only pending approval |
| Documents / BOQ / Reports / Variations / Payments / Subcontractors | Multiple browser stores and IndexedDB file databases | Corresponding public tables and `alm-files` | Not ready; full module-by-module extraction required |
| Company logo / flagship image | `localStorage` data URLs | No confirmed dedicated table/path mapping | Not ready |

The application also contains a full-backup routine exporting ALM-prefixed localStorage keys and known IndexedDB file databases. This must be used as a source-preservation mechanism before any data migration. Do not use the app's restore routine as a migration mechanism.

## 2. Confirmed projects field mapping

| Browser field | Database field | Notes |
|---|---|---|
| `id` | `legacy_id` | Browser IDs may be numeric/string; do not use them as database UUIDs |
| generated database UUID | `id` | Store UUID and maintain a legacy-to-UUID lookup |
| `name` | `name` | Direct |
| `code` | `code` | Direct |
| `client` | `client` | Direct |
| `manager` | `manager` | Direct |
| `location` | `location` | Direct |
| `contractValue` | `contract_value` | Validate numeric conversion and currency semantics |
| not confirmed in browser excerpt | `currency` | Must not invent |
| `startDate` | `start_date` | Date conversion |
| `completionDate` | `completion_date` | Date conversion |
| `status` | `status` | Must match Active / Delayed / On Hold / Completed |
| `progress` | `progress` | Numeric 0–100 |
| `description` | `description` | Direct |
| `erpGoLiveDate` | `erp_go_live_date` | Confirm object property name in save handler |
| `previousWeeklyReportsArchive` | `previous_weekly_reports_archive` | Confirm object property name in save handler |

Important: the current app seeds sample projects if `alm_projects` is absent. That behavior must be disabled in the authenticated/cloud-backed mode; demo defaults must never be inserted into the live database automatically.

## 3. Confirmed tender field mapping

Database table `public.tenders` includes:
- `id` UUID and `legacy_id` text unique
- `name`, `reference`, `client`
- `submission_deadline`, `status`, `created_date`
- `technical_submission_link`, `client_drive_link`
- `created_by`, `created_at`, `updated_at`

Browser module initializes `tenders` from `localStorage.alm_tenders`. The tender UI object shape and folder/document object shape still need complete inspection before adapter implementation. Tender authorization remains separate from Full Access.

## 4. Confirmed relational constraints affecting migration

- Project child records reference the database UUID in `project_id`; this includes documents, folders, drawings, weekly reports, equipment, manpower, payments, variations, BOQ, reports, todos, subcontractors, and progress picture links.
- Document and drawing folder references are composite relationships using `(project_id, folder_id)`.
- Tender folders/documents reference `tender_id` and composite folder relationships.
- Subcontractor work items and progress stages use parent UUID relationships.
- Weekly reports store several repeated sections as JSONB arrays/objects; this needs explicit JSON shape validation, not blind field renaming.

## 5. Migration order recommended

1. Export and verify a full ALM browser backup (localStorage + IndexedDB) from the authoritative browser profile.
2. Inspect all four existing `app_users` records and verify Auth user IDs/profile linkage; never create replacement users without approval.
3. Implement Auth/session and active-profile resolution.
4. Build read-only project and tender adapters with UUID/legacy-ID translation.
5. Compare counts and record-level checksums/field diffs before any write.
6. Migrate project child tables in dependency order.
7. Migrate file metadata and blobs only after each browser IndexedDB database/store and every legacy file reference has been mapped.
8. Test permissions for all four accounts, including Tenders and Management restrictions.
9. Only then request approval for production cutover.

## 6. Explicit blockers before code integration

- No login form or Supabase Auth implementation was found in the current HTML; the app hard-codes a temporary `currentUser`.
- Some UI checks rely on display name or legacy role strings (`GM`, `Admin`) and are not valid authorization controls.
- Browser file payloads live in IndexedDB and must not be discarded when database metadata is moved.
- Existing Storage object paths include legacy conventions; exact path-to-record matching must be completed before changing Storage policies.
- The live database migration history was previously observed as empty; pending SQL migration files must not be assumed applied.
- The live broad RLS policies must not be replaced until the complete frontend mapping and staging tests pass.

## 7. Safety boundary

This document is a mapping plan, not an executed migration. No production SQL, user records, files, local browser data, live branch, or deployment was changed.
