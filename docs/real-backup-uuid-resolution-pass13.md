# Pass 13 – UUID and nested relationship resolution

## Live mappings
Four backup projects matched exact live `legacy_id` and project name:
- MANHATTAN (1) → `ce8b1b1c-2ea9-4880-93da-a9cff9f28661`
- BEVERLY (2) → `a6c3cd61-4e2d-424e-a026-4a4bac71ca4b`
- ZILCO (3) → `0036daaf-166a-46fe-8a3b-531845199b80`
- ATLANTIS TOWER (1787655886538) → `e7909e35-de20-4d74-9d4d-95de6655257e`

Project `gjfgh` (legacy ID 1797109773192) has no matching row in live `public.projects` and remains blocked.

## Offline nested mapping preview
A deterministic UUIDv5 resolver was added for child records. These are proposed, stable preview IDs only; they have not been inserted into Supabase and do not represent existing live row IDs.

Actual source record counts:
- 3 subcontractors → 3 work items → 3 stages
- 3 variations → 7 payment stages
- 3 weekly reports; 4 project todos
- 2 documents; 3 drawings; 4 BOQ files; 1 report file; 6 payments
- 4 document folders; 8 drawing folders; 5 BOQ folders; 6 report folders

## Validation
The resolver was run locally against the uploaded backup and the four verified project UUIDs. Result:
- All nested parent links resolved for the inspected subcontractor and variation chains.
- 1 unmatched project: `gjfgh`.
- 2 blank financial values were flagged as blocking; no blank was converted to zero.
- Total blocking issues in the preview: 3 (one unmatched project and two blank money fields).

## Important constraints
- UUIDv5 IDs are deterministic proposed IDs; actual insert IDs must be preserved if any records already exist at insertion time.
- No SQL INSERT/UPDATE/DELETE, migrations, Storage uploads, policy changes, or app HTML changes were performed.
- Do not import `gjfgh` until the owner confirms whether it should be created, excluded, or mapped to a correctly identified existing project.
- Financial blanks require source clarification before importing affected variation values/stages.
