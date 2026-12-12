# ALM ERP — Live RLS and Storage Policy Inventory

**Date:** 12 December 2026  
**Branch:** `alm-erp-production`  
**Target Supabase project:** `wzgwpzzdurccghdudedi` (`ALM ERP`, eu-central-1)  
**Status:** Read-only inventory; no live changes performed.

## 1. Verified live baseline

- Supabase project status: `ACTIVE_HEALTHY`; PostgreSQL 17.12.
- Public schema: 28 tables; RLS is enabled on all 28.
- Migration history returned by Supabase: empty.
- Development branches returned by Supabase: none.
- `app_users`: 4 profiles; 1 `super_admin`, 3 `full_access`; all 4 active.
- The live `app_users.role` CHECK constraint currently permits only `super_admin` and `full_access`.
- Private Storage bucket: `alm-files`; 9 objects currently present.

## 2. Broad permissive policies confirmed

The following 27 public tables each have a permissive `FOR ALL` policy for `authenticated`, with both `USING` and `WITH CHECK` equal to `is_alm_active_user()`:

| Table | Existing policy |
|---|---|
| `boq_files` | Active ALM users manage BOQ files |
| `boq_folders` | Active ALM users manage BOQ folders |
| `document_folders` | Active ALM users manage document folders |
| `documents` | Active ALM users manage documents |
| `drawing_folders` | Active ALM users manage drawing folders |
| `drawings` | Active ALM users manage drawings |
| `equipment` | Active ALM users manage equipment |
| `management_instruction_recipients` | Active ALM users manage instruction recipients |
| `management_instructions` | Active ALM users manage management instructions |
| `management_meetings` | Active ALM users manage management meetings |
| `management_tasks` | Active ALM users manage management tasks |
| `manpower_records` | Active ALM users manage manpower |
| `payments` | Active ALM users manage payments |
| `project_progress_picture_links` | Active ALM users manage progress picture links |
| `project_todos` | Active ALM users manage project todos |
| `projects` | Active ALM users full project access |
| `report_files` | Active ALM users manage report files |
| `report_folders` | Active ALM users manage report folders |
| `subcontractor_progress_stages` | Active ALM users manage subcontractor stages |
| `subcontractor_work_items` | Active ALM users manage subcontractor work items |
| `subcontractors` | Active ALM users manage subcontractors |
| `tender_documents` | Active ALM users manage tender documents |
| `tender_folders` | Active ALM users manage tender folders |
| `tenders` | Active ALM users manage tenders |
| `variation_payment_stages` | Active ALM users manage variation payment stages |
| `variations` | Active ALM users manage variations |
| `weekly_reports` | Active ALM users manage weekly reports |

### Why this is a real access-control defect

These policies authorize every operation on every row for any active employee. They do not check project assignment, module permissions, parent ownership, or the tender allow-list.

PostgreSQL permissive policies combine with OR semantics. Adding a narrower permissive policy beside one of these policies does not restrict access. The broad policies must be deliberately replaced as part of a reviewed policy migration.

## 3. Existing `app_users` policies

The current table has separate policies:
- SELECT: user can read their own profile; Super Admin can read all.
- INSERT: Super Admin only.
- UPDATE: Super Admin only.
- DELETE: Super Admin only.

The existing helper functions `is_alm_active_user()` and `is_alm_super_admin()` are SQL, STABLE, SECURITY DEFINER functions owned by `postgres`, with an empty `search_path` and schema-qualified `public.app_users` / `auth.uid()` references. This is a sound baseline pattern, but policy and function EXECUTE grants still require a complete privilege review.

## 4. Storage baseline

- Bucket `alm-files` is private.
- It has one permissive `FOR ALL` policy for `authenticated`: `ALM active users manage alm-files`.
- The policy checks only that the object is in `alm-files` and the caller has an active `app_users` profile.
- It does not verify the owning project, module permission, parent record, tender allow-list, or exact metadata `storage_path`.
- Nine objects currently exist. Existing paths include legacy project/folder naming (for example `MANHATTAN/Reports/...`) and a root-level ZIP package. Do not replace this policy with a UUID-first path assumption until every existing object and frontend upload path has been reconciled.

## 5. Required implementation sequence

1. Finalize the live role semantics and approved employee-to-role mapping. Do not silently equate `full_access` with `general_manager`.
2. Confirm the exact module/action grants and the approved meaning of any all-project role.
3. Verify production Auth UUIDs for the tender allow-list (Anass Shoufi, Wael, Karim); current profile rows were previously identified as test identities and must not be promoted by display name alone.
4. Complete policy predicates for all direct project tables and indirect parent chains, including folder/file consistency.
5. Resolve the currently unapproved policy namespaces for `project_todos`, `project_progress_picture_links`, and report files.
6. Complete management record visibility rules using canonical employee UUID relationships.
7. Inventory all Storage object paths and frontend upload/download handlers; then design record-linked Storage policies.
8. Build positive and negative API/RLS/Storage tests in an isolated disposable environment.
9. In one reviewed migration, replace the broad policies with operation-specific policies and verify the result. Do not simply add restrictive-looking permissive policies.
10. Apply to production only after explicit approval of the exact migration and a tested rollback plan.

## 6. Non-actions and safety boundary

This inventory used read-only database queries and GitHub reads. It did not:
- apply or execute any migration;
- alter table schemas, RLS policies, grants, functions, or Storage policies;
- create or modify Auth users or permission grants;
- create a Supabase development branch;
- change the frontend, `main`, or the live GitHub Pages deployment.

The next SQL policy migration is intentionally blocked until the role/permission and identity questions above are resolved. A partially implemented RLS migration could lock legitimate users out or leave a broad policy active and create false confidence.
