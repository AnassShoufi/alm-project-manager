# ALM ERP password recovery

- Added self-service password recovery to the sign-in gate.
- A user enters their ALM email and selects **Forgot password?**.
- Supabase sends a recovery email back to the current HTTPS app URL.
- Opening the recovery link displays a new-password and confirmation form.
- The password is updated through Supabase Auth, then the user is signed out and can sign in with the new password.
- No database schema, RLS, Storage, project records, Auth users, or passwords are changed by this code commit.
- The Supabase Auth URL Configuration must allow the GitHub Pages app URL as a redirect URL. If it is not allow-listed, the recovery-email request will be rejected.
