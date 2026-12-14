# ALM ERP — Module Adapter Design and Migration Gate

Branch: `supabase-integration`
Status: design/inspection only. No application runtime changes and no production database writes.

## 1. Project save behavior confirmed

The current `saveProject(event)` handler builds a browser object with:
`name, code, client, manager, location, contractValue, startDate, completionDate, erpGoLiveDate, previousWeeklyReportsArchive, status, progress, description`.

- New project IDs are generated with `Date.now()`.
- Existing projects are updated in the in-memory `projects` array.
- The entire projects array is persisted to `localStorage.alm_projects`.
- The handler does not write to Supabase.
- The project object may also carry nested module arrays (for example payments, variations, equipment, manpower, documents, drawings, reports); those must be inventoried before normalizing into child tables.

Potential defect to address during the adapter implementation: `erpGoLiveDate` and `previousWeeklyReportsArchive` are assigned twice in the object literal. The values are identical in the inspected handler, so the latter entries win; this is redundant but not a current value conflict.

## 2. Tender creation behavior confirmed

The current tender creation flow constructs:
- `id`: string `tender-${Date.now()}`
- `name`, `reference`, `client`
- `submissionDeadline`, `status`, `createdDate`
- `folders`: generated locally by `createTenderFolders()`
- `documents`: initially an empty array
- `technicalSubmissionLink`, `clientDriveLink`

It appends the object to the in-memory `tenders` array and calls `persistTenders()`, which writes the entire array to `localStorage.alm_tenders`.

Database mapping:
- `id` -> `tenders.legacy_id`; database UUID remains `tenders.id`.
- `name` -> `name`
- `reference` -> `reference`
- `client` -> `client`
- `submissionDeadline` -> `submission_deadline`
- `status` -> `status`
- `createdDate` -> `created_date`
- `technicalSubmissionLink` -> `technical_submission_link`
- `clientDriveLink` -> `client_drive_link`
- `folders` and `documents` must be migrated to `tender_folders` and `tender_documents` with a legacy-ID-to-UUID map.

Tender access remains a separate user-grant capability. The adapter must not assume every authenticated ALM user can read or create tenders.

## 3. Critical compatibility rules for adapter design

1. Keep the existing UI object shape during the first integration phase. Translate at the repository boundary rather than rewriting every UI module at once.
2. Keep a persistent mapping of each legacy browser ID to its database UUID. Never derive a UUID from a timestamp/string ID.
3. For project child tables, resolve the project UUID before any insert/update. Never send the browser project ID into UUID `project_id` columns.
4. For folder/document tables, resolve the folder UUID in the same parent scope; folder IDs are not globally interchangeable.
5. For nested arrays, use explicit per-module serializers/deserializers. Do not blindly spread nested arrays into `projects` rows.
6. Keep file blobs in IndexedDB until a verified Storage upload and metadata reconciliation has completed. No eager deletion.
7. Use read-only cloud fetches first and compare counts/content before enabling writes.
8. Do not create sample/default projects when an authenticated cloud account has zero visible projects.

## 4. Implementation gate — not yet cleared

Before adding runtime Auth or data adapters to `index.html`, complete:
- Inventory of every project nested property and each module's actual save/update/delete handler.
- Full tender folder/document/file metadata and IndexedDB reference mapping.
- Confirm Auth user UUIDs match the four `app_users.user_id` profiles.
- Confirm the current `app_users` names/roles/active flags and the exact tender grants, without exposing credentials.
- Confirm all migration files and helper dependencies are present on this feature branch and in valid order.
- Establish an isolated test target. Do not create a paid Supabase branch without explicit cost approval.
- Establish a verified browser backup and rollback procedure.

## 5. Current decision

Do not implement a partial login overlay or a projects-only cloud switch yet. That would leave other modules writing to browser storage and could split the system into inconsistent sources of truth. The next safe work item is a complete module-by-module persistence inventory and a testable adapter contract.
