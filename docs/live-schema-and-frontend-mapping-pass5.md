# ALM ERP — Live 28-Table Schema Manifest & Frontend Mapping Pass 5

**Branch:** `supabase-integration`  
**Frontend source SHA inspected:** `f8a85eddf95c7c2ac9dac6de4529e07c0a5942c6`  
**Supabase project:** `wzgwpzzdurccghdudedi`  
**Method:** GitHub source inspection + Supabase verbose schema listing (read-only).  
**Boundary:** No SQL, RLS, Storage, Auth, frontend, or deployment changes.

## 1. Live schema snapshot

The live public schema returned **28 tables**. All 28 are RLS-enabled. The following is a column-by-column snapshot from the live schema response, including data type, nullability, defaults, CHECK expressions, primary keys and foreign keys. A nullable marker is written as `NULL`; otherwise the column is `NOT NULL`.

### public.app_users
PK: `user_id`
- `user_id` — uuid, NOT NULL
- `display_name` — text, NOT NULL
- `role` — text, NOT NULL; CHECK role = ANY (ARRAY['super_admin'::text, 'full_access'::text])
- `is_active` — boolean, NOT NULL; default true
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - user_id → auth.users(id)

### public.projects
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — bigint, NULL
- `name` — text, NOT NULL
- `code` — text, NULL
- `client` — text, NULL
- `manager` — text, NULL
- `location` — text, NULL
- `contract_value` — numeric, NULL
- `currency` — text, NULL
- `start_date` — date, NULL
- `completion_date` — date, NULL
- `status` — text, NOT NULL; default 'Active'::text; CHECK status = ANY (ARRAY['Active'::text, 'Delayed'::text, 'On Hold'::text, 'Completed'::text])
- `progress` — numeric, NOT NULL; default 0; CHECK progress >= 0::numeric AND progress <= 100::numeric
- `description` — text, NULL
- `erp_go_live_date` — date, NULL
- `previous_weekly_reports_archive` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)
  - project_id → public.projects(id)

### public.document_folders
PK: `project_id, id`
- `id` — text, NOT NULL; default (gen_random_uuid())::text
- `project_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `parent_id` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id + folder_id → public.document_folders(project_id + id)
  - project_id + parent_id → public.document_folders(project_id + id)
  - project_id → public.projects(id)

### public.documents
PK: `id`
- `id` — text, NOT NULL; default (gen_random_uuid())::text
- `project_id` — uuid, NOT NULL
- `folder_id` — text, NULL
- `title` — text, NOT NULL
- `file_name` — text, NULL
- `file_type` — text, NULL
- `uploaded_by` — text, NULL
- `document_date` — date, NULL
- `legacy_file_id` — text, NULL
- `storage_path` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)
  - project_id + folder_id → public.document_folders(project_id + id)

### public.drawing_folders
PK: `project_id, id`
- `id` — text, NOT NULL
- `project_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `parent_id` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - project_id + parent_id → public.drawing_folders(project_id + id)
  - project_id + folder_id → public.drawing_folders(project_id + id)

### public.drawings
PK: `id`
- `id` — text, NOT NULL
- `project_id` — uuid, NOT NULL
- `folder_id` — text, NULL
- `drawing_no` — text, NOT NULL
- `title` — text, NOT NULL
- `discipline` — text, NOT NULL
- `revision` — text, NULL
- `drawing_date` — date, NULL
- `notes` — text, NULL
- `file_name` — text, NULL
- `file_type` — text, NULL
- `legacy_file_id` — text, NULL
- `legacy_file_data` — text, NULL
- `storage_path` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)
  - project_id + folder_id → public.drawing_folders(project_id + id)

### public.weekly_reports
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `week_number` — integer, NOT NULL; CHECK week_number > 0
- `report_date` — date, NOT NULL
- `start_date` — date, NOT NULL
- `end_date` — date, NOT NULL
- `project_manager` — text, NULL
- `project_start_date` — date, NULL
- `rain_stoppage_hours` — numeric, NOT NULL; default 0; CHECK rain_stoppage_hours >= 0::numeric
- `overall_weather` — text, NULL
- `weather` — jsonb, NOT NULL; default '{}'::jsonb
- `work_progress` — jsonb, NOT NULL; default '[]'::jsonb
- `manpower` — jsonb, NOT NULL; default '[]'::jsonb
- `equipment` — jsonb, NOT NULL; default '[]'::jsonb
- `materials` — jsonb, NOT NULL; default '[]'::jsonb
- `site_issues` — jsonb, NOT NULL; default '[]'::jsonb
- `hse` — jsonb, NOT NULL; default '{}'::jsonb
- `review_approval` — jsonb, NOT NULL; default '{}'::jsonb
- `progress_photos` — jsonb, NOT NULL; default '[]'::jsonb
- `status` — text, NOT NULL; default 'Draft'::text
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - created_by → auth.users(id)
  - project_id → public.projects(id)

