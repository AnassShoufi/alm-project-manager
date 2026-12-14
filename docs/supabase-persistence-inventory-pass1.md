# ALM ERP — Persistence Inventory (Pass 1)

Branch: `supabase-integration`  
Inspected source: `index.html` at blob SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6` (69,434 lines; 1,577,191 bytes).  
Scope: read-only source inspection plus read-only live schema inspection. No application runtime changes, SQL writes, migrations, deployment, or production data changes.

## 1. Confirmed browser persistence inventory

| Module / data | Browser persistence | File storage | Current evidence / status |
|---|---|---|---|
| Projects | `localStorage.alm_projects` | None confirmed for project row itself | Whole projects array is persisted. Project save handler creates timestamp IDs; project nested properties still need exhaustive inventory. |
| Drawings | `localStorage.alm_drawings` | IndexedDB `ALM_Drawings_Files`, object store `files` | Dedicated get/persist functions and save/get/delete file helpers confirmed. Folder hierarchy and exact drawing object schema still require handler-level extraction. |
| Documents | Project/module metadata is persisted through project state; exact metadata key/shape still to verify | IndexedDB `ALM_Documents_Files`, object store `files`, keyPath `id` | save/get/delete file helpers confirmed. Need identify exact document metadata parent object and CRUD handlers. |
| Reports | Project/module metadata persisted through project state; exact metadata key/shape still to verify | IndexedDB `ALM_Reports_Files`, object store `files` (no explicit keyPath in creation) | save/get/delete file helpers confirmed. Key semantics differ from Documents/Drawings and must be preserved. |
| Variations and payment-stage PDFs | Nested project data; project `persist()` used after variation stage changes | IndexedDB `ALM_Variation_Files`, object store `files`, keyPath `id` | Stage delete and PDF save/get/delete helpers confirmed. Need exact variation and stage object serializers. |
| Tenders | `localStorage.alm_tenders` | IndexedDB `ALM_Tenders_Files`, object store `files` (no explicit keyPath in creation) | Tender array and file helpers confirmed. Creation mapping is documented separately; folder/document object schemas still need full inspection. |
| Management tasks | `localStorage.alm_management_tasks` | No dedicated IndexedDB DB identified | Loaded as a standalone array and persisted by `persistManagement()`. |
| Management meetings | `localStorage.alm_management_meetings` | No dedicated IndexedDB DB identified | Loaded as a standalone array and persisted by `persistManagement()`. |
| Management instructions | `localStorage.alm_management_instructions` | No dedicated IndexedDB DB identified | Loaded as a standalone array and persisted by `persistManagement()`. |
| Management notification user | `MANAGEMENT_NOTIFICATION_USER_KEY` (exact literal key not established in this pass) | None | UI preference/state, not necessarily a business record. Keep separate from instruction/meeting/task data. |
| Company logo / flagship image | Additional ALM-prefixed localStorage values; exact key inventory not completed | None confirmed | Data URL handling exists. Do not assume these are ordinary document records. |
| Backup / restore | Exports all `alm_*` localStorage keys | Explicitly includes five known ALM IndexedDB databases listed above | Backup export/restore code exists. Backup must be created and verified before migration; restore is not a migration mechanism. |

## 2. IndexedDB databases confirmed from source

| Database | Object store | Key configuration confirmed |
|---|---|---|
| `ALM_Documents_Files` | `files` | `keyPath: "id"` |
| `ALM_Drawings_Files` | `files` | Confirmed by DB helper; full store definition should be rechecked in the next pass |
| `ALM_Reports_Files` | `files` | No explicit keyPath in the inspected creation code |
| `ALM_Variation_Files` | `files` | `keyPath: "id"` |
| `ALM_Tenders_Files` | `files` | No explicit keyPath in the inspected creation code |

The app's full backup explicitly enumerates these five names and also exports every localStorage key beginning with `alm_`. The backup code should be used as a preservation/verification path before any migration.

## 3. Current persistence architecture and integration consequence

- Projects and tenders are stored as whole browser-side arrays rather than being written to Supabase.
- Drawings have a dedicated localStorage collection; several file-heavy modules retain blobs in separate IndexedDB databases.
- Variations have nested payment stages and associated PDF files. Deleting a stage may delete a referenced PDF after checking whether another project record still references it.
- Management data is stored independently from the project arrays.
- The five IndexedDB stores do not all share the same key strategy. A generic file adapter that assumes every store uses `keyPath: "id"` would be unsafe.
- No module should be switched to cloud writes in isolation while related modules continue to treat browser storage as authoritative. First establish a complete backup, serializers, legacy-ID maps, file metadata map, and reconciliation tests.

## 4. Live Supabase schema cross-check (read-only)

The live project `wzgwpzzdurccghdudedi` currently exposes 28 public tables; all 28 report RLS enabled. The verbose schema inspection confirms the following key relational structures:

- Projects use UUID `projects.id` and a separate `legacy_id`; project child tables reference the UUID.
- Documents, drawings, BOQ, reports, and tender folders use composite parent-scoped folder keys. Folder IDs must be resolved within their owning project/tender.
- Weekly reports store weather, work progress, manpower, equipment, materials, site issues, HSE, review/approval, and progress photos in JSONB columns.
- Variations and variation payment stages form a parent-child relationship; stages reference `variation_id`.
- Subcontractors, work items, and progress stages form a three-level parent-child hierarchy.
- Tender records, tender folders, and tender documents form a separate hierarchy; tender authorization is not equivalent to project Full Access.
- Management tasks, meetings, instructions, and instruction recipients have dedicated tables.

The schema includes tables for equipment, manpower records, payments, variations, variation payment stages, BOQ folders/files, report folders/files, project todos, subcontractors/work items/progress stages, project progress picture links, and the tender and management structures above. The next pass must compare each browser object and handler against every column, nullability/check constraint, and FK—not merely match table names.

## 5. Migration files verified on this branch

The following files were successfully fetched from `supabase-integration` in this inspection:
- `supabase/migrations/20261212000100_create_authorization_catalogue.sql`
- `supabase/migrations/20261212000700_replace_broad_rls_policies.sql`

This confirms at least the first and final authorization migration files are present on this branch. It does **not** by itself prove all intermediate migration files are present, ordered correctly, or safe to apply. No migration was executed.

## 6. Unresolved items before adapter implementation

1. Extract exact browser object schemas and CRUD handlers for Documents, Drawings, Reports, BOQ, Payments, Equipment, Manpower, Variations/stages, Subcontractors/work items/stages, and project todos.
2. Trace every `persist()` call and establish which nested project properties are written together.
3. Identify every ALM localStorage key and distinguish business data from UI preferences, caches, images, and backups.
4. Inspect IndexedDB file record shapes, blob fields, key types, and every metadata `fileId` reference.
5. Reconcile all folder IDs and legacy file IDs with the database's project/tender-scoped UUID relationships.
6. Validate the live schema's constraints and all migration files as a complete ordered set.
7. Establish a free, isolated test strategy that does not create a paid Supabase branch. Production remains read-only until explicit approval.

## 7. Safety statement

This inventory is an inspection artifact only. No `index.html` code was changed. No Supabase SQL was executed for DDL/DML, no production rows or Storage objects were modified, and no branch or deployment was changed.
