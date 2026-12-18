# ALM Project Manager • Portfolio V2 review

Baseline 56ef88b3964c41cd78f53f6fde3b96c2d6e60c76. This branch contains the ERP with a replacement dashboard. The private demonstration uses the same dashboard component with a sample data adapter and two simulated roles. The branch ERP still uses its existing backend configuration. Use a separate staging environment for integration testing.

## Fixed in this branch

- The dashboard showed constant values for open tasks (18) and pending documents (7). Replaced both with project metrics derived from the supplied list. Average progress is an unweighted arithmetic mean. Missing or invalid progress counts as zero. No projects gives a dash.
- The dashboard passes original ID types to openProject. This avoids the old PM table converting numeric identifiers to strings before strict comparison.
- The global search field had two IDs and the role handler selected the second one. Aligned the ID and the placeholder with actual search fields.
- Hid creation in PM search and deletion in PM search and portfolio tables. Added a PM guard to deleteProject. These UI checks complement database authorization.
- Extracted portfolio presentation into src/portfolio.js and src/portfolio.css. The ERP retains company imagery and existing role-dependent quick actions. The sample site uses an architectural illustration instead.

## Before production adoption

1. Prioritize account switching and connection loss. In index.html, exposeSession reveals the app before loadSupabaseProjectsReadOnly finishes. The load failure path retains browser-local records. A shared browser may display stale records. Require successful authorized hydration before displaying project data, scope caches by account and clear visible state during sign-out. Test two users in the same browser with an interrupted load. This is a code review finding, not a confirmed disclosure.
2. Validate large portfolios. listProject and listProjects in src/supabase-repository.mjs do not iterate through result pages. Add ordered pagination with a unique tie breaker and a test beyond the configured server row limit.
3. Review startup cost in src/supabase-documents-drawings-bridge.mjs. Hydration can download attachments before they are opened. Measure bytes and startup time, then consider on-demand downloads with explicit offline availability.
4. The original index contains repeated openProject and ensureReportsFolders declarations. Consolidate with regression tests for project navigation and nested reports. Separate one module at a time.
5. Validate backup and recovery independently. A code branch does not back up database rows or storage objects. Verify a restore in staging before relying on browser exports.

## Verification

The 71 existing Node tests passed on the baseline and the revised version. Three new portfolio tests passed locally. Run node --test src/*.test.mjs to include them. The existing workflow explicitly enumerates test files. Browser checks covered the sample status filter, project details and switching between eight executive projects and three assigned projects. No live writes, authenticated end-to-end retest, full historical branch audit or mobile device test were performed.