### public.equipment
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_equipment_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `type` — text, NULL
- `brand_model` — text, NULL
- `ownership` — text, NULL
- `location` — text, NULL
- `status` — text, NULL; CHECK status IS NULL OR (status = ANY (ARRAY['Operational'::text, 'Under Maintenance'::text, 'Out of Service'::text, 'Available'::text]))
- `mobilization_date` — date, NULL
- `deployment_status` — text, NULL; CHECK deployment_status IS NULL OR (deployment_status = ANY (ARRAY['On Site'::text, 'In Transit'::text, 'Standby'::text, 'Demobilized'::text]))
- `demobilization_date` — date, NULL
- `notes` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.manpower_records
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `start_date` — date, NULL
- `end_date` — date, NULL
- `work_stage` — text, NULL
- `scope` — text, NULL
- `manpower_type` — text, NOT NULL; default 'Direct'::text
- `trade` — text, NULL
- `company` — text, NULL
- `manpower` — integer, NOT NULL; default 0; CHECK manpower >= 0
- `remarks` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.payments
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `payment_number` — text, NULL
- `payment_type` — text, NULL
- `contractor` — text, NULL
- `invoice_value` — numeric, NOT NULL; default 0
- `wht_amount` — numeric, NOT NULL; default 0
- `payment_received` — numeric, NOT NULL; default 0
- `payable_amount` — numeric, NULL; default GREATEST((0)::numeric, (invoice_value - wht_amount))
- `balance` — numeric, NULL; default (GREATEST((0)::numeric, (invoice_value - wht_amount)) - payment_received)
- `payment_status` — text, NULL; default 
CASE
    WHEN ((GREATEST((0)::numeric, (invoice_value - wht_amount)) - payment_received) < (0)::numeric) THEN 'Overpaid'::text
    WHEN ((GREATEST((0)::numeric, (invoice_value - wht_amount)) > (0)::numeric) AND ((GREATEST((0)::numeric, (invoice_value - wht_amount)) - payment_received) = (0)::numeric)) THEN 'Fully Paid'::text
    WHEN (payment_received > (0)::numeric) THEN 'Partially Paid'::text
    ELSE 'Unpaid'::text
END
- `payment_date` — date, NULL
- `file_name` — text, NULL
- `file_type` — text, NULL
- `legacy_invoice_file_data` — text, NULL
- `storage_path` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.variations
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `variation_number` — text, NOT NULL
- `variation_type` — text, NULL
- `description` — text, NULL
- `contractor` — text, NULL
- `submitted_value` — numeric, NOT NULL; default 0
- `wht_amount` — numeric, NOT NULL; default 0
- `payable_amount` — numeric, NULL; default GREATEST((0)::numeric, (submitted_value - wht_amount))
- `status` — text, NOT NULL; default 'Draft'::text; CHECK status = ANY (ARRAY['Draft'::text, 'Submitted'::text, 'Under Review'::text, 'Approved'::text, 'Rejected'::text])
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)
  - variation_id → public.variations(id)

### public.variation_payment_stages
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_stage_id` — text, NULL
- `variation_id` — uuid, NOT NULL
- `invoice_value` — numeric, NOT NULL; default 0
- `wht_amount` — numeric, NOT NULL; default 0
- `payable_amount` — numeric, NULL; default GREATEST((0)::numeric, (invoice_value - wht_amount))
- `payment_received` — numeric, NOT NULL; default 0
- `invoice_date` — date, NULL
- `received_date` — date, NULL
- `file_id` — text, NULL
- `file_name` — text, NULL
- `file_type` — text, NULL
- `storage_path` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - variation_id → public.variations(id)

### public.boq_folders
PK: `project_id, id`
- `id` — text, NOT NULL
- `project_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `parent_id` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - project_id + parent_id → public.boq_folders(project_id + id)
  - project_id + folder_id → public.boq_folders(project_id + id)

