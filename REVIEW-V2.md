# ALM Project Manager • Portfolio V2 review

Baseline 56ef88b3964c41cd78f53f6fde3b96c2d6e60c76. This branch contains the ERP with a replacement dashboard. The private demonstration uses the same dashboard component with a sample data adapter and two simulated roles. The branch ERP still uses its existing backend configuration. Use a separate staging environment for integration testing.

## Fixed in this branch

- The dashboard showed constant values for open tasks (18) and pending documents (7). Replaced both with project metrics derived from the supplied list. Average progress is an unweighted arithmetic mean. Missing or invalid progress counts as zero. No projects gives a dash.
- The dashboard passes original ID types to openProject. This avoids the old PM table converting numeric identifiers to strings before strict comparison.
- The global search field had two IDs and the role handler selected the second one. Aligned the ID and the placeholder with actual search fields.
- Hid creation in PM search and deletion in PM search and portfolio tables. Added a PM guard to deleteProject. These UI checks complement database authorization.
- Extracted portfolio presentation into src/portfolio.js and src/portfolio.css. The ERP retains company imagery and existing role-dependent quick actions. Both views use a plain banner unless the configured flagship loads. The sample site has no connection to the image bucket.

## Before production adoption

1. Verify account switching and connection loss with authenticated staging sessions. The dashboard now waits for cloud authorization. PM visibility is the intersection of cloud projects and active, unexpired assignments keyed by user and project IDs. Ambiguous assignments block access. Old unscoped project cache entries are left untouched and are no longer merged. Review local-only data separately before any migration. Existing sessions need a fresh sign-in to reflect assignment changes in the UI. Keep database policies as the security boundary.
2. Validate large portfolios. listProject and listProjects in src/supabase-repository.mjs do not iterate through result pages. Add ordered pagination with a unique tie breaker and a test beyond the configured server row limit.
3. Review startup cost in src/supabase-documents-drawings-bridge.mjs. Hydration can download attachments before they are opened. Measure bytes and startup time, then consider on-demand downloads with explicit offline availability.
4. The original index contains repeated openProject and ensureReportsFolders declarations. Consolidate with regression tests for project navigation and nested reports. Separate one module at a time.
5. Validate backup and recovery independently. A code branch does not back up database rows or storage objects. Verify a restore in staging before relying on browser exports.

## Verification

All 79 local Node tests passed, including the original 71, three metric tests and five project access and presentation tests. Run node --test src/*.test.mjs to include them. The workflow explicitly enumerates files. The sample uses one assigned project. Its role selector simulates different views for the owner only and is absent in the ERP. No live writes, authenticated end-to-end retest, full historical branch audit or mobile device test were performed.
