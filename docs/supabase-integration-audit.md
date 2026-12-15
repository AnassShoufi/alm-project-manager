# ALM ERP Supabase integration audit

Branch: `supabase-integration`  
Scope: read-only schema/code audit; no database, RLS, Storage, or `main` changes.

## Verified current state

- The browser Auth gate composes the Supabase runtime and exposes it as `window.almRuntime` after authentication.
- The runtime exposes `getRepository()` and `getStorage()`.
- The current application UI is not yet wired to those methods for its main records.
- The Projects array is still initialized from `localStorage.getItem("alm_projects")`; `persist()` still writes to localStorage.
- Drawings, Tenders, Management Tasks, Meetings, Instructions, company logo, and several other UI records still use localStorage.
- The repository has project-scoped CRUD helpers for its allow-listed tables, plus project master and limited tender/subcontractor/variation-stage methods.
- The database has RLS enabled on all 28 public tables at the time of this audit.

## Critical Projects identity mismatch

The current UI expects a numeric `project.id` in inline event handlers and uses that ID to look up the in-memory project. The Supabase `projects.id` is a UUID. The schema also has a unique nullable `legacy_id bigint`, which is the likely compatibility key for the legacy UI.

Do not replace the UI's `projects` array with raw Supabase rows until an adapter is implemented and tested. The adapter must preserve the legacy UI identifier while retaining the UUID separately for foreign keys and repository calls.

## Initial field mapping: Projects

| UI property | Supabase column | Notes |
|---|---|---|
| id | legacy_id (UI identity); id (database identity) | Must keep both; never treat a UUID as the legacy numeric ID |
| name | name | Required |
| code | code | Optional |
| client | client | Optional |
| manager | manager | Optional |
| location | location | Optional |
| contractValue | contract_value | Numeric conversion required |
| currency | currency | Optional |
| startDate | start_date | Date conversion |
| completionDate | completion_date | Date conversion |
| status | status | Constrained to Active, Delayed, On Hold, Completed |
| progress | progress | Numeric 0–100 |
| description | description | Optional |

## Integration sequence

1. Implement and unit-test a Projects adapter that preserves `legacy_id` and UUID identity.
2. Wire project list/load only; retain local data as a recoverable fallback and do not overwrite local records.
3. Test authenticated reads and project-scoped foreign keys against the existing schema.
4. Wire create/update/delete only after the ID adapter is proven; project deletion is Super Admin only.
5. Repeat for each module using its actual table schema, then integrate private Storage paths and metadata.
6. Validate RLS and role restrictions with the four real accounts before cutover.

## Explicitly not done

- No SQL, migration, RLS policy, bucket, or database data was changed.
- No localStorage data was deleted or migrated.
- No change was made to `main`.
- Authentication success does not imply ERP record synchronization is complete.