### public.boq_files
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `project_id` — uuid, NOT NULL
- `folder_id` — text, NULL
- `file_name` — text, NOT NULL
- `file_type` — text, NULL
- `uploaded_by` — text, NULL
- `uploaded_date` — date, NULL
- `legacy_file_data` — text, NULL
- `storage_path` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id + folder_id → public.boq_folders(project_id + id)
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.report_folders
PK: `project_id, id`
- `id` — text, NOT NULL
- `project_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `parent_id` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id + parent_id → public.report_folders(project_id + id)
  - project_id + folder_id → public.report_folders(project_id + id)
  - project_id → public.projects(id)

### public.report_files
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `folder_id` — text, NULL
- `title` — text, NOT NULL
- `file_name` — text, NOT NULL
- `file_type` — text, NULL
- `uploaded_by` — text, NULL
- `uploaded_date` — date, NULL
- `legacy_file_id` — text, NULL
- `storage_path` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - project_id + folder_id → public.report_folders(project_id + id)

### public.project_todos
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `title` — text, NOT NULL
- `description` — text, NULL
- `assigned_to` — text, NULL
- `due_date` — date, NULL
- `status` — text, NOT NULL; default 'Pending'::text
- `notes` — text, NULL
- `completed_at` — timestamp with time zone, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.management_tasks
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `title` — text, NOT NULL
- `description` — text, NULL
- `assigned_to` — text, NOT NULL
- `priority` — text, NULL
- `status` — text, NULL
- `start_date` — date, NULL
- `due_date` — date, NULL
- `remarks` — text, NULL
- `created_date` — date, NULL
- `completed_date` — date, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - created_by → auth.users(id)

### public.management_meetings
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `title` — text, NOT NULL
- `meeting_date` — date, NOT NULL
- `meeting_time` — time without time zone, NOT NULL
- `organizer` — text, NOT NULL
- `attendees` — jsonb, NOT NULL; default '[]'::jsonb; CHECK jsonb_typeof(attendees) = 'array'::text
- `location` — text, NULL
- `agenda` — text, NULL
- `status` — text, NULL
- `remarks` — text, NULL
- `created_date` — date, NULL
- `notification_24_sent_at` — timestamp with time zone, NULL
- `notification_2_sent_at` — timestamp with time zone, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - created_by → auth.users(id)

### public.management_instructions
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `sender` — text, NOT NULL
- `recipient_names` — text, NOT NULL
- `instruction_type` — text, NULL
- `title` — text, NOT NULL
- `description` — text, NOT NULL
- `priority` — text, NULL
- `due_date` — date, NULL
- `status` — text, NULL; default 'Pending'::text
- `acknowledgement` — text, NULL; default 'Pending'::text
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `created_by` — uuid, NULL; default auth.uid()
FK:
  - created_by → auth.users(id)
  - instruction_id → public.management_instructions(id)

### public.management_instruction_recipients
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `instruction_id` — uuid, NOT NULL
- `recipient_name` — text, NOT NULL
- `recipient_type` — text, NULL
- `acknowledgement` — text, NULL; default 'Pending'::text
- `status` — text, NULL; default 'Pending'::text
- `completed_by` — text, NULL
- `completed_at` — timestamp with time zone, NULL
- `completion_type` — text, NULL
- `completion_reason` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - instruction_id → public.management_instructions(id)

### public.subcontractors
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `project_id` — uuid, NOT NULL
- `trade` — text, NULL
- `name` — text, NOT NULL
- `contract_no` — text, NULL
- `contact_person` — text, NULL
- `phone` — text, NULL
- `contract_amount` — numeric, NOT NULL; default 0
- `start_date` — date, NULL
- `completion_date` — date, NULL
- `status` — text, NULL; default 'Active'::text
- `notes` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - subcontractor_id → public.subcontractors(id)
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.subcontractor_work_items
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `subcontractor_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `expected_qty` — numeric, NOT NULL; default 0
- `unit` — text, NULL
- `rate` — numeric, NOT NULL; default 0
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - work_item_id → public.subcontractor_work_items(id)
  - subcontractor_id → public.subcontractors(id)

### public.subcontractor_progress_stages
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `work_item_id` — uuid, NOT NULL
- `stage_no` — integer, NOT NULL
- `stage_date` — date, NULL
- `executed_qty` — numeric, NOT NULL; default 0
- `paid` — numeric, NOT NULL; default 0
- `invoice_no` — text, NULL
- `invoice_file_name` — text, NULL
- `invoice_file_type` — text, NULL
- `invoice_storage_path` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - work_item_id → public.subcontractor_work_items(id)

### public.project_progress_picture_links
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `project_id` — uuid, NOT NULL
- `drive_url` — text, NOT NULL; CHECK drive_url ~* '^https?://(drive\.google\.com|docs\.google\.com)/'::text
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - project_id → public.projects(id)
  - created_by → auth.users(id)

