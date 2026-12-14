# Pass 23 – Private Storage boundary and runtime composition

## Implemented
- Added `src/supabase-storage.mjs` for the existing private `alm-files` bucket.
- File paths are generated internally under `projects/<project UUID>/<module>/<record UUID>/<filename>` or `tenders/<tender UUID>/<folder ID>/<filename>`. Path traversal and unsafe separators are rejected.
- Project file upload/download/delete uses the same module permissions as metadata. Tender files support upload and download only; deletion is deliberately not exposed.
- Added deterministic path builders so metadata can be inserted with its `storage_path` before uploading the binary.
- Added `src/supabase-runtime.mjs` to compose Auth, Repository and Storage around one Supabase client. Repository and Storage are unavailable until an active Auth session has been restored or established.
- Added storage and runtime tests and included them in GitHub Actions workflow.

## Important RLS sequencing finding
The draft Storage INSERT policy checks for an authorized metadata row whose `storage_path` already equals the object path. Therefore, a new upload must follow this sequence:
1. Generate the deterministic path.
2. Insert the authorized metadata row with that exact `storage_path`.
3. Upload the file to the private bucket.
4. If upload fails, handle the metadata row as a failed/pending upload and reconcile it; do not silently report success.
This is not an atomic transaction across PostgreSQL and Storage. The UI must show a pending/failed upload state and offer retry/reconciliation.

## Not enabled
- No `index.html` integration. The current page uses classic inline scripts, so ES module bootstrapping must be introduced deliberately and tested without replacing the large file.
- No public URLs; no service-role key.
- No Storage policies, RLS policies, migrations, or production data were changed.
- GitHub Actions workflow file is present, but the GitHub connector currently reports no workflow run/status for the latest commit. Therefore test execution on GitHub CI is **not yet confirmed**.

## Next
1. Implement a metadata-first upload coordinator with compensating failure handling.
2. Add UI login/session gate as a small additive module, not a rewrite of `index.html`.
3. Complete RLS draft review and staging validation before any production activation.
