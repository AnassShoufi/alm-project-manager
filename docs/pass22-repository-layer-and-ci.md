# Pass 22 – Repository boundary and CI

## Completed
- Added `src/supabase-repository.mjs`, a guarded Supabase data-access layer.
- Added explicit project-scoped table allow-list and project UUID filters for reads, inserts, updates and deletes.
- Added separate project-master operations. Full Access cannot delete a project master; Super Admin can.
- Added tender listing and creation only. No tender update/delete methods are exposed; authorization is UUID-based through the Auth gateway.
- Payload checks prevent cross-project inserts and attempts to mutate `id` or `project_id` on updates.
- Added parent-validated repository methods for subcontractor work items, subcontractor progress stages, and variation payment stages. Each method verifies that the selected parent belongs to the requested project before reading or inserting child records.
- Added repository tests for project scoping, denied actions, tender restrictions and immutable ownership fields.
- Added GitHub Actions workflow to run the auth, repository and money-parser tests on the working branch.

## Important scope
This repository layer is a controlled building block, not yet wired into the legacy `index.html`. No production data reads/writes were initiated through this new layer. The existing RLS policies remain unchanged and still require staging validation before enabling browser-side writes.

## Deferred
- Nested child-table update/delete methods (read and create are implemented; update/delete remain deferred).
- Storage adapter and file path ownership checks.
- Replacing the hard-coded `currentUser` and all legacy UI role checks.
- Replacing localStorage/IndexedDB persistence with repository-backed stores.
- RLS migration review and isolated test database.