### public.tenders
PK: `id`
- `id` — uuid, NOT NULL; default gen_random_uuid()
- `legacy_id` — text, NULL
- `name` — text, NOT NULL
- `reference` — text, NULL
- `client` — text, NULL
- `submission_deadline` — date, NULL
- `status` — text, NOT NULL; default 'New'::text; CHECK status = ANY (ARRAY['New'::text, 'Under Preparation'::text, 'Submitted'::text, 'Under Review'::text, 'Won'::text, 'Lost'::text])
- `created_date` — date, NULL
- `technical_submission_link` — text, NULL
- `client_drive_link` — text, NULL
- `created_by` — uuid, NULL; default auth.uid()
- `created_at` — timestamp with time zone, NOT NULL; default now()
- `updated_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - tender_id → public.tenders(id)
  - created_by → auth.users(id)
  - tender_id → public.tenders(id)

### public.tender_folders
PK: `tender_id, id`
- `id` — text, NOT NULL
- `tender_id` — uuid, NOT NULL
- `name` — text, NOT NULL
- `parent_id` — text, NULL
- `folder_type` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - tender_id → public.tenders(id)
  - tender_id + parent_id → public.tender_folders(tender_id + id)
  - tender_id + folder_id → public.tender_folders(tender_id + id)

### public.tender_documents
PK: `id`
- `id` — text, NOT NULL
- `tender_id` — uuid, NOT NULL
- `folder_id` — text, NOT NULL
- `name` — text, NOT NULL
- `revision` — integer, NOT NULL; default 0; CHECK revision >= 0
- `document_date` — date, NULL
- `uploaded_by` — text, NULL
- `status` — text, NOT NULL; default 'Submitted'::text; CHECK status = ANY (ARRAY['Submitted'::text, 'Under Review'::text])
- `file_name` — text, NOT NULL
- `file_type` — text, NULL
- `file_size` — bigint, NULL
- `legacy_file_id` — text, NULL
- `storage_path` — text, NULL
- `created_at` — timestamp with time zone, NOT NULL; default now()
FK:
  - tender_id → public.tenders(id)
  - tender_id + folder_id → public.tender_folders(tender_id + id)

## 2. Additional frontend payload and persistence findings

### 2.1 IndexedDB file stores — confirmed by source

| Database | Store/key structure | Stored value |
|---|---|---|
| `ALM_Documents_Files` | `files`, keyPath `id` | object with `id:fileId`, file name/type and Blob payload |
| `ALM_Drawings_Files` | `files`, keyPath `id` | object with `id:fileId`, file name/type and Blob payload |
| `ALM_Reports_Files` | `files`, out-of-line key | raw File/Blob value stored using `fileId` |
| `ALM_Variation_Files` | `files`, keyPath `id` | object with `id:fileId` and PDF Blob payload |
| `ALM_Tenders_Files` | `files`, out-of-line key | raw File/Blob value stored using `fileId` |

The browser backup code has an allowlist of these five database names. Keep this allowlist synchronized if any future file DB is added.

### 2.2 Subcontractors

The UI hierarchy is `project.subcontractors[] → workItems[] → stages[]`.
- Subcontractor records use fields including `id`, `trade`, `name`, `contractNo`, `contactPerson`, `phone`, `contractAmount`, `startDate`, `completionDate`, `status`, `notes`.
- Work items include `id`, `name`, `expectedQty`, `unit`, `rate`.
- Progress stages include `id`, `stageNo`, `date`, `executedQty`, `paid`, `invoiceNo`, `invoiceFileData`, `invoiceFileName`, `invoiceFileType`.
- The stage invoice currently uses a FileReader data URL on the project object. It must be converted to a private Storage object; do not send its base64/data URL as a normal relational field.
- Mapping: subcontractors → work_items → progress_stages parent-first; keep legacy IDs in the corresponding `legacy_id` columns.

### 2.3 Equipment

`project.equipment[]` is saved as part of project persistence. Confirmed UI fields include `id`, `name`, `type`, `brandModel`, `ownership`, `location`, `status`, `mobilizationDate`, `deploymentStatus`, `demobilizationDate`, `notes`. Map to `legacy_equipment_id`, `brand_model`, `mobilization_date`, `deployment_status`, and `demobilization_date` as applicable. Preserve the distinction between equipment condition `status` and deployment `deployment_status`.

The live DB CHECK constraints require:
- status: Operational / Under Maintenance / Out of Service / Available
- deployment_status: On Site / In Transit / Standby / Demobilized

### 2.4 Payments and Variations

- `project.payments[]` is nested in project data. Current create payload includes a local payment ID/number, payment metadata, invoice value, WHT, payment received and attachment data. The relational `payments` table has generated UUID, `legacy_id`, numeric invoice/WHT/received values, calculated payable/balance/status defaults, payment date and invoice file metadata/path.
- Preserve the established business formula: `payable_amount = max(0, invoice_value - wht_amount)`; `balance = payable_amount - payment_received`. The database default for payment status distinguishes Overpaid, Fully Paid, Partially Paid and Unpaid. Do not override these values with display-formatted currency strings.
- `project.variations[]` contains nested `paymentStages[]`. The variation parent maps to `variations`; stages map to `variation_payment_stages`. Preserve legacy variation/stage IDs, numeric values, invoice/received dates and file metadata. PDF files currently use `ALM_Variation_Files` and must ultimately map to private Storage paths.
- The complete payment and variation edit/update payloads still require a dedicated field-by-field final pass before adapter coding.

### 2.5 BOQ and Reports

- BOQ folders are nested in `project.boqFolders[]`; live `boq_folders` has composite key `(project_id,id)`. The BOQ file table is file-oriented; no line-item table was identified in the 28-table schema.
- Reports use `project.reports[]` and `project.reportsFolders[]`; report attachments are stored in `ALM_Reports_Files` with out-of-line keys. Report metadata belongs in `report_files`, folder structure in `report_folders`.
- The full report/BOQ create/update/delete payload and every metadata property still need exact mapping before implementation.

### 2.6 Project To-Do and management

- Project To-Do is `project.todoList[]`; IDs are `TODO-<timestamp>`. Properties include `title`, `description`, `assignedTo`, `dueDate`, `status`, `notes`, `createdAt`, `completedAt`. Maps to `project_todos`; convert `completedAt` to timestamp and retain old ID in `legacy_id`.
- Management uses localStorage keys `alm_management_tasks`, `alm_management_meetings`, `alm_management_instructions`. Notification identity preference is `alm_management_notification_user` and is browser UI state, not a business record.
- Management tasks map to `management_tasks`; meetings map to `management_meetings` with attendees preserved as a JSONB array; instructions map to `management_instructions` plus child rows in `management_instruction_recipients`.
- Management recipient and assignment display names are not authenticated UUIDs. Do not use display-name matching as an authorization identity.

## 3. Data-model mismatches / blockers confirmed

1. **Project status and field values must be validated before insert.** DB project status is limited to Active, Delayed, On Hold, Completed.
2. **Payment fields are database-derived.** Do not independently send formatted values or conflict with DB calculations.
3. **Equipment has two independent status dimensions** with separate CHECK constraints.
4. **Subcontractor stage invoice is currently embedded as data URL**; needs Storage migration, not a text-column copy.
5. **Variation/payment/BOQ/report file bytes must be moved to Storage**; relational metadata must retain legacy file IDs for migration tracing.
6. **Management identity remains text-based** in the current UI/schema in several places; identity-specific RLS cannot safely be based on names.
7. **Project and tender folder IDs are parent-scoped composite keys**; child writes must always include the owning project/tender UUID.
8. **No browser Supabase client/auth integration is present** in the inspected frontend snapshot. This schema inventory does not constitute a connected application.

## 4. Migration inventory on this branch

The current `supabase-integration` branch contains seven SQL drafts:
1. `20261212000100_create_authorization_catalogue.sql`
2. `20261212000200_create_project_access_and_user_grants.sql`
3. `20261212000300_add_management_identity_columns.sql`
4. `20261212000400_create_audit_log.sql`
5. `20261212000500_create_authorization_helpers.sql`
6. `20261212000600_seed_confirmed_full_access_permissions.sql`
7. `20261212000700_replace_broad_rls_policies.sql`

These are repository files only. They have **not** been applied to the live Supabase project. Their existence does not prove they are safe to run; they still require sequential review against current live schema and approved access rules.

## 5. Next prerequisites

- Finish exact form/save/update/delete field mapping for Payments, Variations, BOQ, Reports, Documents and Drawings.
- Inspect every `persist()` caller and every nested project property to ensure no child collection is missed.
- Compare each migration SQL draft against live constraints and current policies; no application until reviewed and explicitly approved.
- Confirm a zero-cost isolated test approach. No paid Supabase branch or new project has been created.
- Keep the current Phase 5 backup/restore untouched; require immutable exports from every source browser profile before any migration.
- Only after these steps should an adapter implementation be proposed.

## 6. Non-actions

No `index.html` edits, SQL DDL/DML, policy changes, Storage uploads/deletes, Auth changes, Supabase branch creation, deployment, merge or change to `main` occurred.
