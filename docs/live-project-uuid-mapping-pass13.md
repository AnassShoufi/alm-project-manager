# ALM ERP Pass 13 – Live project UUID mapping (read-only)

Date: 2026-12-14
Supabase project: `wzgwpzzdurccghdudedi` (ALM ERP, ACTIVE_HEALTHY)
Source backup: `ALM_ERP_Full_Backup_2026-12-14T20-24-37-959Z.json`

## Verified project matches

| Backup legacy ID | Backup project name | Supabase project UUID | Match basis | Status |
|---|---|---|---|---|
| `1` | MANHATTAN | `ce8b1b1c-2ea9-4880-93da-a9cff9f28661` | Exact legacy_id and normalized name | Verified |
| `2` | BEVERLY | `a6c3cd61-4e2d-424e-a026-4a4bac71ca4b` | Exact legacy_id and normalized name | Verified |
| `3` | ZILCO | `0036daaf-166a-46fe-8a3b-531845199b80` | Exact legacy_id and normalized name | Verified |
| `1787655886538` | ATLANTIS TOWER | `e7909e35-de20-4d74-9d4d-95de6655257e` | Exact legacy_id and normalized name | Verified |
| `1797109773192` | gjfgh | — | No corresponding Supabase project row | Unmatched |

## Existing child-row check

For the four matched projects, live counts are zero in each checked table:
- `subcontractors`
- `variations`
- `weekly_reports`
- `payments`
- `documents`
- `drawings`

This establishes that those specific tables currently contain no child rows for the four projects. It does not establish that every table is empty.

## Decisions and blockers

1. Four of five backup projects have verified UUID mappings.
2. The fifth project (`gjfgh`, legacy ID `1797109773192`) is not present in `public.projects`. Do not map it by name similarity, create a project, or import its child rows without an explicit decision.
3. The four verified mappings can be supplied to the offline preview builder for parent UUID resolution, but nested records still require their own UUID maps and FK-order validation.
4. This mapping is a report only. No project rows, child rows, migrations, policies, or Storage objects were changed.

## Read-only SQL used

```sql
select id, legacy_id, name, code, client, status
from public.projects
order by name;
```

And per-project counts for the six child tables listed above.
