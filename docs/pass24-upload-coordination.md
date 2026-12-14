# Pass 24 — upload coordination and integration gate

## Added
- `src/supabase-upload-coordinator.mjs`: metadata-first upload orchestration. The caller creates the module-specific metadata row with the deterministic `storage_path` before uploading the object.
- `src/supabase-upload-coordinator.test.mjs`: verifies ordering, refusal to upload without a persisted metadata identity, and failure reconciliation context.

## Safety behavior
- PostgreSQL metadata and Storage upload are separate operations, not an atomic transaction.
- On Storage failure, the coordinator preserves the metadata identity/path and invokes an optional reconciliation callback. It never silently deletes metadata or retries an upload.
- The caller remains responsible for module-specific metadata schemas and deciding whether/how to reconcile failed uploads.

## Still blocked
- No HTML integration or live login gate yet.
- Auth users must exist and match the four active `app_users.user_id` values.
- Draft migration 007 currently declares Storage as Super Admin-only, conflicting with the approved Full Access upload requirement. This must be corrected and reviewed before RLS replacement.
- No migrations, production writes, data changes, or deployments were performed.
