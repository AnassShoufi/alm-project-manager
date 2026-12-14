# ALM ERP — Persistence Inventory (Pass 4: Tenders, To-Do, Management, Schema Checks)

Branch: `supabase-integration`  
Inspected source: `index.html` at SHA `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`.  
Live schema: Supabase project `wzgwpzzdurccghdudedi`, read-only verbose table inspection.  
No frontend, database, Storage, or deployment changes were made.

## 1. Tenders — exact browser-side structure

- Parent collection: `tenders`, persisted to `localStorage.alm_tenders` by `persistTenders()`.
- Tender object fields created by the current handler:
  - `id` = `tender-<timestamp>`
  - `name`, `reference`, `client`, `submissionDeadline`, `status`, `createdDate`
  - `folders[]`, `documents[]`
  - `technicalSubmissionLink`, `clientDriveLink`
- Allowed status values in the UI: `New`, `Under Preparation`, `Submitted`, `Under Review`, `Won`, `Lost`.
- Default folder tree:
  - `From Client`: `type:"client"`, parent null
  - `ALM Submittal`: `type:"alm"`, parent null
  - `Commercial`: `type:"commercial"`, parent is ALM Submittal
- Tender file database: `ALM_Tenders_Files`, object store `files`, no keyPath. It writes raw File objects using `store.put(file, fileId)`, and reads/deletes using the same out-of-line key.
- Tender document metadata:
  - `id` = `doc-<timestamp>-<random>`
  - `folderId`, `name`, `revision`, `date`, `uploadedBy`, `status:"Submitted"`
  - `fileName`, `fileType`, `fileSize`, `fileId`
- File upload saves the blob first, then appends metadata and persists `alm_tenders`. Deletion checks references in other tender document arrays before deleting the IndexedDB blob.
- Database mapping is structurally compatible with `tenders`, `tender_folders`, and `tender_documents`, but requires:
  - map tender ID to UUID and retain `legacy_id`;
  - keep folder IDs scoped by `tender_id` (composite PK `(tender_id,id)`);
  - map `submissionDeadline → submission_deadline`, `createdDate → created_date`, links to snake_case fields;
  - map document `date → document_date`, `fileName → file_name`, `fileType → file_type`, `fileSize → file_size`, `fileId → legacy_file_id` initially, then populate `storage_path` after a verified upload.
- Important: the database `tender_documents.status` CHECK allows only `Submitted` and `Under Review`; this must not be confused with the six tender-level statuses.

## 2. Project To-Do — exact browser-side structure

- Collection: `project.todoList[]`, nested inside each project object; initialized by `ensureTodoList(project)`.
- New To-Do fields:
  - `id` = `TODO-<timestamp>`
  - `title`, `description`, `assignedTo`, `dueDate`, `status`, `notes`
  - `createdAt`, `completedAt`
- CRUD behavior:
  - create appends to `project.todoList` then calls global `persist()`;
  - update mutates title/description/assignee/dueDate/status/notes and sets or clears `completedAt`;
  - complete sets status to `Completed` and timestamps completion;
  - delete removes by array index and persists.
- Supabase target: `project_todos`, project-scoped via `project_id`. The UI object must be mapped by legacy ID; status/date semantics need validation against the actual DB CHECK constraints before any write.

## 3. Management — exact persistence and current object semantics

Three independent arrays are stored in localStorage:
- `alm_management_tasks`
- `alm_management_meetings`
- `alm_management_instructions`

Notification selector is a separate UI preference:
- `alm_management_notification_user`
- It stores the selected browser notification identity and should not become a business meeting/employee record.

### Management tasks
Confirmed fields on create:
- `id` = `mtask-<timestamp>-<random>`
- `title`, `description`, `assignedTo`, `priority`, `status`
- `startDate`, `dueDate`, `remarks`, `createdDate`, `completedDate`
- Create/update/complete/delete mutate the array and call `persistManagement()`.

### Management meetings
Confirmed fields:
- `id` = `meeting-<timestamp>-<random>`
- `title`, `date`, `time`, `organizer`, `attendees[]`
- `location`, `agenda`, `status`, `remarks`, `createdDate`
- `notification24SentAt`, `notification2SentAt`
- Edit resets notification markers if date/time changes or a meeting is rescheduled. Attendees are stored as an array of display-name strings.
- Live DB `management_meetings` has `meeting_date`, `meeting_time`, `organizer`, JSONB `attendees` (CHECK requires array), `location`, `agenda`, `status`, `remarks`, `created_date`, notification timestamp fields, and creator/timestamps. This is a direct conceptual mapping, but attendee names are not authenticated user UUIDs; preserve the source values unless an explicit identity mapping is verified.

### Management instructions
Current browser record is one parent object with nested recipients:
- parent fields: `id`, `from`, `to`, `recipients[]`, `type`, `title`, `description`, `priority`, `dueDate`, `status`, `acknowledgement`, `createdAt`.
- each recipient object contains `name`, `type`, `acknowledgement`, `status`, and optional completion details `completedBy`, `completedAt`, `completionType`, `completionReason`.
- The DB normalizes this into `management_instructions` plus `management_instruction_recipients`. A single browser instruction therefore requires a parent insert followed by one recipient insert per nested recipient, with an explicit legacy-ID map for the instruction.
- Recipient acknowledgement/completion history is protected by UI behavior; deletion is blocked after acknowledgement/completion. The DB migration must preserve that audit meaning.
- Management tables remain restricted under the previously approved authorization decision until a separate visibility model is approved.

## 4. Live schema constraints observed in this pass

The verbose schema response reports 28 public tables, all with RLS enabled. Important constraints relevant to the newly inspected modules:

| Table | Key structure / constraint |
|---|---|
| `tenders` | UUID PK; unique nullable text `legacy_id`; tender status CHECK lists the six UI values |
| `tender_folders` | Composite PK `(tender_id,id)`; self-parent FK also scoped by tender |
| `tender_documents` | Composite folder FK `(tender_id,folder_id)`; revision >= 0; status limited to Submitted / Under Review |
| `project_todos` | Project FK; full column/check comparison still required before adapter write |
| `management_meetings` | JSONB attendees default [] and CHECK `jsonb_typeof(attendees)='array'` |
| `management_instructions` | Parent instruction table; recipient rows reference instruction UUID |
| `management_instruction_recipients` | Separate child rows with acknowledgement/completion fields |

The full verbose schema includes column types, defaults, primary keys, and foreign-key constraints. This pass did not yet produce a complete 28-table, column-by-column browser mapping. That remains an explicit prerequisite, not an assumed completed task.

## 5. Integration blockers that remain

1. Complete exact CRUD/file-reference mapping for remaining modules and every IndexedDB database, including report metadata and any file IDs used outside the main arrays.
2. Produce a column-level comparison for all 28 tables: source property, target column, data type, nullability/default, CHECK, unique constraint, FK, and conversion rule.
3. Resolve attendee/recipient identity semantics without converting display names to UUIDs by guesswork.
4. Reconcile duplicate drawing persistence and all localStorage keys.
5. Verify a complete browser backup (all `alm_*` keys plus all five IndexedDB stores) before any migration.
6. Establish a zero-cost isolated test method. No paid Supabase branch or project should be created without explicit cost review and approval.

## 6. Safety statement

This is an inspection-only document. No `index.html` code was changed, no SQL migration was run, no live row or policy was modified, and no Storage object was uploaded or deleted.
