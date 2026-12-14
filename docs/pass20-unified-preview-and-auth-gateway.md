# Pass 20 – Unified dry run and authentication gate

- Added one unified dry-run entry point over the existing payload builder, module mapper and strict financial audit.
- Added browser Auth gateway using the project's publishable key only. It authenticates with email/password, checks the authenticated UUID against `app_users.user_id`, and denies missing/inactive profiles.
- Added a deterministic authorization helper implementing the confirmed role matrix: Anass super admin; Wael/Karim/Anass tender view+add only; Shadi excluded from tenders; full-access users cannot delete base projects or administer users/roles/security; management is super-admin-only.
- Tests cover permission matrix and inactive profile rejection.
- Not yet wired into the legacy HTML: the app has a hard-coded `currentUser` and many name/role checks. Replacing those without a full audit risks accidental privilege expansion. This commit supplies the tested gateway; the final UI integration requires replacing those checks centrally, not bolting a login overlay onto localStorage code.
- No database writes, schema changes, Storage uploads, or deployment.