# ALM ERP – dynamic project manager assignment

This branch stages the project-scoped authorization foundation requested for ALM ERP.

- The assignment source is `public.user_project_access`; no hardcoded project assignment is used.
- Only the Super Admin manages assignments.
- Project Managers are scoped to active, unexpired assignments.
- Existing Storage object paths are preserved; UUID and legacy project-name paths are both recognized.
- Tender access remains an explicit allow-list for Anass, Wael and Karim.
- Company-wide management tables remain outside Project Manager scope because they have no project_id.
- No live migration, user invitation, deployment or production policy change is performed by this branch.

See `supabase/migrations/20261216000100_project_manager_dynamic_access.sql` and `docs/project-manager-access-validation.md`.
